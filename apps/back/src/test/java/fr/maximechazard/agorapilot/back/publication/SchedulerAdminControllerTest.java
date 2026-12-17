package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.support.ApiControllerTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ApiControllerTest(SchedulerAdminController.class)
class SchedulerAdminControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PublicationOccurrenceScheduler scheduler;

    @MockitoBean
    private SchedulingProperties schedulingProperties;

    @Test
    void exposes_the_last_run_the_last_error_and_the_settings() throws Exception {
        when(scheduler.getLastRunAt()).thenReturn(LocalDateTime.of(2026, 9, 25, 10, 1));
        when(scheduler.getLastErrorAt()).thenReturn(LocalDateTime.of(2026, 9, 25, 9, 12));
        when(scheduler.getLastError()).thenReturn("Occurrence 4: base injoignable");
        when(schedulingProperties.occurrencesDelay()).thenReturn(Duration.ofMinutes(1));
        when(schedulingProperties.maxLateness()).thenReturn(Duration.ofHours(1));
        when(schedulingProperties.windowStart()).thenReturn(LocalTime.of(15, 0));
        when(schedulingProperties.windowEnd()).thenReturn(LocalTime.of(22, 0));
        when(schedulingProperties.pinnedGap()).thenReturn(Duration.ofMinutes(30));

        mockMvc.perform(get("/admin/scheduler/status"))
               .andExpect(status().isOk())
               .andExpect(jsonPath("$.lastRunAt").value("2026-09-25T10:01:00"))
               .andExpect(jsonPath("$.lastErrorAt").value("2026-09-25T09:12:00"))
               .andExpect(jsonPath("$.lastError").value("Occurrence 4: base injoignable"))
               .andExpect(jsonPath("$.occurrencesDelay").value("PT1M"))
               .andExpect(jsonPath("$.maxLateness").value("PT1H"))
               .andExpect(jsonPath("$.windowStart").value("15:00"))
               .andExpect(jsonPath("$.windowEnd").value("22:00"))
               .andExpect(jsonPath("$.pinnedGap").value("PT30M"));
    }

    /** Avant le premier balayage : rien n'a tourné, rien n'a échoué. */
    @Test
    void reports_nulls_before_the_first_run() throws Exception {
        when(schedulingProperties.occurrencesDelay()).thenReturn(Duration.ofMinutes(1));
        when(schedulingProperties.maxLateness()).thenReturn(Duration.ofHours(1));
        when(schedulingProperties.windowStart()).thenReturn(LocalTime.of(15, 0));
        when(schedulingProperties.windowEnd()).thenReturn(LocalTime.of(22, 0));
        when(schedulingProperties.pinnedGap()).thenReturn(Duration.ofMinutes(30));

        mockMvc.perform(get("/admin/scheduler/status"))
               .andExpect(status().isOk())
               .andExpect(jsonPath("$.lastRunAt").doesNotExist())
               .andExpect(jsonPath("$.lastError").doesNotExist());
    }
}
