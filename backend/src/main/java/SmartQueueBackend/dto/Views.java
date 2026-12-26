package SmartQueueBackend.dto;

import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.entity.User;

import java.time.LocalDateTime;
import java.util.List;

/** Response bodies returned by the API. Entities with personal details are never returned directly. */
public final class Views {

    private Views() {
    }

    public record UserView(Long id, String name, String email, String role) {
        public static UserView of(User user) {
            return new UserView(user.getId(), user.getName(), user.getEmail(), user.getRole());
        }
    }

    public record Session(UserView user, String token) {
    }

    public record TicketView(
            Long id, String tokenNumber, String customerName, Long serviceId, String serviceName,
            Long counterId, String counterName, String status, String priority,
            LocalDateTime createdAt, LocalDateTime calledAt, LocalDateTime completedAt, Integer rating) {

        public static TicketView of(Ticket t) {
            return new TicketView(
                    t.getId(), t.getTokenNumber(), customerName(t),
                    t.getService() == null ? null : t.getService().getId(),
                    t.getService() == null ? "General" : t.getService().getName(),
                    t.getCounter() == null ? null : t.getCounter().getId(),
                    t.getCounter() == null ? null : t.getCounter().getName(),
                    t.getStatus(), t.getPriority(), t.getCreatedAt(), t.getCalledAt(), t.getCompletedAt(),
                    t.getRating());
        }

        private static String customerName(Ticket t) {
            if (t.getVisitorName() != null) {
                return t.getVisitorName();
            }
            return t.getUser() == null ? "Visitor" : t.getUser().getName();
        }
    }

    /** What the holder of a tracking code sees. */
    public record Tracking(
            String trackingCode, TicketView ticket, long positionAhead, int estimatedWaitMinutes,
            int openCounters, String requiredDocuments) {
    }

    public record MyTicket(String trackingCode, TicketView ticket) {
    }

    /** A service with its live load, for the kiosk. */
    public record ServiceLoad(
            Long id, String name, String description, Integer averageServiceTime, String requiredDocuments,
            boolean active, long waiting, int openCounters, int estimatedWaitMinutes) {
    }

    public record NowServing(Long counterId, String counterName, String tokenNumber, String serviceName,
                             LocalDateTime calledAt) {
    }

    public record NextUp(String tokenNumber, String serviceName, String priority) {
    }

    public record Board(List<NowServing> nowServing, List<NextUp> nextUp, long totalWaiting,
                        long servedToday, long openCounters) {
    }

    public record Desk(Counter counter, TicketView current, List<TicketView> waiting, List<TicketView> skipped,
                       long servedToday, double averageServiceMinutes) {
    }

    public record TimeBucket(String label, long joined, long served) {
    }

    public record ServiceStats(Long id, String name, long waiting, long served, double averageWaitMinutes,
                               double averageServiceMinutes, int openCounters, int estimatedWaitMinutes) {
    }

    public record CounterStats(Long id, String name, String serviceName, String status, String currentToken,
                               long served, double averageServiceMinutes) {
    }

    public record FeedbackItem(Long ticketId, String tokenNumber, String serviceName, int rating, String comment) {
    }

    /** @param type JOINED, CALLED, COMPLETED, SKIPPED or CANCELLED */
    public record Activity(String type, String tokenNumber, String serviceName, String counterName,
                           LocalDateTime at) {
    }

    /** The same stretch of time one period earlier: yesterday until now, or the 7 days before. */
    public record Previous(long served, double averageWaitMinutes, double averageServiceMinutes) {
    }

    /** @param level "warning" or "info" */
    public record Insight(String level, String text) {
    }

    public record Stats(
            long issued, long waiting, long serving, long served, long skipped, long cancelled,
            long openCounters, long totalCounters, double averageWaitMinutes, double averageServiceMinutes,
            int withinTargetPercent, int waitTargetMinutes, double averageRating, long ratingCount,
            List<TimeBucket> timeline, List<ServiceStats> services, List<CounterStats> counters,
            List<FeedbackItem> feedback, List<Insight> insights, List<Activity> activity, Previous previous) {
    }
}
