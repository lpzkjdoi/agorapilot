package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.publication.dtos.PublicationOccurrenceDTO;
import fr.maximechazard.agorapilot.back.publication.requests.CreatePublicationOccurrenceRequest;
import fr.maximechazard.agorapilot.back.publication.requests.CreatePublicationOccurrencesRequest;
import fr.maximechazard.agorapilot.back.publication.requests.RescheduleOccurrenceRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RequestMapping("/api/occurrences")
@RequiredArgsConstructor
@RestController
public class PublicationOccurrenceController {
    private final PublicationOccurrenceService publicationOccurrenceService;

    // -------------------------------- GET --------------------------------
    @GetMapping("/weekly")
    public ResponseEntity<Map<String, List<PublicationOccurrenceDTO>>> getWeekly() {
        return new ResponseEntity<>(publicationOccurrenceService.getWeeklyOccurrences(), HttpStatus.OK);
    }

    /** Diffusions en échec, de la plus récente à la plus ancienne. */
    @GetMapping("/failed")
    public ResponseEntity<List<PublicationOccurrenceDTO>> findFailed() {
        return ResponseEntity.ok(publicationOccurrenceService.findFailed());
    }

    /**
     * Occurrences de {@code [from, to)} — le calendrier du mois, typiquement.
     * Avec {@code campaignId}, seulement celles des publications de cette
     * campagne.
     */
    @GetMapping
    public ResponseEntity<List<PublicationOccurrenceDTO>> findBetween(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long campaignId) {
        return ResponseEntity.ok(publicationOccurrenceService.findBetween(from, to, campaignId));
    }

    // -------------------------------- POST --------------------------------

    /**
     * Planifie la diffusion d'une publication sur un ou plusieurs canaux.
     * <p>
     * Rien n'est diffusé ici : l'occurrence naît {@code SCHEDULED} avec ses
     * livraisons en attente, et c'est {@code PublicationOccurrenceScheduler} qui
     * les sert à l'heure dite. Avec une {@code date} seule, cette heure est
     * choisie dans la fenêtre de publication du jour.
     */
    @PostMapping
    public ResponseEntity<PublicationOccurrenceDTO> create(@Valid @RequestBody CreatePublicationOccurrenceRequest request) {
        return new ResponseEntity<>(publicationOccurrenceService.create(request), HttpStatus.CREATED);
    }

    /**
     * Planifie une publication à plusieurs dates d'un coup (le 11/11, le 4/12…).
     * Tout ou rien : une date refusée n'en programme aucune.
     */
    @PostMapping("/batch")
    public ResponseEntity<List<PublicationOccurrenceDTO>> createAll(@Valid @RequestBody CreatePublicationOccurrencesRequest request) {
        return new ResponseEntity<>(publicationOccurrenceService.createAll(request), HttpStatus.CREATED);
    }

    /**
     * Reprend une diffusion en échec, au jour (et à l'heure) demandés : ses
     * canaux en échec repartent en attente. À l'utilisateur de vérifier avant
     * que le post n'est pas déjà en ligne.
     */
    @PostMapping("/{id}/retry")
    public ResponseEntity<PublicationOccurrenceDTO> retry(@PathVariable Long id,
                                                          @Valid @RequestBody RescheduleOccurrenceRequest request) {
        return ResponseEntity.ok(publicationOccurrenceService.retry(id, request));
    }

    // -------------------------------- PUT --------------------------------

    /** Change le jour d'une diffusion, fixe son heure, ou la rend automatique. */
    @PutMapping("/{id}/schedule")
    public ResponseEntity<PublicationOccurrenceDTO> reschedule(@PathVariable Long id,
                                                               @Valid @RequestBody RescheduleOccurrenceRequest request) {
        return ResponseEntity.ok(publicationOccurrenceService.reschedule(id, request));
    }

    // -------------------------------- DELETE --------------------------------

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> cancel(@PathVariable Long id) {
        publicationOccurrenceService.cancel(id);
        return ResponseEntity.noContent().build();
    }
}
