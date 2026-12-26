package SmartQueueBackend.service;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.entity.QueueService;
import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.entity.User;
import SmartQueueBackend.error.ApiException;
import SmartQueueBackend.events.QueueEvent;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.repository.QueueServiceRepository;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

@Service
public class QueueTicketService {

    private static final List<String> OPEN = List.of("WAITING", "CALLED");
    private static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    /**
     * Minutes of head start per priority. Because it is a head start and not a separate lane,
     * people with a normal ticket still move up and can never be pushed back forever.
     */
    private static final Map<String, Integer> HEAD_START = Map.of("NORMAL", 0, "HIGH", 20, "URGENT", 60);

    private final SecureRandom random = new SecureRandom();
    private final TicketRepository ticketRepository;
    private final QueueServiceRepository serviceRepository;
    private final CounterRepository counterRepository;
    private final WaitEstimator estimator;
    private final ApplicationEventPublisher events;

    public QueueTicketService(TicketRepository ticketRepository, QueueServiceRepository serviceRepository,
                              CounterRepository counterRepository, WaitEstimator estimator,
                              ApplicationEventPublisher events) {
        this.ticketRepository = ticketRepository;
        this.serviceRepository = serviceRepository;
        this.counterRepository = counterRepository;
        this.estimator = estimator;
        this.events = events;
    }

    // ---- Visitors ----

    @Transactional
    public Views.Tracking join(Requests.Join request, User user) {
        String priority = request.priority() == null || request.priority().isBlank()
                ? "NORMAL" : request.priority().toUpperCase();
        if (!HEAD_START.containsKey(priority)) {
            throw ApiException.badRequest("Unknown priority: " + priority);
        }

        // Also keeps two visitors from being given the same token number.
        QueueService service = serviceRepository.lockAll().stream()
                .filter(s -> s.getId().equals(request.serviceId()))
                .findFirst()
                .orElseThrow(() -> ApiException.notFound("That service no longer exists."));
        if (Boolean.FALSE.equals(service.getActive())) {
            throw ApiException.conflict(service.getName() + " is closed right now.");
        }

        String email = user != null ? user.getEmail() : blankToNull(request.userEmail());
        if (email != null && ticketRepository.existsByService_IdAndVisitorEmailIgnoreCaseAndStatusIn(
                service.getId(), email, OPEN)) {
            throw ApiException.conflict("You already have an open token for " + service.getName() + ".");
        }

        String name = blankToNull(request.userName());
        LocalDateTime now = LocalDateTime.now();
        Ticket ticket = new Ticket();
        ticket.setTrackingCode(newTrackingCode());
        ticket.setTokenNumber(nextToken(service));
        ticket.setUser(user);
        ticket.setVisitorName(name != null ? name : user != null ? user.getName() : "Visitor");
        ticket.setVisitorEmail(email);
        ticket.setService(service);
        ticket.setStatus("WAITING");
        ticket.setPriority(priority);
        ticket.setCreatedAt(now);
        ticket.setEffectiveAt(now.minusMinutes(HEAD_START.get(priority)));
        ticketRepository.saveAndFlush(ticket);
        publish("JOINED", ticket);
        return tracking(ticket);
    }

    @Transactional(readOnly = true)
    public Views.Tracking track(String code) {
        return tracking(ticketRepository.findByTrackingCode(code.trim().toUpperCase())
                .orElseThrow(QueueTicketService::unknownCode));
    }

    @Transactional
    public Views.Tracking cancel(String code) {
        Ticket ticket = lockByCode(code);
        requireStatus(ticket, "WAITING", "Only a waiting token can be cancelled.");
        ticket.setStatus("CANCELLED");
        ticket.setCompletedAt(LocalDateTime.now());
        publish("CANCELLED", ticket);
        return tracking(ticket);
    }

    @Transactional
    public Views.Tracking rate(String code, Requests.Feedback feedback) {
        Ticket ticket = lockByCode(code);
        requireStatus(ticket, "COMPLETED", "You can rate a visit once it is complete.");
        ticket.setRating(feedback.rating());
        ticket.setFeedback(blankToNull(feedback.comment()));
        publish("UPDATED", ticket);
        return tracking(ticket);
    }

