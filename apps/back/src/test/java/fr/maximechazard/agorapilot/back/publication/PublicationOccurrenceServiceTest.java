package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.account.events.SecurityEventService;
import fr.maximechazard.agorapilot.back.media.MediaMapper;
import fr.maximechazard.agorapilot.back.publication.dtos.PublicationOccurrenceDTO;
import fr.maximechazard.agorapilot.back.publication.dtos.mappers.PublicationDeliveryMapper;
import fr.maximechazard.agorapilot.back.publication.dtos.mappers.PublicationOccurrenceMapper;
import fr.maximechazard.agorapilot.back.publication.exceptions.InvalidScheduleException;
import fr.maximechazard.agorapilot.back.publication.exceptions.OccurrenceNotModifiableException;
import fr.maximechazard.agorapilot.back.publication.exceptions.PublicationNotFoundException;
import fr.maximechazard.agorapilot.back.publication.exceptions.UnsupportedDeliveryChannelException;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationDeliveryRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationOccurrenceRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationRepository;
import fr.maximechazard.agorapilot.back.publication.requests.CreatePublicationOccurrenceRequest;
import fr.maximechazard.agorapilot.back.publication.requests.RescheduleOccurrenceRequest;
import fr.maximechazard.agorapilot.back.publication.recurrence.OccurrenceSeriesRepository;
import fr.maximechazard.agorapilot.back.publisher.Publisher;
import fr.maximechazard.agorapilot.back.publisher.suspension.ChannelSuspension;
import fr.maximechazard.agorapilot.back.publisher.suspension.ChannelSuspensionService;
import fr.maximechazard.agorapilot.back.publisher.PublisherRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import fr.maximechazard.agorapilot.back.publication.events.OccurrenceFailedEvent;

import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Couvre la planification d'une diffusion et la résolution du statut d'une
 * occurrence — les deux gestes sur lesquels repose l'ordonnanceur.
 */
@ExtendWith(MockitoExtension.class)
class PublicationOccurrenceServiceTest {

    private static final long PUBLICATION_ID = 7L;
    private static final LocalDateTime SCHEDULED_AT = LocalDateTime.of(2026, 10, 1, 10, 0);

