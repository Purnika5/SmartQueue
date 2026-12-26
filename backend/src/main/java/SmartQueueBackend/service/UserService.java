package SmartQueueBackend.service;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.entity.User;
import SmartQueueBackend.error.ApiException;
import SmartQueueBackend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
public class UserService {

    private static final Set<String> STAFF_ROLES = Set.of("STAFF", "ADMIN");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    /** Public sign-up. Always creates a customer; staff accounts are created by an admin. */
    public User register(Requests.Register request) {
        return create(request.name(), request.email(), request.password(), "CUSTOMER");
    }

    public User createStaff(Requests.CreateUser request) {
        String role = request.role().toUpperCase();
        if (!STAFF_ROLES.contains(role)) {
            throw ApiException.badRequest("Choose Staff or Admin as the role.");
        }
        return create(request.name(), request.email(), request.password(), role);
    }

    public User authenticate(Requests.Login request) {
        return userRepository.findByEmailIgnoreCase(request.email().trim())
                .filter(user -> passwordEncoder.matches(request.password(), user.getPassword()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "That email and password don't match."));
    }

    public List<User> getTeam() {
        return userRepository.findByRoleInOrderByIdAsc(List.of("ADMIN", "STAFF"));
    }

    private User create(String name, String email, String password, String role) {
        String cleanEmail = email.trim().toLowerCase();
        if (userRepository.findByEmailIgnoreCase(cleanEmail).isPresent()) {
            throw ApiException.conflict("An account with that email already exists.");
        }
        User user = new User();
        user.setName(name.trim());
        user.setEmail(cleanEmail);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole(role);
        return userRepository.save(user);
    }
}
