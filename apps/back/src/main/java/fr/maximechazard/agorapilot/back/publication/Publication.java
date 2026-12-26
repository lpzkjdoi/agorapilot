package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.campaign.Campaign;
import fr.maximechazard.agorapilot.back.event.LocalEvent;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedBy;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Entity
@Table(name = "publications")
@NoArgsConstructor
@Data
@EntityListeners(AuditingEntityListener.class)
public class Publication {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Column(columnDefinition = "TEXT", nullable = false)
    private String content;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PublicationStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "campaign_id")
    private Campaign campaign;

    @OneToMany(mappedBy = "publication", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PublicationOccurrence> occurrences = new ArrayList<>();

    /**
     * Visuels rattachés, dans l'ordre choisi. La cascade porte sur le
     * rattachement, jamais sur le média lui-même : détacher une affiche ne
     * l'efface pas de la médiathèque, où d'autres publications peuvent s'en
     * servir.
     */
    @OneToMany(mappedBy = "publication", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<PublicationMedia> medias = new ArrayList<>();

    /** Événements annoncés. Un événement supprimé (archivé) y reste, sans être montré. */
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    @ManyToMany
    @JoinTable(
            name = "publication_events",
            joinColumns = @JoinColumn(name = "publication_id"),
            inverseJoinColumns = @JoinColumn(name = "event_id")
    )
    private Set<LocalEvent> events = new LinkedHashSet<>();

    @Column(nullable = false)
    private Boolean archived = false;

    @CreatedDate
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    private LocalDateTime updatedAt;

    /** Pseudo de l'auteur ; vide pour ce qui précède la traçabilité. */
    @CreatedBy
    @Column(updatable = false, length = 32)
    private String createdBy;

    /** Pseudo du dernier à l'avoir modifiée (texte, statut, visuels, campagne, suppression). */
    @LastModifiedBy
    @Column(length = 32)
    private String updatedBy;

    public Publication(String content, PublicationStatus status) {
        this.content = content;
        this.status = status == null ? PublicationStatus.DRAFT : status;
    }
}
