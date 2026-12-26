package fr.maximechazard.agorapilot.back.event;

import fr.maximechazard.agorapilot.back.event.dtos.LocalEventDTO;
import fr.maximechazard.agorapilot.back.event.requests.DuplicateLocalEventRequest;
import fr.maximechazard.agorapilot.back.event.requests.LocalEventRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Les événements de la commune, que publications et résumés annonceront. */
@RequestMapping("/api/events")
@RequiredArgsConstructor
@RestController
public class LocalEventController {
    private final LocalEventService service;

    @GetMapping
    public List<LocalEventDTO> getAll() {
        return service.getAll();
    }

    @GetMapping("/{id}")
    public LocalEventDTO getById(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    public ResponseEntity<LocalEventDTO> create(@Valid @RequestBody LocalEventRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    /** Copie l'événement à une autre date, avec la même durée. */
    @PostMapping("/{id}/duplication")
    public ResponseEntity<LocalEventDTO> duplicate(@PathVariable Long id,
                                                   @Valid @RequestBody DuplicateLocalEventRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.duplicate(id, request));
    }

    /** Répond {@code 409} si l'événement est déjà annulé. */
    @PostMapping("/{id}/cancellation")
    public LocalEventDTO cancel(@PathVariable Long id) {
        return service.cancel(id);
    }

    /** Lève l'annulation. Répond {@code 409} si l'événement n'est pas annulé. */
    @DeleteMapping("/{id}/cancellation")
    public LocalEventDTO restore(@PathVariable Long id) {
        return service.restore(id);
    }

    @PutMapping("/{id}")
    public LocalEventDTO update(@PathVariable Long id, @Valid @RequestBody LocalEventRequest request) {
        return service.update(id, request);
    }

    /** Archive l'événement, qui disparaît de l'application. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> archive(@PathVariable Long id) {
        service.archive(id);
        return ResponseEntity.noContent().build();
    }
}
