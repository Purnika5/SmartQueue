package SmartQueueBackend.service;

import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.entity.QueueService;
import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.repository.QueueServiceRepository;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.function.ToDoubleFunction;
import java.util.stream.IntStream;

@Service
public class AnalyticsService {

    static final int WAIT_TARGET_MINUTES = 15;

    private final TicketRepository ticketRepository;
    private final CounterRepository counterRepository;
    private final QueueServiceRepository serviceRepository;
    private final WaitEstimator estimator;

    public AnalyticsService(TicketRepository ticketRepository, CounterRepository counterRepository,
                            QueueServiceRepository serviceRepository, WaitEstimator estimator) {
        this.ticketRepository = ticketRepository;
        this.counterRepository = counterRepository;
        this.serviceRepository = serviceRepository;
        this.estimator = estimator;
    }

    @Transactional(readOnly = true)
    public Views.Stats stats(boolean week) {
        List<Ticket> tickets = ticketsFor(week);
        List<Counter> counters = counterRepository.findAllByOrderByIdAsc();
        List<Ticket> served = tickets.stream().filter(status("COMPLETED")).toList();
        List<Ticket> called = tickets.stream().filter(t -> WaitEstimator.waitMinutes(t) >= 0).toList();
        List<Ticket> rated = tickets.stream().filter(t -> t.getRating() != null).toList();
        long inTarget = called.stream().filter(t -> WaitEstimator.waitMinutes(t) <= WAIT_TARGET_MINUTES).count();

        List<Views.ServiceStats> services = serviceRepository.findAllByOrderByIdAsc().stream()
                .map(s -> serviceStats(s, tickets)).toList();

        return new Views.Stats(
                tickets.size(),
                ticketRepository.countByStatus("WAITING"),
                ticketRepository.countByStatus("CALLED"),
                served.size(),
                tickets.stream().filter(status("SKIPPED")).count(),
                tickets.stream().filter(status("CANCELLED")).count(),
                counters.stream().filter(c -> !"OFFLINE".equals(c.getStatus())).count(),
                counters.size(),
                average(called, WaitEstimator::waitMinutes),
                average(served, WaitEstimator::serviceMinutes),
                called.isEmpty() ? 100 : (int) Math.round(100.0 * inTarget / called.size()),
                WAIT_TARGET_MINUTES,
                average(rated, Ticket::getRating),
                rated.size(),
                week ? byDay(tickets) : byHour(tickets),
                services,
                counters.stream().map(c -> counterStats(c, served)).toList(),
                rated.stream()
                        .sorted((a, b) -> Long.compare(b.getId(), a.getId()))
                        .limit(6)
                        .map(t -> new Views.FeedbackItem(t.getId(), t.getTokenNumber(), t.getService().getName(),
                                t.getRating(), t.getFeedback()))
                        .toList(),
                insights(services, tickets),
                activity(tickets),
                previous(week));
    }

    /** The latest things that happened, newest first. */
    static List<Views.Activity> activity(List<Ticket> tickets) {
        List<Views.Activity> all = new ArrayList<>();
        for (Ticket t : tickets) {
            Views.TicketView v = Views.TicketView.of(t);
            all.add(new Views.Activity("JOINED", v.tokenNumber(), v.serviceName(), null, v.createdAt()));
            if (v.calledAt() != null) {
                all.add(new Views.Activity("CALLED", v.tokenNumber(), v.serviceName(), v.counterName(), v.calledAt()));
            }
            if (v.completedAt() != null && List.of("COMPLETED", "SKIPPED", "CANCELLED").contains(v.status())) {
                all.add(new Views.Activity(v.status(), v.tokenNumber(), v.serviceName(), v.counterName(), v.completedAt()));
            }
        }
        return all.stream().sorted(Comparator.comparing(Views.Activity::at).reversed()).limit(10).toList();
    }

    private Views.Previous previous(boolean week) {
        int days = week ? 7 : 1;
        LocalDateTime from = LocalDate.now().minusDays(week ? 13 : 1).atStartOfDay();
        LocalDateTime until = LocalDateTime.now().minusDays(days);
        List<Ticket> tickets = ticketRepository.findByCreatedAtBetween(from, until);
        List<Ticket> served = tickets.stream().filter(status("COMPLETED"))
                .filter(t -> t.getCompletedAt() != null && t.getCompletedAt().isBefore(until)).toList();
        return new Views.Previous(served.size(), average(tickets, WaitEstimator::waitMinutes),
                average(served, WaitEstimator::serviceMinutes));
    }

    /** One row per ticket, for a spreadsheet. */
    @Transactional(readOnly = true)
    public String csv(boolean week) {
        DateTimeFormatter format = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
        StringBuilder out = new StringBuilder(
                "Token,Visitor,Service,Counter,Status,Priority,Joined,Called,Finished,Wait (min),Service (min),Rating\r\n");
        for (Ticket t : ticketsFor(week)) {
            Views.TicketView v = Views.TicketView.of(t);
            List<Object> cells = new ArrayList<>();
            cells.add(v.tokenNumber());
            cells.add(v.customerName());
            cells.add(v.serviceName());
            cells.add(v.counterName());
            cells.add(v.status());
            cells.add(v.priority());
            for (LocalDateTime time : new LocalDateTime[]{v.createdAt(), v.calledAt(), v.completedAt()}) {
                cells.add(time == null ? null : time.format(format));
            }
            cells.add(minutesCell(WaitEstimator.waitMinutes(t)));
            cells.add(minutesCell(WaitEstimator.serviceMinutes(t)));
            cells.add(v.rating());
            out.append(String.join(",", cells.stream().map(AnalyticsService::csvCell).toList())).append("\r\n");
        }
        return out.toString();
    }

