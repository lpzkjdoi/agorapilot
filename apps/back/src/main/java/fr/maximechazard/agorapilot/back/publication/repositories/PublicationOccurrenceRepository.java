package fr.maximechazard.agorapilot.back.publication.repositories;

import fr.maximechazard.agorapilot.back.publication.PublicationOccurrence;
import fr.maximechazard.agorapilot.back.publication.PublicationOccurrenceStatus;
import fr.maximechazard.agorapilot.back.publication.recurrence.OccurrenceSeries;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface PublicationOccurrenceRepository extends JpaRepository<PublicationOccurrence, Long> {
    /** Intervalle semi-ouvert {@code [start, end)} : {@code Between} inclurait la borne haute. */
    List<PublicationOccurrence> findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(LocalDateTime start, LocalDateTime end);

    /** Toutes les diffusions des publications vivantes d'une campagne, dans l'ordre chronologique. */
    List<PublicationOccurrence> findAllByPublicationCampaignIdAndPublicationArchivedFalseOrderByScheduledAtAsc(Long campaignId);

    List<PublicationOccurrence> findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThanAndPublicationCampaignId(
            LocalDateTime start, LocalDateTime end, Long campaignId);

    List<PublicationOccurrence> findAllByScheduledAtBeforeAndStatus(LocalDateTime scheduledAt, PublicationOccurrenceStatus status);

    /** Intervalle semi-ouvert {@code [start, end)}, comme ci-dessus. */
    long countByStatusAndScheduledAtGreaterThanEqualAndScheduledAtLessThan(PublicationOccurrenceStatus status, LocalDateTime start, LocalDateTime end);

    long countByStatus(PublicationOccurrenceStatus status);

    List<PublicationOccurrence> findAllByStatusOrderByScheduledAtDesc(PublicationOccurrenceStatus status);

    List<PublicationOccurrence> findAllBySeriesAndStatus(OccurrenceSeries series, PublicationOccurrenceStatus status);

    /** Les diffusions de la série encore programmées après {@code from}. */
    long countBySeriesAndStatusAndScheduledAtAfter(OccurrenceSeries series, PublicationOccurrenceStatus status, LocalDateTime from);

    /** Les cinq prochaines occurrences d'un statut à partir de {@code from}, la plus proche d'abord. */
    List<PublicationOccurrence> findTop5ByStatusAndScheduledAtGreaterThanEqualOrderByScheduledAtAsc(PublicationOccurrenceStatus status, LocalDateTime from);
}
