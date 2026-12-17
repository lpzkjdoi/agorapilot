package fr.maximechazard.agorapilot.back.publication;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SchedulingPropertiesTest {

    private static SchedulingProperties withGap(Duration gap) {
        return new SchedulingProperties(Duration.ofMinutes(1), Duration.ofHours(1),
                LocalTime.of(15, 0), LocalTime.of(22, 0), gap);
    }

    @Test
    void keeps_the_configured_gap() {
        assertThat(withGap(Duration.ofMinutes(30)).pinnedGap()).isEqualTo(Duration.ofMinutes(30));
    }

    @Test
    void an_absent_gap_means_no_gap() {
        assertThat(withGap(null).pinnedGap()).isEqualTo(Duration.ZERO);
    }

    @Test
    void rejects_a_negative_gap() {
        assertThatThrownBy(() -> withGap(Duration.ofMinutes(-5)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("pinned-gap");
    }

    @Test
    void still_rejects_a_window_that_ends_before_it_starts() {
        assertThatThrownBy(() -> new SchedulingProperties(Duration.ofMinutes(1), Duration.ofHours(1),
                LocalTime.of(22, 0), LocalTime.of(15, 0), Duration.ZERO))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("window-start");
    }
}
