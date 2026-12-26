package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.campaign.Campaign;
import fr.maximechazard.agorapilot.back.event.LocalEvent;
import fr.maximechazard.agorapilot.back.media.MediaMapper;
import fr.maximechazard.agorapilot.back.media.dtos.MediaSummaryDTO;
import fr.maximechazard.agorapilot.back.publication.dtos.PublicationCampaignDTO;
import fr.maximechazard.agorapilot.back.publication.dtos.PublicationDTO;
import fr.maximechazard.agorapilot.back.publication.dtos.PublicationEventDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class PublicationMapper {
    private final MediaMapper mediaMapper;

    public PublicationDTO toDTO(Publication publication) {
        List<MediaSummaryDTO> medias = publication.getMedias() == null
                ? List.of()
                : publication.getMedias().stream()
                             .map(PublicationMedia::getMedia)
                             .map(mediaMapper::toSummaryDTO)
                             .toList();

        Campaign campaign = publication.getCampaign();

        return new PublicationDTO(
                publication.getId(),
                publication.getContent(),
                publication.getStatus(),
                medias,
                campaign == null ? null : new PublicationCampaignDTO(campaign.getId(), campaign.getName()),
                eventsOf(publication),
                publication.getCreatedAt(),
                publication.getCreatedBy(),
                publication.getUpdatedAt(),
                publication.getUpdatedBy()
        );
    }

    private static List<PublicationEventDTO> eventsOf(Publication publication) {
        return publication.getEvents().stream()
                .filter(event -> !event.isArchived())
                .sorted(Comparator.comparing(LocalEvent::getStartsAt).thenComparing(LocalEvent::getId))
                .map(event -> new PublicationEventDTO(event.getId(), event.getTitle(), event.getStartsAt(),
                        event.getEndsAt(), event.isAllDay(), event.isCanceled()))
                .toList();
    }
}
