package SmartQueueBackend.events;

/**
 * Something changed in the queue. Sent to every open screen, so it carries no personal details.
 *
 * @param type JOINED, CALLED, RECALLED, COMPLETED, SKIPPED, CANCELLED, UPDATED
 */
public record QueueEvent(String type, String tokenNumber, String counterName, Long serviceId) {

    public static QueueEvent updated() {
        return new QueueEvent("UPDATED", null, null, null);
    }
}
