package fr.maximechazard.agorapilot.back.event;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedBy;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Duration;
import java.time.LocalDateTime;

/**
 * Ce qui a lieu dans la commune : concert, marché, cérémonie… À distinguer d'une
 * campagne, la période où l'on en parle, et d'une publication, ce que l'on
 * diffuse.
 * <p>
 * « Local » pour ne pas se confondre avec les événements internes de
 * l'application ({@code OccurrenceFailedEvent}, {@code SecurityEvent}…).
 */
@Entity
@Table(name = "local_events")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
public class LocalEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    private String location;

    @Column(nullable = false)
    private LocalDateTime startsAt;

    /** Facultative. Pour une journée entière : minuit du dernier jour, inclus. */
    private LocalDateTime endsAt;

    @Column(nullable = false)
    private boolean allDay;

    @Column(nullable = false)
    private boolean canceled = false;

    @Column(nullable = false)
    private boolean archived = false;

    @CreatedDate
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @CreatedBy
    @Column(updatable = false, length = 32)
    private String createdBy;

    @LastModifiedDate
    private LocalDateTime updatedAt;

    @LastModifiedBy
    @Column(length = 32)
    private String updatedBy;

    public LocalEvent(String title, String description, String location,
                      LocalDateTime startsAt, LocalDateTime endsAt, boolean allDay) {
        update(title, description, location, startsAt, endsAt, allDay);
    }

    /** Remplace la fiche. Un événement annulé le reste : l'annulation se lève à part. */
    public void update(String title, String description, String location,
                       LocalDateTime startsAt, LocalDateTime endsAt, boolean allDay) {
        this.title = title.strip();
        this.description = blankToNull(description);
        this.location = blankToNull(location);
        this.allDay = allDay;
        this.startsAt = allDay ? midnight(startsAt) : startsAt;
        this.endsAt = allDay ? midnight(endsAt) : endsAt;
    }

    /**
     * Le même événement à une autre date, avec la même durée. La copie n'est
     * jamais annulée, même si l'original l'est.
     */
    public LocalEvent copyAt(LocalDateTime newStart) {
        LocalDateTime start = allDay ? midnight(newStart) : newStart;
        LocalDateTime end = endsAt == null ? null : start.plus(Duration.between(startsAt, endsAt));

        return new LocalEvent(title, description, location, start, end, allDay);
    }

    /**
     * Vrai une fois l'événement terminé. Sans heure de fin, il est tenu pour en
     * cours jusqu'au soir : un concert commencé à 20 h n'est pas passé à 20 h 01.
     */
    public boolean isPastAt(LocalDateTime now) {
        LocalDateTime over = endsAt != null && !allDay
                ? endsAt
                : midnight(endsAt != null ? endsAt : startsAt).plusDays(1);

        return !over.isAfter(now);
    }

    public void cancel() {
        canceled = true;
    }

    public void restore() {
        canceled = false;
    }

    public void archive() {
        archived = true;
    }

    private static LocalDateTime midnight(LocalDateTime dateTime) {
        return dateTime == null ? null : dateTime.toLocalDate().atStartOfDay();
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }
}
