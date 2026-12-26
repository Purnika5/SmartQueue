package SmartQueueBackend.repository;

import SmartQueueBackend.entity.QueueService;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface QueueServiceRepository extends JpaRepository<QueueService, Long> {

    List<QueueService> findAllByOrderByIdAsc();

    /** Taken while issuing a token, so that two visitors never get the same number. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM QueueService s ORDER BY s.id")
    List<QueueService> lockAll();
}
