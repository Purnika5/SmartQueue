package SmartQueueBackend;

import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.events.QueueEvent;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Token numbers restart every day, so tickets left open from an earlier day are closed as EXPIRED. */
@Component
public class DailyReset {

    private final TicketRepository ticketRepository;
    private final ApplicationEventPublisher events;

    public DailyReset(TicketRepository ticketRepository, ApplicationEventPublisher events) {
        this.ticketRepository = ticketRepository;
        this.events = events;
    }

    @Transactional
    @Scheduled(cron = "5 0 0 * * *")
    public int closeOldTickets() {
        List<Ticket> old = ticketRepository.findOpenBefore(
                List.of("WAITING", "CALLED"), LocalDate.now().atStartOfDay());
        for (Ticket ticket : old) {
            if (ticket.getCounter() != null && "CALLED".equals(ticket.getStatus())) {
                ticket.getCounter().setStatus("AVAILABLE");
            }
            ticket.setStatus("EXPIRED");
            ticket.setCompletedAt(LocalDateTime.now());
        }
        events.publishEvent(QueueEvent.updated());
        return old.size();
    }
}
