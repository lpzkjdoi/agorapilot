package fr.maximechazard.agorapilot.back.event;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDate;

import static fr.maximechazard.agorapilot.back.account.Permission.EVENTS_READ;
import static fr.maximechazard.agorapilot.back.account.Permission.EVENTS_WRITE;
import static fr.maximechazard.agorapilot.back.support.TestUsers.allowedTo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** {@code /api/events} de bout en bout : contrat HTTP, service, migration Flyway et base. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:agorapilot_local_events;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.datasource.driverClassName=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "agorapilot.media.root=${java.io.tmpdir}/agorapilot-media-test",
        "agorapilot.scheduling.occurrences-delay=PT1H",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
class LocalEventFlowTest {

    private static final LocalDate NEXT_WEEK = LocalDate.now().plusDays(7);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private LocalEventRepository repository;

    @BeforeEach
    void setUp() {
        repository.deleteAll();
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.with(allowedTo(EVENTS_READ, EVENTS_WRITE)));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String json) throws Exception {
        return send(request.contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private static String event(String title, String startsAt) {
        return "{\"title\":\"%s\",\"startsAt\":\"%s\"}".formatted(title, startsAt);
    }

    private int create(String title, String startsAt) throws Exception {
        String body = send(post("/api/events"), event(title, startsAt)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    @Test
    void creeUnEvenementEtLeRelit() throws Exception {
        String body = send(post("/api/events"), """
                {"title":"Concert de Noël","description":"Chorale","location":"Salle polyvalente",
                 "startsAt":"%1$sT20:00:00","endsAt":"%1$sT22:00:00"}""".formatted(NEXT_WEEK))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        int id = JsonPath.read(body, "$.id");

        send(get("/api/events/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Concert de Noël"))
                .andExpect(jsonPath("$.description").value("Chorale"))
                .andExpect(jsonPath("$.location").value("Salle polyvalente"))
                .andExpect(jsonPath("$.startsAt").value(NEXT_WEEK + "T20:00:00"))
                .andExpect(jsonPath("$.endsAt").value(NEXT_WEEK + "T22:00:00"))
                .andExpect(jsonPath("$.allDay").value(false))
                .andExpect(jsonPath("$.canceled").value(false))
                .andExpect(jsonPath("$.past").value(false))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.archived").doesNotExist());
    }

    @Test
    void accepteTitreEtDebutSeulsMemePasses() throws Exception {
        send(post("/api/events"), event("Vœux", "2026-01-10T18:00:00"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.endsAt").value(nullValue()))
                .andExpect(jsonPath("$.location").value(nullValue()))
                .andExpect(jsonPath("$.past").value(true));
    }

    @Test
    void accepteUneJourneeEntiereDontLesHeuresSontDansLeDesordre() throws Exception {
        send(post("/api/events"), """
                {"title":"Fête","startsAt":"2027-06-19T14:00:00","endsAt":"2027-06-19T10:00:00","allDay":true}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.startsAt").value("2027-06-19T00:00:00"))
                .andExpect(jsonPath("$.endsAt").value("2027-06-19T00:00:00"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"startsAt\":\"2027-06-19T14:00:00\"}",
            "{\"title\":\"  \",\"startsAt\":\"2027-06-19T14:00:00\"}",
            "{\"title\":\"Fête\"}",
            "{\"title\":\"Fête\",\"startsAt\":\"2027-06-19T14:00:00\",\"endsAt\":\"2027-06-19T13:59:00\"}",
            "{\"title\":\"Fête\",\"startsAt\":\"2027-06-19T14:00:00\",\"endsAt\":\"2027-06-18T14:00:00\",\"allDay\":true}"
    })
    void refuseUneFicheInvalide(String json) throws Exception {
        send(post("/api/events"), json).andExpect(status().isBadRequest());
        assertThat(repository.count()).isZero();
    }

    @Test
    void refuseUnTitreOuUnLieuTropLong() throws Exception {
        String tooLong = "a".repeat(256);

        send(post("/api/events"), event(tooLong, "2027-06-19T14:00:00")).andExpect(status().isBadRequest());
        send(post("/api/events"), "{\"title\":\"Fête\",\"location\":\"" + tooLong + "\",\"startsAt\":\"2027-06-19T14:00:00\"}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void listeDansLOrdreChronologique() throws Exception {
        create("Deuxième", "2027-02-01T10:00:00");
        create("Premier", "2027-01-01T10:00:00");

        send(get("/api/events"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].title").value("Premier"))
                .andExpect(jsonPath("$[1].title").value("Deuxième"));
    }

    @Test
    void modifieLaFicheSansLeverLAnnulation() throws Exception {
        int id = create("Concert", "2027-01-16T20:00:00");
        send(post("/api/events/" + id + "/cancellation")).andExpect(status().isOk());

        send(put("/api/events/" + id), event("Concert reporté", "2027-01-23T20:00:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Concert reporté"))
                .andExpect(jsonPath("$.startsAt").value("2027-01-23T20:00:00"))
                .andExpect(jsonPath("$.canceled").value(true));
    }

    @Test
    void annulePuisRetablit() throws Exception {
        int id = create("Concert", "2027-01-16T20:00:00");
        String cancellation = "/api/events/" + id + "/cancellation";

        send(delete(cancellation)).andExpect(status().isConflict());
        send(post(cancellation)).andExpect(status().isOk()).andExpect(jsonPath("$.canceled").value(true));
        send(post(cancellation)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("déjà annulé")));
        send(delete(cancellation)).andExpect(status().isOk()).andExpect(jsonPath("$.canceled").value(false));
    }

    @Test
    void dupliqueAUneAutreDate() throws Exception {
        int id = create("Marché", "2027-01-16T08:00:00");

        send(post("/api/events/" + id + "/duplication"), "{\"startsAt\":\"2027-01-23T08:00:00\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Marché"))
                .andExpect(jsonPath("$.startsAt").value("2027-01-23T08:00:00"));
        send(post("/api/events/" + id + "/duplication"), "{}").andExpect(status().isBadRequest());

        assertThat(repository.count()).isEqualTo(2);
    }

    @Test
    void supprimeEnArchivant() throws Exception {
        int id = create("Concert", "2027-01-16T20:00:00");

        send(delete("/api/events/" + id)).andExpect(status().isNoContent());

        send(get("/api/events")).andExpect(jsonPath("$").isEmpty());
        send(get("/api/events/" + id)).andExpect(status().isNotFound());
        send(delete("/api/events/" + id)).andExpect(status().isNotFound());
        assertThat(repository.findById((long) id).orElseThrow().isArchived()).isTrue();
    }

    @Test
    void repond404SurUnEvenementInconnu() throws Exception {
        send(get("/api/events/999999")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Événement 999999 introuvable"));
        send(put("/api/events/999999"), event("Concert", "2027-01-16T20:00:00")).andExpect(status().isNotFound());
        send(post("/api/events/999999/cancellation")).andExpect(status().isNotFound());
    }
}