    @Transactional(readOnly = true)
    public List<Views.MyTicket> myTickets(User user) {
        return ticketRepository.findByUser_IdOrderByIdDesc(user.getId(), Limit.of(20)).stream()
                .filter(t -> t.getTrackingCode() != null)
                .map(t -> new Views.MyTicket(t.getTrackingCode(), Views.TicketView.of(t)))
                .toList();
    }

    @Transactional(readOnly = true)
    public Views.Board board() {
        List<Counter> counters = counterRepository.findAllByOrderByIdAsc();
        List<Views.NowServing> serving = counters.stream()
                .flatMap(c -> currentTicket(c).stream())
                .sorted(Comparator.comparing(Ticket::getCalledAt, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .map(t -> new Views.NowServing(t.getCounter().getId(), t.getCounter().getName(), t.getTokenNumber(),
                        t.getService().getName(), t.getCalledAt()))
                .toList();
        List<Views.NextUp> next = ticketRepository
                .findByStatusOrderByEffectiveAtAscIdAsc("WAITING", Limit.of(12)).stream()
                .map(t -> new Views.NextUp(t.getTokenNumber(), t.getService().getName(), t.getPriority()))
                .toList();
        return new Views.Board(serving, next, ticketRepository.countByStatus("WAITING"),
                ticketRepository.countByStatusAndCompletedAtGreaterThanEqual("COMPLETED", startOfToday()),
                counters.stream().filter(c -> !"OFFLINE".equals(c.getStatus())).count());
    }

    // ---- Counter staff ----

    @Transactional(readOnly = true)
    public Views.Desk desk(Long counterId) {
        Counter counter = counterRepository.findById(counterId).orElseThrow(QueueTicketService::unknownCounter);
        Long serviceId = counter.getService() == null ? -1L : counter.getService().getId();
        List<Ticket> served = ticketRepository
                .findByCounter_IdAndStatusAndCompletedAtGreaterThanEqualOrderByCompletedAtDesc(
                        counterId, "COMPLETED", startOfToday());
        List<Ticket> skipped = ticketRepository
                .findByCounter_IdAndStatusAndCompletedAtGreaterThanEqualOrderByCompletedAtDesc(
                        counterId, "SKIPPED", startOfToday());
        return new Views.Desk(counter,
                currentTicket(counter).map(Views.TicketView::of).orElse(null),
                ticketRepository.findByService_IdAndStatusOrderByEffectiveAtAscIdAsc(serviceId, "WAITING").stream()
                        .map(Views.TicketView::of).toList(),
                skipped.stream().limit(5).map(Views.TicketView::of).toList(),
                served.size(),
                served.stream().mapToDouble(WaitEstimator::serviceMinutes).filter(m -> m >= 0).average().orElse(0));
    }

    @Transactional
    public Views.TicketView callNext(Long counterId) {
        Counter counter = counterRepository.findByIdForUpdate(counterId).orElseThrow(QueueTicketService::unknownCounter);
        if (counter.getService() == null) {
            throw ApiException.conflict("This counter has no service assigned.");
        }
        if ("OFFLINE".equals(counter.getStatus())) {
            throw ApiException.conflict("Open this counter before calling the next person.");
        }
        if (currentTicket(counter).isPresent()) {
            throw ApiException.conflict("Finish the current ticket before calling the next person.");
        }
        Ticket ticket = ticketRepository.findNextWaiting(counter.getService().getId(), Limit.of(1)).stream()
                .findFirst()
                .orElseThrow(() -> ApiException.conflict("Nobody is waiting for " + counter.getService().getName() + "."));
        ticket.setCounter(counter);
        ticket.setStatus("CALLED");
        ticket.setCalledAt(LocalDateTime.now());
        counter.setStatus("BUSY");
        publish("CALLED", ticket);
        return Views.TicketView.of(ticket);
    }

    @Transactional
    public Views.TicketView complete(Long ticketId) {
        return finish(ticketId, "COMPLETED");
    }

    @Transactional
    public Views.TicketView skip(Long ticketId) {
        return finish(ticketId, "SKIPPED");
    }

    /** Announces the token again. The original call time is kept, so statistics stay correct. */
    @Transactional
    public Views.TicketView recall(Long ticketId) {
        Ticket ticket = lock(ticketId);
        requireStatus(ticket, "CALLED", "Only a token being served can be announced again.");
        publish("RECALLED", ticket);
        return Views.TicketView.of(ticket);
    }

    /** Puts a skipped visitor who has come back at the front of the line. */
    @Transactional
    public Views.TicketView requeue(Long ticketId) {
        Ticket ticket = lock(ticketId);
        requireStatus(ticket, "SKIPPED", "Only a skipped token can be put back in line.");
        backInLine(ticket);
        publish("UPDATED", ticket);
        return Views.TicketView.of(ticket);
    }

    /** Sends the visitor to another service. They keep their token and the time they joined. */
    @Transactional
    public Views.TicketView transfer(Long ticketId, Long serviceId) {
        Ticket ticket = lock(ticketId);
        requireStatus(ticket, "CALLED", "Only a token being served can be transferred.");
        QueueService target = serviceRepository.findById(serviceId)
                .orElseThrow(() -> ApiException.notFound("That service no longer exists."));
        if (target.getId().equals(ticket.getService().getId())) {
            throw ApiException.conflict("This token is already with " + target.getName() + ".");
        }
        if (Boolean.FALSE.equals(target.getActive())) {
            throw ApiException.conflict(target.getName() + " is closed right now.");
        }
        releaseCounter(ticket);
        ticket.setService(target);
        backInLine(ticket);
        publish("UPDATED", ticket);
        return Views.TicketView.of(ticket);
    }

    // ---- Helpers ----

    private Views.TicketView finish(Long ticketId, String status) {
        Ticket ticket = lock(ticketId);
        requireStatus(ticket, "CALLED", "This token is no longer being served.");
        ticket.setStatus(status);
        ticket.setCompletedAt(LocalDateTime.now());
        releaseCounter(ticket);
        publish(status, ticket);
        return Views.TicketView.of(ticket);
    }

    private void backInLine(Ticket ticket) {
        ticket.setStatus("WAITING");
        ticket.setCounter(null);
        ticket.setCalledAt(null);
        ticket.setCompletedAt(null);
    }

    private static void releaseCounter(Ticket ticket) {
        if (ticket.getCounter() != null) {
            ticket.getCounter().setStatus("AVAILABLE");
        }
    }

    private Views.Tracking tracking(Ticket ticket) {
        QueueService service = ticket.getService();
        long ahead = 0;
        int wait = 0;
        if ("WAITING".equals(ticket.getStatus())) {
            ahead = ticketRepository.countAhead(service.getId(), ticket.getEffectiveAt(), ticket.getId());
            wait = estimator.estimateMinutes(service, ahead);
        }
        return new Views.Tracking(ticket.getTrackingCode(), Views.TicketView.of(ticket), ahead, wait,
                estimator.openCounters(service), service.getRequiredDocuments());
    }

    private String nextToken(QueueService service) {
        String prefix = service.getName().substring(0, 1).toUpperCase();
        long issued = ticketRepository.countByTokenNumberStartingWithAndCreatedAtGreaterThanEqual(prefix, startOfToday());
        return prefix + String.format("%03d", issued + 1);
    }

    private String newTrackingCode() {
        StringBuilder code = new StringBuilder(10);
        for (int i = 0; i < 10; i++) {
            code.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
        }
        return code.toString();
    }

    private java.util.Optional<Ticket> currentTicket(Counter counter) {
        return ticketRepository.findTopByCounter_IdAndStatusOrderByCalledAtDesc(counter.getId(), "CALLED");
    }

    private Ticket lock(Long ticketId) {
        return ticketRepository.findByIdForUpdate(ticketId)
                .orElseThrow(() -> ApiException.notFound("That token no longer exists."));
    }

    private Ticket lockByCode(String code) {
        return ticketRepository.findByTrackingCodeForUpdate(code.trim().toUpperCase())
                .orElseThrow(QueueTicketService::unknownCode);
    }

    private void publish(String type, Ticket ticket) {
        events.publishEvent(new QueueEvent(type, ticket.getTokenNumber(),
                ticket.getCounter() == null ? null : ticket.getCounter().getName(), ticket.getService().getId()));
    }

    private static void requireStatus(Ticket ticket, String status, String message) {
        if (!status.equals(ticket.getStatus())) {
            throw ApiException.conflict(message);
        }
    }

    private static LocalDateTime startOfToday() {
        return LocalDate.now().atStartOfDay();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static ApiException unknownCode() {
        return ApiException.notFound("We couldn't find a token with that code.");
    }

    private static ApiException unknownCounter() {
        return ApiException.notFound("That counter no longer exists.");
    }
}
