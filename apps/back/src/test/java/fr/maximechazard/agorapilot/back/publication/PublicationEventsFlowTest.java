package fr.maximechazard.agorapilot.back.publication;

import com.jayway.jsonpath.JsonPath;
import fr.maximechazard.agorapilot.back.event.LocalEvent;
import fr.maximechazard.agorapilot.back.event.LocalEventRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationOccurrenceRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;

import static fr.maximechazard.agorapilot.back.account.Permission.EVENTS_READ;
import static fr.maximechazard.agorapilot.back.account.Permission.EVENTS_WRITE;
import static fr.maximechazard.agorapilot.back.account.Permission.PUBLICATIONS_DELETE;
import static fr.maximechazard.agorapilot.back.account.Permission.PUBLICATIONS_READ;
import static fr.maximechazard.agorapilot.back.account.Permission.PUBLICATIONS_WRITE;
import static fr.maximechazard.agorapilot.back.support.TestUsers.allowedTo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Les événements qu'annonce une publication, de bout en bout, jusqu'au décompte de ses diffusions. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:agorapilot_publication_events;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.datasource.driverClassName=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "agorapilot.media.root=${java.io.tmpdir}/agorapilot-media-test",
        "agorapilot.scheduling.occurrences-delay=PT1H",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
class PublicationEventsFlowTest {

    private static final LocalDateTime SATURDAY = LocalDateTime.now().plusDays(7).truncatedTo(ChronoUnit.HOURS);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private LocalEventRepository eventRepository;
    @Autowired
    private PublicationRepository publicationRepository;
    @Autowired
    private PublicationOccurrenceRepository occurrenceRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private Long concert;
    private Long market;

    @BeforeEach
    void setUp() {
        occurrenceRepository.deleteAll();
        publicationRepository.deleteAll();
        eventRepository.deleteAll();
        concert = saveEvent("Concert", SATURDAY.plusDays(1));
        market = saveEvent("Marché", SATURDAY);
    }

