package fr.maximechazard.agorapilot.back.event.requests;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;

import java.time.LocalDateTime;

/** Corps de {@code POST /api/events/{id}/duplication} : le début de la copie, sa fin se déduit de la durée. */
@Getter
@SuppressWarnings("unused")
public class DuplicateLocalEventRequest {
    @NotNull
    private LocalDateTime startsAt;
}
