package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.User;
import SmartQueueBackend.service.QueueTicketService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/queue")
public class QueueController {

    private final QueueTicketService tickets;

    public QueueController(QueueTicketService tickets) {
        this.tickets = tickets;
    }

    @PostMapping("/join")
    public Views.Tracking join(@Valid @RequestBody Requests.Join request, @AuthenticationPrincipal User user) {
        return tickets.join(request, user);
    }

    @GetMapping("/track/{code}")
    public Views.Tracking track(@PathVariable String code) {
        return tickets.track(code);
    }

    @PostMapping("/track/{code}/cancel")
    public Views.Tracking cancel(@PathVariable String code) {
        return tickets.cancel(code);
    }

    @PostMapping("/track/{code}/feedback")
    public Views.Tracking feedback(@PathVariable String code, @Valid @RequestBody Requests.Feedback feedback) {
        return tickets.rate(code, feedback);
    }

    @GetMapping("/mine")
    public List<Views.MyTicket> mine(@AuthenticationPrincipal User user) {
        return tickets.myTickets(user);
    }

    @GetMapping("/board")
    public Views.Board board() {
        return tickets.board();
    }
}
