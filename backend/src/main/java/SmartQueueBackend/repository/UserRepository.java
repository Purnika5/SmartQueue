package SmartQueueBackend.repository;

import SmartQueueBackend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByRole(String role);

    List<User> findByRoleInOrderByIdAsc(List<String> roles);
}
