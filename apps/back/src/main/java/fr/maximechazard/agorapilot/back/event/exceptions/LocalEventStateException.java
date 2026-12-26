package fr.maximechazard.agorapilot.back.event.exceptions;

/** L'événement est déjà annulé, ou ne l'est pas : {@code 409}. */
public class LocalEventStateException extends RuntimeException {

    public LocalEventStateException(String message) {
        super(message);
    }
}