    static String csvCell(Object value) {
        if (value == null) {
            return "";
        }
        String text = value.toString();
        // Names are typed by visitors: stop spreadsheets from running them as formulas.
        if (!text.isEmpty() && "=+-@\t\r".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return text.matches("(?s).*[\",\r\n].*") ? "\"" + text.replace("\"", "\"\"") + "\"" : text;
    }

    private static String minutesCell(double minutes) {
        return minutes < 0 ? null : String.format(Locale.ROOT, "%.1f", minutes);
    }

    private List<Ticket> ticketsFor(boolean week) {
        return ticketRepository.findByCreatedAtGreaterThanEqualOrderByIdAsc(
                LocalDate.now().minusDays(week ? 6 : 0).atStartOfDay());
    }

    private Views.ServiceStats serviceStats(QueueService service, List<Ticket> tickets) {
        List<Ticket> own = tickets.stream()
                .filter(t -> t.getService() != null && t.getService().getId().equals(service.getId())).toList();
        List<Ticket> served = own.stream().filter(status("COMPLETED")).toList();
        long waiting = ticketRepository.countByService_IdAndStatus(service.getId(), "WAITING");
        return new Views.ServiceStats(service.getId(), service.getName(), waiting, served.size(),
                average(own, WaitEstimator::waitMinutes), average(served, WaitEstimator::serviceMinutes),
                estimator.openCounters(service), estimator.estimateMinutes(service, waiting));
    }

    private Views.CounterStats counterStats(Counter counter, List<Ticket> served) {
        List<Ticket> own = served.stream()
                .filter(t -> t.getCounter() != null && t.getCounter().getId().equals(counter.getId())).toList();
        String current = ticketRepository
                .findTopByCounter_IdAndStatusOrderByCalledAtDesc(counter.getId(), "CALLED")
                .map(Ticket::getTokenNumber).orElse(null);
        return new Views.CounterStats(counter.getId(), counter.getName(),
                counter.getService() == null ? "No service" : counter.getService().getName(),
                counter.getStatus(), current, own.size(), average(own, WaitEstimator::serviceMinutes));
    }

    private static List<Views.TimeBucket> byHour(List<Ticket> tickets) {
        int first = tickets.stream().mapToInt(t -> t.getCreatedAt().getHour()).min().orElse(9);
        int from = Math.min(first, 9);
        int to = Math.max(LocalDateTime.now().getHour(), 17);
        return IntStream.rangeClosed(from, to).mapToObj(hour -> new Views.TimeBucket(
                String.format("%02d:00", hour),
                tickets.stream().filter(t -> t.getCreatedAt().getHour() == hour).count(),
                tickets.stream().filter(status("COMPLETED"))
                        .filter(t -> t.getCompletedAt() != null && t.getCompletedAt().getHour() == hour).count()
        )).toList();
    }

    private static List<Views.TimeBucket> byDay(List<Ticket> tickets) {
        DateTimeFormatter format = DateTimeFormatter.ofPattern("EEE d", Locale.ENGLISH);
        return IntStream.rangeClosed(0, 6).mapToObj(i -> LocalDate.now().minusDays(6 - i)).map(day ->
                new Views.TimeBucket(day.format(format),
                        tickets.stream().filter(t -> t.getCreatedAt().toLocalDate().equals(day)).count(),
                        tickets.stream().filter(status("COMPLETED"))
                                .filter(t -> t.getCompletedAt() != null && t.getCompletedAt().toLocalDate().equals(day))
                                .count())).toList();
    }

    /** Plain-language things a supervisor can act on now. */
    static List<Views.Insight> insights(List<Views.ServiceStats> services, List<Ticket> tickets) {
        List<Views.Insight> result = new ArrayList<>();
        for (Views.ServiceStats s : services) {
            if (s.waiting() > 0 && s.openCounters() == 0) {
                result.add(new Views.Insight("warning", s.name() + " has " + s.waiting()
                        + " waiting and no open counter. Open one now."));
            } else if (s.waiting() > 0 && s.estimatedWaitMinutes() > WAIT_TARGET_MINUTES) {
                int needed = (int) Math.ceil((double) s.estimatedWaitMinutes() * s.openCounters() / WAIT_TARGET_MINUTES);
                int extra = Math.max(1, needed - s.openCounters());
                result.add(new Views.Insight("warning", "A new visitor to " + s.name() + " would wait about "
                        + s.estimatedWaitMinutes() + " min. " + extra + " more counter" + (extra == 1 ? "" : "s")
                        + " would bring that under " + WAIT_TARGET_MINUTES + "."));
            }
        }
        long finished = tickets.stream().filter(t -> List.of("COMPLETED", "SKIPPED").contains(t.getStatus())).count();
        long skipped = tickets.stream().filter(status("SKIPPED")).count();
        if (finished >= 10 && skipped * 100 / finished >= 15) {
            result.add(new Views.Insight("info", skipped * 100 / finished
                    + "% of called visitors were not there. Ask people to keep the tracking page open."));
        }
        return result;
    }

    private static Predicate<Ticket> status(String status) {
        return t -> status.equals(t.getStatus());
    }

    /** Average of the known (non-negative) values, to one decimal place. */
    private static double average(Collection<Ticket> tickets, ToDoubleFunction<Ticket> value) {
        double average = tickets.stream().mapToDouble(value).filter(v -> v >= 0).average().orElse(0);
        return Math.round(average * 10) / 10.0;
    }
}
