package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.service.AnalyticsService;
import SmartQueueBackend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AnalyticsService analytics;
    private final UserService users;

    public AdminController(AnalyticsService analytics, UserService users) {
        this.analytics = analytics;
        this.users = users;
    }

    @GetMapping("/stats")
    public Views.Stats stats(@RequestParam(defaultValue = "today") String range) {
        return analytics.stats("week".equals(range));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam(defaultValue = "today") String range) {
        // The byte-order mark makes Excel read names in Indian scripts correctly.
        byte[] body = ("\uFEFF" + analytics.csv("week".equals(range))).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"smartqueue-" + range.replaceAll("[^a-z]", "") + "-" + LocalDate.now() + ".csv\"")
                .body(body);
    }

    @GetMapping("/team")
    public List<Views.UserView> team() {
        return users.getTeam().stream().map(Views.UserView::of).toList();
    }

    @PostMapping("/team")
    public Views.UserView addTeamMember(@Valid @RequestBody Requests.CreateUser request) {
        return Views.UserView.of(users.createStaff(request));
    }
}
