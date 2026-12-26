package fr.maximechazard.agorapilot.back.event;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

/** Règles de dates d'un événement : journée entière, passé ou non, copie. */
class LocalEventTest {

    private static final LocalDateTime SATURDAY_8PM = LocalDateTime.of(2027, 1, 16, 20, 0);

    private static LocalEvent concert(LocalDateTime end) {
        return new LocalEvent("Concert", null, null, SATURDAY_8PM, end, false);
    }

    @Test
    void nettoieLesTextesEtVideLesChampsBlancs() {
        LocalEvent event = new LocalEvent("  Concert ", "  ", "", SATURDAY_8PM, null, false);

        assertThat(event.getTitle()).isEqualTo("Concert");
        assertThat(event.getDescription()).isNull();
        assertThat(event.getLocation()).isNull();
    }

    @Test
    void rameneAMinuitUneJourneeEntiere() {
        LocalEvent event = new LocalEvent("Fête", null, null, SATURDAY_8PM, SATURDAY_8PM.plusDays(1), true);

        assertThat(event.getStartsAt()).isEqualTo("2027-01-16T00:00");
        assertThat(event.getEndsAt()).isEqualTo("2027-01-17T00:00");
    }

    @Test
    void estPasseDesSonHeureDeFin() {
        LocalEvent event = concert(SATURDAY_8PM.plusHours(2));

        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 16, 21, 59))).isFalse();
        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 16, 22, 0))).isTrue();
    }

    @Test
    void sansFinResteEnCoursJusquAuSoir() {
        LocalEvent event = concert(null);

        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 16, 23, 59))).isFalse();
        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 17, 0, 0))).isTrue();
    }

    @Test
    void uneJourneeEntiereInclutSonDernierJour() {
        LocalEvent event = new LocalEvent("Fête", null, null, SATURDAY_8PM, SATURDAY_8PM.plusDays(1), true);

        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 17, 23, 59))).isFalse();
        assertThat(event.isPastAt(LocalDateTime.of(2027, 1, 18, 0, 0))).isTrue();
    }

    @Test
    void laCopieGardeLaDureeMaisPasLAnnulation() {
        LocalEvent event = new LocalEvent("Marché", "Producteurs", "Place", SATURDAY_8PM, SATURDAY_8PM.plusHours(5), false);
        event.cancel();

        LocalEvent copy = event.copyAt(SATURDAY_8PM.plusDays(7));

        assertThat(copy.getStartsAt()).isEqualTo("2027-01-23T20:00");
        assertThat(copy.getEndsAt()).isEqualTo("2027-01-24T01:00");
        assertThat(copy.getDescription()).isEqualTo("Producteurs");
        assertThat(copy.getLocation()).isEqualTo("Place");
        assertThat(copy.isCanceled()).isFalse();
        assertThat(event.isCanceled()).isTrue();
        assertThat(event.getStartsAt()).isEqualTo(SATURDAY_8PM);
    }

    @Test
    void laCopieDUneJourneeEntiereGardeSonNombreDeJours() {
        LocalEvent event = new LocalEvent("Fête", null, null, SATURDAY_8PM, SATURDAY_8PM.plusDays(1), true);

        LocalEvent copy = event.copyAt(LocalDateTime.of(2027, 2, 6, 15, 30));

        assertThat(copy.getStartsAt()).isEqualTo("2027-02-06T00:00");
        assertThat(copy.getEndsAt()).isEqualTo("2027-02-07T00:00");
    }

    @Test
    void laCopieSansFinResteSansFin() {
        assertThat(concert(null).copyAt(SATURDAY_8PM.plusDays(1)).getEndsAt()).isNull();
    }
}
