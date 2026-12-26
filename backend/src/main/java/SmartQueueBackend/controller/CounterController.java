package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.service.CounterService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/counters")
public class CounterController {

    private final CounterService counterService;

    public CounterController(CounterService counterService) {
        this.counterService = counterService;
    }

    @GetMapping
    public List<Counter> getAll() {
        return counterService.getAll();
    }

    @PostMapping
    public Counter create(@Valid @RequestBody Requests.SaveCounter request) {
        return counterService.create(request);
    }

    @PutMapping("/{id}")
    public Counter update(@PathVariable Long id, @Valid @RequestBody Requests.SaveCounter request) {
        return counterService.update(id, request);
    }

    @PutMapping("/{id}/status")
    public Counter setStatus(@PathVariable Long id, @RequestParam String status) {
        return counterService.setOpen(id, status);
    }
}
