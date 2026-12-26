package fr.maximechazard.agorapilot.back.publication.dtos;

import java.time.LocalDateTime;

/**
 * Un événement tel que le porte une publication qui l'annonce : de quoi le nommer,
 * et signaler une diffusion prévue trop tard ou pour un événement annulé.
 */
public record PublicationEventDTO(
        Long id,
        String title,
        LocalDateTime startsAt,
        LocalDateTime endsAt,
        boolean allDay,
        boolean canceled
) {
}
