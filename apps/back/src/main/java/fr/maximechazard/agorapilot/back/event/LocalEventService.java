package fr.maximechazard.agorapilot.back.event;

import fr.maximechazard.agorapilot.back.event.LocalEventRepository.ScheduledOccurrences;
import fr.maximechazard.agorapilot.back.event.dtos.LocalEventDTO;
import fr.maximechazard.agorapilot.back.event.exceptions.LocalEventNotFoundException;
import fr.maximechazard.agorapilot.back.event.exceptions.LocalEventStateException;
import fr.maximechazard.agorapilot.back.event.requests.DuplicateLocalEventRequest;
import fr.maximechazard.agorapilot.back.event.requests.LocalEventRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Un événement archivé est traité partout comme inexistant : {@code 404} en
 * lecture comme en écriture.
 */
@Service
@RequiredArgsConstructor
public class LocalEventService {
    private final LocalEventRepository repository;
    private final Clock clock;

    /** Tous les événements, passés compris, dans l'ordre chronologique. */
    @Transactional(readOnly = true)
    public List<LocalEventDTO> getAll() {
        Map<Long, Long> scheduled = repository.countScheduledOccurrences().stream()
                .collect(Collectors.toMap(ScheduledOccurrences::getEventId, ScheduledOccurrences::getTotal));

        return repository.findAllByArchivedFalseOrderByStartsAtAscIdAsc().stream()
                .map(event -> toDTO(event, scheduled.getOrDefault(event.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public LocalEventDTO getById(Long id) {
        return toDTO(find(id));
    }

    @Transactional
    public LocalEventDTO create(LocalEventRequest request) {
        return save(new LocalEvent(request.getTitle(), request.getDescription(), request.getLocation(),
                request.getStartsAt(), request.getEndsAt(), request.isWholeDay()));
    }

    @Transactional
    public LocalEventDTO update(Long id, LocalEventRequest request) {
        LocalEvent event = find(id);
        event.update(request.getTitle(), request.getDescription(), request.getLocation(),
                request.getStartsAt(), request.getEndsAt(), request.isWholeDay());

        return save(event);
    }

    @Transactional
    public LocalEventDTO duplicate(Long id, DuplicateLocalEventRequest request) {
        return save(find(id).copyAt(request.getStartsAt()));
    }

    /** Annule l'événement, même passé : une annulation de dernière minute se saisit parfois après coup. */
    @Transactional
    public LocalEventDTO cancel(Long id) {
        LocalEvent event = find(id);

        if (event.isCanceled()) {
            throw new LocalEventStateException("L'événement " + id + " est déjà annulé");
        }

        event.cancel();
        return save(event);
    }

    /** Lève l'annulation : l'événement est maintenu, ou avait été annulé par erreur. */
    @Transactional
    public LocalEventDTO restore(Long id) {
        LocalEvent event = find(id);

        if (!event.isCanceled()) {
            throw new LocalEventStateException("L'événement " + id + " n'est pas annulé");
        }

        event.restore();
        return save(event);
    }

    /** « Supprime » un événement en l'archivant : la ligne reste en base, pour l'historique. */
    @Transactional
    public void archive(Long id) {
        LocalEvent event = find(id);
        event.archive();
        repository.save(event);
    }

    private LocalEvent find(Long id) {
        return repository.findByIdAndArchivedFalse(id).orElseThrow(() -> new LocalEventNotFoundException(id));
    }

    /** Écrit tout de suite, pour renvoyer la date et l'auteur de la modification à jour. */
    private LocalEventDTO save(LocalEvent event) {
        return toDTO(repository.saveAndFlush(event));
    }

    private LocalEventDTO toDTO(LocalEvent event) {
        return toDTO(event, repository.countScheduledOccurrencesOf(event.getId()));
    }

    private LocalEventDTO toDTO(LocalEvent event, long scheduledOccurrences) {
        return new LocalEventDTO(event.getId(), event.getTitle(), event.getDescription(), event.getLocation(),
                event.getStartsAt(), event.getEndsAt(), event.isAllDay(), event.isCanceled(),
                event.isPastAt(LocalDateTime.now(clock)), scheduledOccurrences,
                event.getCreatedAt(), event.getCreatedBy(), event.getUpdatedAt(), event.getUpdatedBy());
    }
}
