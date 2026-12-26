package SmartQueueBackend.service;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.QueueService;
import SmartQueueBackend.error.ApiException;
import SmartQueueBackend.events.QueueEvent;
import SmartQueueBackend.repository.QueueServiceRepository;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class QueueServiceManager {

    private final QueueServiceRepository serviceRepository;
    private final TicketRepository ticketRepository;
    private final WaitEstimator estimator;
    private final ApplicationEventPublisher events;

    public QueueServiceManager(QueueServiceRepository serviceRepository, TicketRepository ticketRepository,
                               WaitEstimator estimator, ApplicationEventPublisher events) {
        this.serviceRepository = serviceRepository;
        this.ticketRepository = ticketRepository;
        this.estimator = estimator;
        this.events = events;
    }

    /** Every service with how busy it is right now. */
    @Transactional(readOnly = true)
    public List<Views.ServiceLoad> getServices() {
        return serviceRepository.findAllByOrderByIdAsc().stream().map(this::load).toList();
    }

    @Transactional
    public Views.ServiceLoad save(Long id, Requests.SaveService request) {
        QueueService service = id == null ? new QueueService() : serviceRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("That service no longer exists."));
        service.setName(request.name().trim());
        service.setDescription(request.description() == null ? "" : request.description().trim());
        service.setAverageServiceTime(request.averageServiceTime());
        service.setRequiredDocuments(request.requiredDocuments() == null ? "" : request.requiredDocuments().trim());
        service.setActive(request.active() == null || request.active());
        events.publishEvent(QueueEvent.updated());
        return load(serviceRepository.save(service));
    }

    private Views.ServiceLoad load(QueueService s) {
        long waiting = ticketRepository.countByService_IdAndStatus(s.getId(), "WAITING");
        return new Views.ServiceLoad(s.getId(), s.getName(), s.getDescription(), s.getAverageServiceTime(),
                s.getRequiredDocuments(), !Boolean.FALSE.equals(s.getActive()), waiting,
                estimator.openCounters(s), estimator.estimateMinutes(s, waiting));
    }
}
