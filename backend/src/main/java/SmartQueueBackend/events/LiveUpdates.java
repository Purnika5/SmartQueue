package SmartQueueBackend.events;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Pushes queue events to browsers over Server-Sent Events, once the database change is committed. */
@Component
public class LiveUpdates {

    private final List<SseEmitter> clients = new CopyOnWriteArrayList<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(0L);
        emitter.onCompletion(() -> clients.remove(emitter));
        emitter.onTimeout(() -> clients.remove(emitter));
        emitter.onError(error -> clients.remove(emitter));
        clients.add(emitter);
        send(emitter, SseEmitter.event().name("ready").data("ok"));
        return emitter;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onQueueEvent(QueueEvent event) {
        for (SseEmitter client : clients) {
            send(client, SseEmitter.event().name("queue").data(event));
        }
    }

    /** Keeps proxies from closing idle streams, and clears out browsers that have gone away. */
    @Scheduled(fixedRate = 20_000)
    public void heartbeat() {
        for (SseEmitter client : clients) {
            send(client, SseEmitter.event().comment("ping"));
        }
    }

    private void send(SseEmitter client, SseEmitter.SseEventBuilder event) {
        try {
            client.send(event);
        } catch (Exception ex) {
            clients.remove(client);
        }
    }
}
