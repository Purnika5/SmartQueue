package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.service.QueueServiceManager;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/services")
public class QueueServiceController {

    private final QueueServiceManager queueServiceManager;

    public QueueServiceController(QueueServiceManager queueServiceManager) {
        this.queueServiceManager = queueServiceManager;
    }

    @GetMapping
    public List<Views.ServiceLoad> getAll() {
        return queueServiceManager.getServices();
    }

    @PostMapping
    public Views.ServiceLoad create(@Valid @RequestBody Requests.SaveService request) {
        return queueServiceManager.save(null, request);
    }

    @PutMapping("/{id}")
    public Views.ServiceLoad update(@PathVariable Long id, @Valid @RequestBody Requests.SaveService request) {
        return queueServiceManager.save(id, request);
    }
}
