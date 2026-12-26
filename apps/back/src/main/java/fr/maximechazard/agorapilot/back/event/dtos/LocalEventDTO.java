package fr.maximechazard.agorapilot.back.event.dtos;

import java.time.LocalDateTime;

/**
 * @param endsAt   {@code null} sans fin connue ; pour une journée entière, minuit du dernier jour, inclus
 * @param scheduledOccurrences diffusions encore programmées des publications qui l'annoncent
 * @param past     déduit des dates à la lecture, jamais stocké
 */
public record LocalEventDTO(
        Long id,
        String title,
        String description,
        String location,
        LocalDateTime startsAt,
        LocalDateTime endsAt,
        boolean allDay,
        boolean canceled,
        boolean past,
        long scheduledOccurrences,
        LocalDateTime createdAt,
        String createdBy,
        LocalDateTime updatedAt,
        String updatedBy
) {
}
