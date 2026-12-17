package fr.maximechazard.agorapilot.back.publication;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SlotPlannerTest {

    private static final LocalDate DAY = LocalDate.of(2026, 10, 3);
    private static final LocalDateTime START = DAY.atTime(15, 0);
    private static final LocalDateTime END = DAY.atTime(22, 0);

    private static List<LocalTime> times(int count) {
        return SlotPlanner.plan(START, END, count).stream().map(LocalDateTime::toLocalTime).toList();
    }

    @Test
    void places_nothing_when_there_is_nothing_to_place() {
        assertThat(SlotPlanner.plan(START, END, 0)).isEmpty();
    }

    @Test
    void places_a_single_publication_in_the_middle_of_the_window() {
        assertThat(times(1)).containsExactly(LocalTime.of(18, 30));
    }

    @Test
    void spreads_publications_at_the_centre_of_equal_shares() {
        assertThat(times(2)).containsExactly(LocalTime.of(16, 45), LocalTime.of(20, 15));
        assertThat(times(3)).containsExactly(LocalTime.of(16, 10), LocalTime.of(18, 30), LocalTime.of(20, 50));
        // Parts de 84 min, centres à 15:42, 17:06… arrondis aux 5 minutes.
        assertThat(times(5)).containsExactly(
                LocalTime.of(15, 40), LocalTime.of(17, 5), LocalTime.of(18, 30),
                LocalTime.of(19, 55), LocalTime.of(21, 20));
    }

    @Test
    void keeps_ten_publications_inside_the_window_evenly_spaced() {
        List<LocalTime> slots = times(10);

        assertThat(slots).hasSize(10).isSorted();
        assertThat(slots.getFirst()).isEqualTo(LocalTime.of(15, 20));
        assertThat(slots.getLast()).isEqualTo(LocalTime.of(21, 40));
    }

    /** Pas de limite : l'écart se resserre, sans jamais sortir de la fenêtre. */
    @Test
    void never_leaves_the_window_however_many_publications() {
        List<LocalDateTime> slots = SlotPlanner.plan(START, END, 200);

        assertThat(slots).hasSize(200).isSorted()
                .allSatisfy(slot -> assertThat(slot).isBetween(START, END));
    }

    @Test
    void only_produces_five_minute_times() {
        assertThat(SlotPlanner.plan(START, END, 7))
                .allSatisfy(slot -> {
                    assertThat(slot.getMinute() % 5).isZero();
                    assertThat(slot.getSecond()).isZero();
                });
    }

    @Test
    void works_on_a_partial_window() {
        // Aujourd'hui, programmé à 18:32 : il reste 18:40–22:00.
        assertThat(SlotPlanner.plan(DAY.atTime(18, 40), END, 2).stream().map(LocalDateTime::toLocalTime))
                .containsExactly(LocalTime.of(19, 30), LocalTime.of(21, 10));
    }

    @Test
    void rejects_an_empty_window() {
        assertThatThrownBy(() -> SlotPlanner.plan(END, END, 1)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rounds_up_to_the_next_five_minutes() {
        assertThat(SlotPlanner.ceilToGranularity(DAY.atTime(18, 32, 10))).isEqualTo(DAY.atTime(18, 35));
        assertThat(SlotPlanner.ceilToGranularity(DAY.atTime(18, 35))).isEqualTo(DAY.atTime(18, 35));
    }

    // --- Marge autour des diffusions qui ne bougent pas ---------------------

    private static final Duration GAP = Duration.ofMinutes(30);

    private static List<LocalTime> timesAround(int count, LocalTime... fixed) {
        List<LocalDateTime> points = java.util.Arrays.stream(fixed).map(DAY::atTime).toList();
        return SlotPlanner.plan(START, END, count, points, GAP).stream().map(LocalDateTime::toLocalTime).toList();
    }

    private static void assertKeptAway(List<LocalTime> slots, LocalTime... fixed) {
        for (LocalTime slot : slots) {
            for (LocalTime point : fixed) {
                assertThat(Duration.between(slot, point).abs())
                        .as("%s trop près de l'heure fixe %s", slot, point)
                        .isGreaterThanOrEqualTo(GAP);
            }
        }
    }

    @Test
    void without_fixed_times_spreads_as_before() {
        for (int count = 0; count <= 12; count++) {
            assertThat(timesAround(count)).isEqualTo(times(count));
        }
    }

    @Test
    void a_zero_gap_spreads_as_before() {
        assertThat(SlotPlanner.plan(START, END, 5, List.of(DAY.atTime(17, 0)), Duration.ZERO))
                .isEqualTo(SlotPlanner.plan(START, END, 5));
    }

    /** Le cas de la feuille de route : une heure fixe à 17:30 côtoyait une automatique à 17:25. */
    @Test
    void keeps_automatic_slots_away_from_a_pinned_time() {
        // Sans marge, 5 diffusions : 15:40, 17:05, 18:30… et 17:05 est à 25 min de 17:30.
        List<LocalTime> slots = timesAround(5, LocalTime.of(17, 30));

        assertThat(slots).hasSize(5).isSorted();
        assertKeptAway(slots, LocalTime.of(17, 30));
    }

    @Test
    void the_gap_itself_is_allowed() {
        // 1 diffusion, heure fixe à 18:30 : libres 15:00–18:00 et 19:00–22:00,
        // le milieu de ces 6 h tombe pile sur le bord de la marge.
        assertThat(timesAround(1, LocalTime.of(18, 30))).containsExactly(LocalTime.of(18, 0));
    }

    @Test
    void spreads_over_the_free_pieces_as_if_end_to_end() {
        // Heure fixe à 17:00 : 1 h 30 libre avant, 4 h 30 après.
        assertThat(timesAround(2, LocalTime.of(17, 0)))
                .containsExactly(LocalTime.of(16, 30), LocalTime.of(20, 30));
    }

    @Test
    void handles_several_fixed_times_in_any_order() {
        LocalTime[] fixed = {LocalTime.of(20, 0), LocalTime.of(16, 0), LocalTime.of(18, 0)};
        List<LocalTime> slots = timesAround(6, fixed);

        assertThat(slots).hasSize(6).isSorted();
        assertKeptAway(slots, fixed);
        assertThat(slots).allSatisfy(slot -> assertThat(slot).isBetween(LocalTime.of(15, 0), LocalTime.of(22, 0)));
    }

    @Test
    void a_fixed_time_outside_the_window_only_trims_its_edge() {
        // 14:50 : la marge court jusqu'à 15:20, il reste 15:20–22:00.
        assertThat(timesAround(1, LocalTime.of(14, 50))).containsExactly(LocalTime.of(18, 40));
        // 12:00 : trop loin, rien ne change.
        assertThat(timesAround(3, LocalTime.of(12, 0))).isEqualTo(times(3));
    }

    @Test
    void an_odd_fixed_minute_never_lets_rounding_fall_into_the_gap() {
        LocalTime odd = LocalTime.of(17, 32);
        for (int count = 1; count <= 20; count++) {
            List<LocalTime> slots = timesAround(count, odd);
            assertKeptAway(slots, odd);
            assertThat(slots).allSatisfy(slot -> assertThat(slot.getMinute() % 5).isZero());
        }
    }

    @Test
    void falls_back_to_the_whole_window_when_gaps_leave_no_room() {
        // Une heure fixe toutes les heures de 15:00 à 22:00 : avec 30 min de
        // marge, plus une minute de libre. Mieux vaut placer quand même.
        LocalTime[] everyHour = java.util.stream.IntStream.rangeClosed(15, 22)
                .mapToObj(hour -> LocalTime.of(hour, 0)).toArray(LocalTime[]::new);

        assertThat(timesAround(2, everyHour)).isEqualTo(times(2));
    }

    @Test
    void many_publications_stay_inside_the_free_pieces() {
        LocalTime pinned = LocalTime.of(18, 30);
        List<LocalTime> slots = timesAround(40, pinned);

        assertThat(slots).hasSize(40).isSorted();
        assertKeptAway(slots, pinned);
        assertThat(slots).allSatisfy(slot -> assertThat(slot).isBetween(LocalTime.of(15, 0), LocalTime.of(22, 0)));
    }

    @Test
    void rounds_down_to_the_previous_five_minutes() {
        assertThat(SlotPlanner.floorToGranularity(DAY.atTime(18, 34, 59))).isEqualTo(DAY.atTime(18, 30));
        assertThat(SlotPlanner.floorToGranularity(DAY.atTime(18, 35))).isEqualTo(DAY.atTime(18, 35));
    }
}
