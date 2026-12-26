package fr.maximechazard.agorapilot.back.publication.requests;

import fr.maximechazard.agorapilot.back.publication.PublicationStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;

import java.util.List;

@Getter
@SuppressWarnings("unused")
public class CreatePublicationRequest {

    @NotBlank
    @Size(max = 10000)
    private String content;

    private PublicationStatus status;

    /** Événements annoncés ; absent, aucun. */
    @Size(max = 50, message = "Une publication ne peut pas annoncer plus de 50 événements")
    private List<@NotNull Long> eventIds;
}
