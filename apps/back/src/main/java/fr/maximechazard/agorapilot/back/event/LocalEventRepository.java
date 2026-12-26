package fr.maximechazard.agorapilot.back.event;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface LocalEventRepository extends JpaRepository<LocalEvent, Long> {

    /** Un événement archivé est un événement supprimé : il n'apparaît plus nulle part. */
    List<LocalEvent> findAllByArchivedFalseOrderByStartsAtAscIdAsc();

    Optional<LocalEvent> findByIdAndArchivedFalse(Long id);

    /** Pour chaque événement annoncé, les diffusions encore programmées ; ceux qui n'en ont pas sont absents. */
    @Query("""
            select event.id as eventId, count(occurrence) as total
            from PublicationOccurrence occurrence join occurrence.publication.events event
            where occurrence.status = SCHEDULED
            group by event.id""")
    List<ScheduledOccurrences> countScheduledOccurrences();

    @Query("""
            select count(occurrence)
            from PublicationOccurrence occurrence join occurrence.publication.events event
            where occurrence.status = SCHEDULED and event.id = :eventId""")
    long countScheduledOccurrencesOf(Long eventId);

    interface ScheduledOccurrences {
        Long getEventId();

        long getTotal();
    }
}
