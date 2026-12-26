package fr.maximechazard.agorapilot.back.event.requests;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;

import java.time.LocalDateTime;

/**
 * Corps de {@code POST /api/events} et de {@code PUT /api/events/{id}}.
 * <p>
 * Aucune date n'est tenue d'être future : une exposition déjà commencée doit
 * pouvoir être saisie.
 */
@Getter
@SuppressWarnings("unused")
public class LocalEventRequest {
    @NotBlank
    @Size(max = 255)
    private String title;

    @Size(max = 10000)
    private String description;

    @Size(max = 255)
    private String location;

    @NotNull
    private LocalDateTime startsAt;

    private LocalDateTime endsAt;

    /** Absent : faux. */
    private Boolean allDay;

    public boolean isWholeDay() {
        return Boolean.TRUE.equals(allDay);
    }

    /** Pour une journée entière, seuls les jours comptent. */
    @AssertTrue(message = "La fin doit suivre le début")
    boolean isPeriodOrdered() {
        if (startsAt == null || endsAt == null) {
            return true;
        }
        return isWholeDay()
                ? !endsAt.toLocalDate().isBefore(startsAt.toLocalDate())
                : !endsAt.isBefore(startsAt);
    }
}
