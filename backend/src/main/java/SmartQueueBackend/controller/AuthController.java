package SmartQueueBackend.controller;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.User;
import SmartQueueBackend.security.TokenService;
import SmartQueueBackend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;
    private final TokenService tokenService;

    public AuthController(UserService userService, TokenService tokenService) {
        this.userService = userService;
        this.tokenService = tokenService;
    }

    @PostMapping("/register")
    public Views.Session register(@Valid @RequestBody Requests.Register request) {
        return session(userService.register(request));
    }

    @PostMapping("/login")
    public Views.Session login(@Valid @RequestBody Requests.Login request) {
        return session(userService.authenticate(request));
    }

    @GetMapping("/me")
    public Views.UserView me(@AuthenticationPrincipal User user) {
        return Views.UserView.of(user);
    }

    private Views.Session session(User user) {
        return new Views.Session(Views.UserView.of(user), tokenService.issue(user));
    }
}
