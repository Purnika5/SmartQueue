package SmartQueueBackend.service;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.error.ApiException;
import SmartQueueBackend.events.QueueEvent;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.repository.QueueServiceRepository;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CounterService {

    private final CounterRepository counterRepository;
    private final QueueServiceRepository serviceRepository;
    private final TicketRepository ticketRepository;
    private final ApplicationEventPublisher events;

    public CounterService(CounterRepository counterRepository, QueueServiceRepository serviceRepository,
                          TicketRepository ticketRepository, ApplicationEventPublisher events) {
        this.counterRepository = counterRepository;
        this.serviceRepository = serviceRepository;
        this.ticketRepository = ticketRepository;
        this.events = events;
    }

    public List<Counter> getAll() {
        return counterRepository.findAllByOrderByIdAsc();
    }

    /** Opens or closes a counter. BUSY is set by the system while a ticket is being served. */
    @Transactional
    public Counter setOpen(Long id, String status) {
        if (!"AVAILABLE".equals(status) && !"OFFLINE".equals(status)) {
            throw ApiException.badRequest("A counter can be set to AVAILABLE or OFFLINE.");
        }
        Counter counter = lock(id);
        requireIdle(counter, "Finish the current ticket before changing this counter.");
        counter.setStatus(status);
        events.publishEvent(QueueEvent.updated());
        return counterRepository.save(counter);
    }

    @Transactional
    public Counter create(Requests.SaveCounter request) {
        Counter counter = new Counter();
        counter.setStatus("AVAILABLE");
        return apply(counter, request);
    }

    @Transactional
    public Counter update(Long id, Requests.SaveCounter request) {
        Counter counter = lock(id);
        requireIdle(counter, "Finish the current ticket before changing this counter.");
        return apply(counter, request);
    }

    private Counter apply(Counter counter, Requests.SaveCounter request) {
        counter.setName(request.name().trim());
        counter.setService(serviceRepository.findById(request.serviceId())
                .orElseThrow(() -> ApiException.notFound("That service no longer exists.")));
        events.publishEvent(QueueEvent.updated());
        return counterRepository.save(counter);
    }

    private Counter lock(Long id) {
        return counterRepository.findByIdForUpdate(id)
                .orElseThrow(() -> ApiException.notFound("That counter no longer exists."));
    }

    private void requireIdle(Counter counter, String message) {
        if (ticketRepository.findTopByCounter_IdAndStatusOrderByCalledAtDesc(counter.getId(), "CALLED").isPresent()) {
            throw ApiException.conflict(message);
        }
    }
}