    /** Le 25/09/2026 à 22:30 : la fenêtre de publication du jour est close. */
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 9, 25, 22, 30);
    private static final Clock CLOCK = Clock.fixed(NOW.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

    @Mock
    private PublicationRepository publicationRepository;
    @Mock
    private PublicationOccurrenceRepository publicationOccurrenceRepository;
    @Mock
    private PublicationDeliveryRepository publicationDeliveryRepository;
    @Mock
    private PublisherRegistry publisherRegistry;
    @Mock
    private Publisher publisher;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private ChannelSuspensionService channelSuspensionService;
    @Mock
    private OccurrenceSeriesRepository occurrenceSeriesRepository;

    private PublicationOccurrenceService service;

    @BeforeEach
    void setUp() {
        OccurrenceHold occurrenceHold = new OccurrenceHold(channelSuspensionService, CLOCK);
        service = new PublicationOccurrenceService(
                publicationRepository,
                publicationOccurrenceRepository,
                publicationDeliveryRepository,
                publisherRegistry,
                new PublicationOccurrenceMapper(new PublicationMapper(new MediaMapper()), new PublicationDeliveryMapper(), occurrenceHold),
                new SchedulingProperties(Duration.ofMinutes(1), Duration.ofHours(1), LocalTime.of(15, 0), LocalTime.of(22, 0), Duration.ofMinutes(30)),
                mock(SecurityEventService.class),
                CLOCK,
                eventPublisher,
                occurrenceHold,
                occurrenceSeriesRepository
        );
    }

    private Publication publication() {
        Publication publication = new Publication("Marché de Noël samedi", PublicationStatus.VERIFIED);
        publication.setId(PUBLICATION_ID);
        return publication;
    }

    /** La requête n'a pas de setters : elle est peuplée comme le ferait Jackson. */
    private static CreatePublicationOccurrenceRequest request(LocalDateTime scheduledAt, Set<DeliveryChannel> channels) {
        CreatePublicationOccurrenceRequest request = new CreatePublicationOccurrenceRequest();
        set(request, "publicationId", PUBLICATION_ID);
        set(request, "scheduledAt", scheduledAt);
        set(request, "channels", channels);
        return request;
    }

    private static CreatePublicationOccurrenceRequest dayRequest(LocalDate date) {
        CreatePublicationOccurrenceRequest request = new CreatePublicationOccurrenceRequest();
        set(request, "publicationId", PUBLICATION_ID);
        set(request, "date", date);
        set(request, "channels", Set.of(DeliveryChannel.FACEBOOK));
        return request;
    }

    private static void set(Object target, String fieldName, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(fieldName);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private PublicationDelivery delivery(PublicationOccurrence occurrence, DeliveryStatus status) {
        PublicationDelivery delivery = new PublicationDelivery();
        delivery.setChannel(DeliveryChannel.FACEBOOK);
        delivery.setStatus(status);
        delivery.setOccurrence(occurrence);
        return delivery;
    }

    @Nested
    class Create {

        @Test
        void schedules_an_occurrence_with_one_pending_delivery_per_channel() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.of(publication()));
            when(publisherRegistry.forChannel(DeliveryChannel.FACEBOOK)).thenReturn(Optional.of(publisher));
            when(publicationOccurrenceRepository.save(any(PublicationOccurrence.class)))
                    .thenAnswer(invocation -> invocation.getArgument(0));

            PublicationOccurrenceDTO dto = service.create(request(SCHEDULED_AT, Set.of(DeliveryChannel.FACEBOOK)));

            ArgumentCaptor<PublicationOccurrence> captor = ArgumentCaptor.forClass(PublicationOccurrence.class);
            verify(publicationOccurrenceRepository).save(captor.capture());

            PublicationOccurrence saved = captor.getValue();
            assertThat(saved.getScheduledAt()).isEqualTo(SCHEDULED_AT);
            // Une heure précise est une heure fixée à la main : elle est épinglée.
            assertThat(saved.isPinned()).isTrue();
            assertThat(saved.getStatus()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            assertThat(saved.getPublication().getId()).isEqualTo(PUBLICATION_ID);
            assertThat(saved.getDeliveries()).singleElement().satisfies(delivery -> {
                assertThat(delivery.getChannel()).isEqualTo(DeliveryChannel.FACEBOOK);
                assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.PENDING);
                assertThat(delivery.getOccurrence()).isSameAs(saved);
            });

            assertThat(dto.scheduledAt()).isEqualTo(SCHEDULED_AT);
            assertThat(dto.status()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            assertThat(dto.deliveries()).singleElement()
                    .satisfies(delivery -> assertThat(delivery.status()).isEqualTo(DeliveryStatus.PENDING));
        }

        /** Rien n'est diffusé à la planification : c'est l'ordonnanceur qui sert. */
        @Test
        void publishes_nothing_at_scheduling_time() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.of(publication()));
            when(publisherRegistry.forChannel(DeliveryChannel.FACEBOOK)).thenReturn(Optional.of(publisher));
            when(publicationOccurrenceRepository.save(any(PublicationOccurrence.class)))
                    .thenAnswer(invocation -> invocation.getArgument(0));

            service.create(request(SCHEDULED_AT, Set.of(DeliveryChannel.FACEBOOK)));

            verifyNoInteractions(publisher);
        }

        /** Il est 22:30 : programmer « pour aujourd'hui » ne peut plus aboutir. */
        @Test
        void refuses_a_day_whose_window_is_over() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.of(publication()));
            when(publisherRegistry.forChannel(DeliveryChannel.FACEBOOK)).thenReturn(Optional.of(publisher));

            assertThatThrownBy(() -> service.create(dayRequest(NOW.toLocalDate())))
                    .isInstanceOf(InvalidScheduleException.class)
                    .hasMessageContaining("15:00–22:00");

            verify(publicationOccurrenceRepository, never()).save(any());
        }

        @Test
        void refuses_a_past_day() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.of(publication()));
            when(publisherRegistry.forChannel(DeliveryChannel.FACEBOOK)).thenReturn(Optional.of(publisher));

            assertThatThrownBy(() -> service.create(dayRequest(NOW.toLocalDate().minusDays(1))))
                    .isInstanceOf(InvalidScheduleException.class);
        }

        @Test
        void rejects_an_unknown_publication() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.create(request(SCHEDULED_AT, Set.of(DeliveryChannel.FACEBOOK))))
                    .isInstanceOf(PublicationNotFoundException.class);

            verify(publicationOccurrenceRepository, never()).save(any());
        }

        /**
         * Mieux vaut refuser tout de suite que laisser dormir une occurrence qui
         * échouera dans trois jours, faute de publisher pour son canal.
         */
        @Test
        void rejects_a_channel_without_publisher() {
            when(publicationRepository.findByIdAndArchivedFalse(PUBLICATION_ID)).thenReturn(Optional.of(publication()));
            when(publisherRegistry.forChannel(DeliveryChannel.INTRAMUROS)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.create(request(SCHEDULED_AT, Set.of(DeliveryChannel.INTRAMUROS))))
                    .isInstanceOf(UnsupportedDeliveryChannelException.class)
                    .hasMessageContaining("INTRAMUROS");

            verify(publicationOccurrenceRepository, never()).save(any());
        }
    }

    @Nested
    class RefreshStatus {

        private PublicationOccurrence occurrence() {
            PublicationOccurrence occurrence = new PublicationOccurrence();
            occurrence.setId(42L);
            occurrence.setScheduledAt(SCHEDULED_AT);
            return occurrence;
        }

        @Test
        void marks_the_occurrence_published_once_every_channel_is_served() {
            PublicationOccurrence occurrence = occurrence();
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED)));

            service.refreshStatus(occurrence);

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.PUBLISHED);
            verify(publicationOccurrenceRepository).save(occurrence);
        }

        /**
         * Sortir l'occurrence de la file est le point clé : restée SCHEDULED,
         * l'ordonnanceur la reprendrait à chaque balayage sans jamais rien servir.
         */
        @Test
        void marks_the_occurrence_failed_when_a_channel_failed() {
            PublicationOccurrence occurrence = occurrence();
            PublicationDelivery failed = delivery(occurrence, DeliveryStatus.FAILED);
            failed.setChannel(DeliveryChannel.INTRAMUROS);
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED), failed));

            service.refreshStatus(occurrence);

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.FAILED);
            verify(publicationOccurrenceRepository).save(occurrence);
        }

        /** Le passage en échec est signalé, avec de quoi en parler hors transaction. */
        @Test
        void announces_the_transition_to_failed() {
            PublicationOccurrence occurrence = occurrence();
            occurrence.setPublication(publication());
            PublicationDelivery failed = delivery(occurrence, DeliveryStatus.FAILED);
            failed.setErrorMessage("(#190) session has expired");
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED), failed));

            service.refreshStatus(occurrence);

            ArgumentCaptor<OccurrenceFailedEvent> event = ArgumentCaptor.forClass(OccurrenceFailedEvent.class);
            verify(eventPublisher).publishEvent(event.capture());
            assertThat(event.getValue().occurrenceId()).isEqualTo(42L);
            assertThat(event.getValue().publicationId()).isEqualTo(PUBLICATION_ID);
            assertThat(event.getValue().publicationContent()).isEqualTo("Marché de Noël samedi");
            assertThat(event.getValue().scheduledAt()).isEqualTo(SCHEDULED_AT);
            assertThat(event.getValue().failures()).containsExactly(new OccurrenceFailedEvent.FailedDelivery(
                    failed.getChannel(), "(#190) session has expired"));
        }

        /** Déjà en échec, l'occurrence ne renotifie pas à chaque rafraîchissement. */
        @Test
        void does_not_announce_an_occurrence_already_failed() {
            PublicationOccurrence occurrence = occurrence();
            occurrence.setStatus(PublicationOccurrenceStatus.FAILED);
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.FAILED)));

            service.refreshStatus(occurrence);

            verifyNoInteractions(eventPublisher);
        }

        @Test
        void does_not_announce_a_successful_occurrence() {
            PublicationOccurrence occurrence = occurrence();
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED)));

            service.refreshStatus(occurrence);

            verifyNoInteractions(eventPublisher);
        }

        @Test
        void leaves_the_occurrence_scheduled_while_a_channel_is_still_pending() {
            PublicationOccurrence occurrence = occurrence();
            PublicationDelivery pending = delivery(occurrence, DeliveryStatus.PENDING);
            pending.setChannel(DeliveryChannel.INTRAMUROS);
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED), pending));

            service.refreshStatus(occurrence);

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            verify(publicationOccurrenceRepository, never()).save(occurrence);
        }

        /**
         * Une livraison IN_PROGRESS n'est pas tranchée : l'occurrence doit rester
         * dans la file pour que le balayage suivant la solde si elle est bloquée.
         */
        @Test
        void leaves_the_occurrence_scheduled_while_a_channel_is_in_progress() {
            PublicationOccurrence occurrence = occurrence();
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.IN_PROGRESS)));

            service.refreshStatus(occurrence);

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            verify(publicationOccurrenceRepository, never()).save(occurrence);
        }

        @Test
        void leaves_an_occurrence_without_delivery_untouched() {
            PublicationOccurrence occurrence = occurrence();
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence)).thenReturn(List.of());

            service.refreshStatus(occurrence);

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            verify(publicationOccurrenceRepository, never()).save(occurrence);
        }

        @Test
        void writes_nothing_when_the_status_already_matches() {
            PublicationOccurrence occurrence = occurrence();
            occurrence.setStatus(PublicationOccurrenceStatus.PUBLISHED);
            when(publicationDeliveryRepository.findAllByOccurrence(occurrence))
                    .thenReturn(List.of(delivery(occurrence, DeliveryStatus.PUBLISHED)));

            service.refreshStatus(occurrence);

            verify(publicationOccurrenceRepository, never()).save(occurrence);
        }
    }

    @Nested
    class Retry {

        private static final LocalDate RETRY_DAY = LocalDate.of(2026, 10, 1);

        /** Échouée sur Intramuros après être partie sur Facebook. */
        private PublicationOccurrence partlyFailed() {
            PublicationOccurrence occurrence = new PublicationOccurrence();
            occurrence.setId(42L);
            occurrence.setScheduledAt(SCHEDULED_AT);
            occurrence.setStatus(PublicationOccurrenceStatus.FAILED);
            occurrence.setPublication(publication());

            PublicationDelivery facebook = delivery(occurrence, DeliveryStatus.PUBLISHED);
            PublicationDelivery intramuros = delivery(occurrence, DeliveryStatus.FAILED);
            intramuros.setChannel(DeliveryChannel.INTRAMUROS);
            intramuros.setErrorMessage("Intramuros indisponible");
            occurrence.addDelivery(facebook);
            occurrence.addDelivery(intramuros);

            return occurrence;
        }

        private static RescheduleOccurrenceRequest at(LocalDate date, LocalTime time) {
            RescheduleOccurrenceRequest request = new RescheduleOccurrenceRequest();
            set(request, "date", date);
            set(request, "time", time);
            return request;
        }

        /** Le principe du projet : ne jamais publier deux fois. */
        @Test
        void never_republishes_a_channel_already_published() {
            PublicationOccurrence occurrence = partlyFailed();
            when(publicationOccurrenceRepository.findById(42L)).thenReturn(Optional.of(occurrence));
            when(publisherRegistry.forChannel(DeliveryChannel.INTRAMUROS)).thenReturn(Optional.of(publisher));
            when(publicationOccurrenceRepository.save(occurrence)).thenReturn(occurrence);

            service.retry(42L, at(RETRY_DAY, LocalTime.of(19, 0)));

            assertThat(occurrence.getStatus()).isEqualTo(PublicationOccurrenceStatus.SCHEDULED);
            assertThat(occurrence.getScheduledAt()).isEqualTo(RETRY_DAY.atTime(19, 0));
            assertThat(occurrence.getDeliveries())
                    .extracting(PublicationDelivery::getChannel, PublicationDelivery::getStatus, PublicationDelivery::getErrorMessage)
                    .containsExactly(
                            tuple(DeliveryChannel.FACEBOOK, DeliveryStatus.PUBLISHED, null),
                            tuple(DeliveryChannel.INTRAMUROS, DeliveryStatus.PENDING, null));
        }

        /** Reprise vouée à l'échec : mieux vaut un 501 tout de suite. */
        @Test
        void refuses_a_channel_that_has_no_publisher_any_more() {
            PublicationOccurrence occurrence = partlyFailed();
            when(publicationOccurrenceRepository.findById(42L)).thenReturn(Optional.of(occurrence));
            when(publisherRegistry.forChannel(DeliveryChannel.INTRAMUROS)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.retry(42L, at(RETRY_DAY, null)))
                    .isInstanceOf(UnsupportedDeliveryChannelException.class);
            verify(publicationOccurrenceRepository, never()).save(any());
        }

        @Test
        void refuses_an_occurrence_that_did_not_fail() {
            PublicationOccurrence occurrence = partlyFailed();
            occurrence.setStatus(PublicationOccurrenceStatus.SCHEDULED);
            when(publicationOccurrenceRepository.findById(42L)).thenReturn(Optional.of(occurrence));

            assertThatThrownBy(() -> service.retry(42L, at(RETRY_DAY, null)))
                    .isInstanceOf(OccurrenceNotModifiableException.class);
            verifyNoInteractions(publisherRegistry);
        }
    }

    @Nested
    class Weekly {

        private PublicationOccurrence occurrenceOn(LocalDateTime scheduledAt) {
            PublicationOccurrence occurrence = new PublicationOccurrence();
            occurrence.setId(42L);
            occurrence.setScheduledAt(scheduledAt);
            occurrence.setPublication(publication());
            return occurrence;
        }

        /**
         * Régression : la requête s'arrêtait à minuit du septième jour, qui
         * restait donc toujours vide alors que la carte l'annonçait.
         */
        @Test
        void queries_seven_full_days_from_today() {
            LocalDate today = NOW.toLocalDate();
            when(publicationOccurrenceRepository.findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(any(), any()))
                    .thenReturn(List.of());

            service.getWeeklyOccurrences();

            verify(publicationOccurrenceRepository).findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(
                    today.atStartOfDay(), today.plusDays(7).atStartOfDay());
        }

        @Test
        void files_an_occurrence_of_the_seventh_day_under_that_day() {
            LocalDate today = NOW.toLocalDate();
            LocalDateTime lastDayEvening = today.plusDays(6).atTime(18, 30);
            when(publicationOccurrenceRepository.findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(any(), any()))
                    .thenReturn(List.of(occurrenceOn(lastDayEvening)));

            Map<String, List<PublicationOccurrenceDTO>> week = service.getWeeklyOccurrences();

            assertThat(week).hasSize(7);
            assertThat(week.get(today.plusDays(6).atStartOfDay().toString()))
                    .singleElement()
                    .satisfies(dto -> assertThat(dto.scheduledAt()).isEqualTo(lastDayEvening));
            assertThat(week.get(today.atStartOfDay().toString())).isEmpty();
        }
    }

    @Nested
    class Failed {

        @Test
        void lists_every_failed_occurrence_most_recent_first() {
            PublicationOccurrence older = new PublicationOccurrence();
            older.setId(1L);
            older.setScheduledAt(NOW.minusDays(3));
            older.setStatus(PublicationOccurrenceStatus.FAILED);
            older.setPublication(publication());
            PublicationOccurrence recent = new PublicationOccurrence();
            recent.setId(2L);
            recent.setScheduledAt(NOW.minusHours(2));
            recent.setStatus(PublicationOccurrenceStatus.FAILED);
            recent.setPublication(publication());
            when(publicationOccurrenceRepository.findAllByStatusOrderByScheduledAtDesc(PublicationOccurrenceStatus.FAILED))
                    .thenReturn(List.of(recent, older));

            List<PublicationOccurrenceDTO> failed = service.findFailed();

            assertThat(failed).extracting(PublicationOccurrenceDTO::id).containsExactly(2L, 1L);
            assertThat(failed).allSatisfy(dto -> assertThat(dto.status()).isEqualTo(PublicationOccurrenceStatus.FAILED));
        }
    }
}
