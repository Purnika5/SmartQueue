package SmartQueueBackend.service;

import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.entity.QueueService;
import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.repository.TicketRepository;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;

/**
 * Predicts waiting time from how long recent visitors really took, not only the configured average.
 *
 * <pre>
 * handling = (configured * 5 + sum of the last 20 real durations) / (5 + number of durations)
 * wait     = (people ahead * handling + busy counters * handling / 2) / open counters
 * </pre>
 */
@Component
public class WaitEstimator {

    private static final int BASELINE_WEIGHT = 5;
    private static final int SAMPLE_SIZE = 20;
    private static final double MAX_SAMPLE_MINUTES = 60;

    private final TicketRepository ticketRepository;
    private final CounterRepository counterRepository;

    public WaitEstimator(TicketRepository ticketRepository, CounterRepository counterRepository) {
        this.ticketRepository = ticketRepository;
        this.counterRepository = counterRepository;
    }

    public int openCounters(QueueService service) {
        return (int) openCountersFor(service).size();
    }

    public int estimateMinutes(QueueService service, long peopleAhead) {
        List<Counter> open = openCountersFor(service);
        long busy = open.stream().filter(c -> "BUSY".equals(c.getStatus())).count();
        return estimate(peopleAhead, busy, open.size(), handlingMinutes(service));
    }

    static int estimate(long peopleAhead, long busyCounters, int openCounters, double handlingMinutes) {
        double work = peopleAhead * handlingMinutes + busyCounters * handlingMinutes / 2;
        return (int) Math.max(1, Math.ceil(work / Math.max(1, openCounters)));
    }

    double handlingMinutes(QueueService service) {
        Integer configured = service.getAverageServiceTime();
        double baseline = configured != null && configured > 0 ? configured : 5;
        List<Double> samples = ticketRepository
                .findByService_IdAndStatusOrderByCompletedAtDesc(service.getId(), "COMPLETED", Limit.of(SAMPLE_SIZE))
                .stream()
                .map(WaitEstimator::serviceMinutes)
                .filter(minutes -> minutes >= 0 && minutes <= MAX_SAMPLE_MINUTES)
                .toList();
        return blend(baseline, samples);
    }

    static double blend(double baseline, List<Double> samples) {
        double total = samples.stream().mapToDouble(Double::doubleValue).sum();
        return (baseline * BASELINE_WEIGHT + total) / (BASELINE_WEIGHT + samples.size());
    }

    /** Minutes at the counter, or -1 if unknown. */
    static double serviceMinutes(Ticket t) {
        if (t.getCalledAt() == null || t.getCompletedAt() == null) {
            return -1;
        }
        return Duration.between(t.getCalledAt(), t.getCompletedAt()).toSeconds() / 60.0;
    }

    /** Minutes between joining and being called, or -1 if unknown. */
    static double waitMinutes(Ticket t) {
        if (t.getCreatedAt() == null || t.getCalledAt() == null) {
            return -1;
        }
        return Duration.between(t.getCreatedAt(), t.getCalledAt()).toSeconds() / 60.0;
    }

    private List<Counter> openCountersFor(QueueService service) {
        return counterRepository.findByService_Id(service.getId()).stream()
                .filter(c -> !"OFFLINE".equalsIgnoreCase(c.getStatus()))
                .toList();
    }
}
