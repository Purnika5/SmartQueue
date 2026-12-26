package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Views;
import SmartQueueBackend.service.QueueTicketService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/staff")
public class StaffController {

    private final QueueTicketService tickets;

    public StaffController(QueueTicketService tickets) {
        this.tickets = tickets;
    }

    @GetMapping("/desk/{counterId}")
    public Views.Desk desk(@PathVariable Long counterId) {
        return tickets.desk(counterId);
    }

    @PostMapping("/next")
    public Views.TicketView callNext(@RequestParam Long counterId) {
        return tickets.callNext(counterId);
    }

    @PostMapping("/complete/{ticketId}")
    public Views.TicketView complete(@PathVariable Long ticketId) {
        return tickets.complete(ticketId);
    }

    @PostMapping("/skip/{ticketId}")
    public Views.TicketView skip(@PathVariable Long ticketId) {
        return tickets.skip(ticketId);
    }

    @PostMapping("/recall/{ticketId}")
    public Views.TicketView recall(@PathVariable Long ticketId) {
        return tickets.recall(ticketId);
    }

    @PostMapping("/requeue/{ticketId}")
    public Views.TicketView requeue(@PathVariable Long ticketId) {
        return tickets.requeue(ticketId);
    }

    @PostMapping("/transfer/{ticketId}")
    public Views.TicketView transfer(@PathVariable Long ticketId, @RequestParam Long serviceId) {
        return tickets.transfer(ticketId, serviceId);
    }
}
