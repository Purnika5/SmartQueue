package SmartQueueBackend.repository;

import SmartQueueBackend.entity.Ticket;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface TicketRepository extends JpaRepository<Ticket, Long> {

    long countByStatus(String status);

    long countByService_IdAndStatus(Long serviceId, String status);

    long countByStatusAndCompletedAtGreaterThanEqual(String status, LocalDateTime since);

    long countByTokenNumberStartingWithAndCreatedAtGreaterThanEqual(String prefix, LocalDateTime since);

    boolean existsByService_IdAndVisitorEmailIgnoreCaseAndStatusIn(Long serviceId, String email, List<String> statuses);

    Optional<Ticket> findByTrackingCode(String trackingCode);

    /**
     * The next person in line. The row is locked, and rows another counter has already locked are
     * skipped (timeout -2 = SKIP LOCKED), so two counters can never call the same ticket.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "-2"))
    @Query("""
        SELECT t FROM Ticket t
        WHERE t.service.id = :serviceId AND t.status = 'WAITING'
        ORDER BY t.effectiveAt ASC, t.id ASC
    """)
    List<Ticket> findNextWaiting(@Param("serviceId") Long serviceId, Limit limit);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Ticket t WHERE t.id = :id")
    Optional<Ticket> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Ticket t WHERE t.trackingCode = :code")
    Optional<Ticket> findByTrackingCodeForUpdate(@Param("code") String code);

    @Query("""
        SELECT COUNT(t) FROM Ticket t
        WHERE t.service.id = :serviceId AND t.status = 'WAITING'
        AND (t.effectiveAt < :effectiveAt OR (t.effectiveAt = :effectiveAt AND t.id < :id))
    """)
    long countAhead(@Param("serviceId") Long serviceId, @Param("effectiveAt") LocalDateTime effectiveAt,
                    @Param("id") Long id);

    List<Ticket> findByService_IdAndStatusOrderByEffectiveAtAscIdAsc(Long serviceId, String status);

    List<Ticket> findByStatusOrderByEffectiveAtAscIdAsc(String status, Limit limit);

    List<Ticket> findByUser_IdOrderByIdDesc(Long userId, Limit limit);

    Optional<Ticket> findTopByCounter_IdAndStatusOrderByCalledAtDesc(Long counterId, String status);

    List<Ticket> findByCounter_IdAndStatusAndCompletedAtGreaterThanEqualOrderByCompletedAtDesc(
            Long counterId, String status, LocalDateTime since);

    List<Ticket> findByService_IdAndStatusOrderByCompletedAtDesc(Long serviceId, String status, Limit limit);

    List<Ticket> findByCreatedAtGreaterThanEqualOrderByIdAsc(LocalDateTime since);

    List<Ticket> findByCreatedAtBetween(LocalDateTime from, LocalDateTime until);

    /** Open tickets from an earlier day. The first version saved some tickets without a date: those are old too. */
    @Query("SELECT t FROM Ticket t WHERE t.status IN :statuses AND (t.createdAt < :before OR t.createdAt IS NULL)")
    List<Ticket> findOpenBefore(@Param("statuses") List<String> statuses, @Param("before") LocalDateTime before);
}