    private Long saveEvent(String title, LocalDateTime startsAt) {
        return eventRepository.save(new LocalEvent(title, null, null, startsAt, null, false)).getId();
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.with(allowedTo(PUBLICATIONS_READ, PUBLICATIONS_WRITE, PUBLICATIONS_DELETE,
                EVENTS_READ, EVENTS_WRITE)));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String json) throws Exception {
        return send(request.contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private static String draft(String events) {
        return "{\"content\":\"Ce week-end\",\"status\":\"DRAFT\"%s}".formatted(events);
    }

    private int createAnnouncing(Object... eventIds) throws Exception {
        String ids = Arrays.toString(eventIds);
        String body = send(post("/api/publications"), draft(",\"eventIds\":" + ids))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private void schedule(int publicationId, PublicationOccurrenceStatus status) {
        PublicationOccurrence occurrence = new PublicationOccurrence();
        occurrence.setPublication(publicationRepository.findById((long) publicationId).orElseThrow());
        occurrence.setScheduledAt(SATURDAY.minusDays(1));
        occurrence.setStatus(status);
        occurrenceRepository.save(occurrence);
    }

    private long links() {
        return jdbc.queryForObject("SELECT count(*) FROM publication_events", Long.class);
    }

    @Test
    void annoncePlusieursEvenementsDansLOrdreChronologique() throws Exception {
        createAnnouncing(concert, market, market);

        send(get("/api/publications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].events[*].title", contains("Marché", "Concert")))
                .andExpect(jsonPath("$[0].events[0].startsAt").isNotEmpty())
                .andExpect(jsonPath("$[0].events[0].canceled").value(false));
    }

    @Test
    void creeSansEvenement() throws Exception {
        send(post("/api/publications"), draft(""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.events", empty()));
    }

    @Test
    void remplaceLesEvenementsEtLesGardeSiLaRequeteNEnParlePas() throws Exception {
        int id = createAnnouncing(concert);

        send(put("/api/publications/" + id), draft(",\"eventIds\":[" + market + "," + concert + "]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events[*].title", contains("Marché", "Concert")));
        send(put("/api/publications/" + id), draft(""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events[*].title", contains("Marché", "Concert")));
        send(put("/api/publications/" + id), draft(",\"eventIds\":[]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events", empty()));

        assertThat(links()).isZero();
    }

    /** Les événements ne sont pas diffusés : les changer ne remet pas en cause la vérification. */
    @Test
    void changerLesEvenementsNeRepassePasEnBrouillon() throws Exception {
        Long id = publicationRepository.save(new Publication("Ce week-end", PublicationStatus.VERIFIED)).getId();

        send(put("/api/publications/" + id),
                "{\"content\":\"Ce week-end\",\"status\":\"VERIFIED\",\"eventIds\":[" + market + "]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VERIFIED"))
                .andExpect(jsonPath("$.events[*].title", contains("Marché")));
    }

    @Test
    void refuseUnEvenementInconnuSansRienEnregistrer() throws Exception {
        int id = createAnnouncing(concert);

        send(put("/api/publications/" + id),
                "{\"content\":\"Autre texte\",\"status\":\"DRAFT\",\"eventIds\":[" + market + ",999999]}")
                .andExpect(status().isNotFound());
        send(post("/api/publications"), draft(",\"eventIds\":[999999]")).andExpect(status().isNotFound());
        send(post("/api/publications"), draft(",\"eventIds\":[null]")).andExpect(status().isBadRequest());

        send(get("/api/publications"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].content").value("Ce week-end"))
                .andExpect(jsonPath("$[0].events[*].title", contains("Concert")));
    }

    @Test
    void neMontrePlusUnEvenementSupprime() throws Exception {
        createAnnouncing(concert, market);

        send(delete("/api/events/" + concert)).andExpect(status().isNoContent());

        send(get("/api/publications")).andExpect(jsonPath("$[0].events[*].title", contains("Marché")));
    }

    @Test
    void supprimeUnePublicationSansToucherAuxEvenements() throws Exception {
        int id = createAnnouncing(concert);

        send(delete("/api/publications/" + id)).andExpect(status().isNoContent());

        assertThat(links()).isZero();
        assertThat(eventRepository.count()).isEqualTo(2);
    }

    /** Une version antérieure de l'application ignore la table de liaison : la base doit suivre seule. */
    @Test
    void laBaseRetireLesLiensDUnePublicationSupprimeeDirectement() throws Exception {
        int id = createAnnouncing(concert);

        jdbc.update("DELETE FROM publications WHERE id = ?", id);

        assertThat(links()).isZero();
    }

    @Test
    void compteLesDiffusionsEncoreProgrammees() throws Exception {
        int both = createAnnouncing(concert, market);
        int onlyConcert = createAnnouncing(concert);
        schedule(both, PublicationOccurrenceStatus.SCHEDULED);
        schedule(both, PublicationOccurrenceStatus.PUBLISHED);
        schedule(onlyConcert, PublicationOccurrenceStatus.SCHEDULED);

        send(get("/api/events"))
                .andExpect(jsonPath("$[0].title").value("Marché"))
                .andExpect(jsonPath("$[0].scheduledOccurrences").value(1))
                .andExpect(jsonPath("$[1].scheduledOccurrences").value(2));
        // Annuler l'événement n'annule aucune diffusion : le décompte reste, pour avertir.
        send(post("/api/events/" + concert + "/cancellation"))
                .andExpect(jsonPath("$.canceled").value(true))
                .andExpect(jsonPath("$.scheduledOccurrences").value(2));
    }

    @Test
    void neCompteRienPourUnEvenementSansPublication() throws Exception {
        send(get("/api/events/" + market)).andExpect(jsonPath("$.scheduledOccurrences").value(0));
    }
}
