package fr.maximechazard.agorapilot.back.event;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface LocalEventRepository extends JpaRepository<LocalEvent, Long> {

    /** Un événement archivé est un événement supprimé : il n'apparaît plus nulle part. */
    List<LocalEvent> findAllByArchivedFalseOrderByStartsAtAscIdAsc();

    Optional<LocalEvent> findByIdAndArchivedFalse(Long id);
}
