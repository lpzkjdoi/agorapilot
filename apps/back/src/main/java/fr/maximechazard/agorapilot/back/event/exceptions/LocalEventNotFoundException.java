package fr.maximechazard.agorapilot.back.event.exceptions;

/** Inconnu ou supprimé (archivé) : {@code 404}. */
public class LocalEventNotFoundException extends RuntimeException {

    public LocalEventNotFoundException(Long id) {
        super("Événement " + id + " introuvable");
    }
}
