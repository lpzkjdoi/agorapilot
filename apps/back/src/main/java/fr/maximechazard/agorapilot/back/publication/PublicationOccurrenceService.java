package fr.maximechazard.agorapilot.back.publication;

import fr.maximechazard.agorapilot.back.publication.dtos.PublicationOccurrenceDTO;
import fr.maximechazard.agorapilot.back.publication.events.OccurrenceFailedEvent;
import fr.maximechazard.agorapilot.back.publication.dtos.mappers.PublicationOccurrenceMapper;
import fr.maximechazard.agorapilot.back.publication.exceptions.InvalidScheduleException;
import fr.maximechazard.agorapilot.back.publication.exceptions.OccurrenceNotFoundException;
import fr.maximechazard.agorapilot.back.publication.exceptions.OccurrenceNotModifiableException;
import fr.maximechazard.agorapilot.back.publication.exceptions.PublicationNotFoundException;
import fr.maximechazard.agorapilot.back.publication.exceptions.PublicationNotVerifiedException;
import fr.maximechazard.agorapilot.back.publication.exceptions.UnsupportedDeliveryChannelException;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationDeliveryRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationOccurrenceRepository;
import fr.maximechazard.agorapilot.back.publication.repositories.PublicationRepository;
import fr.maximechazard.agorapilot.back.publication.requests.CreatePublicationOccurrenceRequest;
import fr.maximechazard.agorapilot.back.publication.requests.CreatePublicationOccurrencesRequest;
import fr.maximechazard.agorapilot.back.publication.requests.RescheduleOccurrenceRequest;
import fr.maximechazard.agorapilot.back.publication.recurrence.OccurrenceSeries;
import fr.maximechazard.agorapilot.back.publication.recurrence.OccurrenceSeriesRepository;
import fr.maximechazard.agorapilot.back.publication.recurrence.OccurrenceSeriesStatus;
import fr.maximechazard.agorapilot.back.publisher.PublisherRegistry;
import fr.maximechazard.agorapilot.back.account.events.SecurityEventService;
import fr.maximechazard.agorapilot.back.account.events.SecurityEventType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

@Service
@RequiredArgsConstructor
@Slf4j
public class PublicationOccurrenceService {
    private static final int WEEK_LENGTH = 7;
    private static final int MAX_RANGE_DAYS = 93;

    /**
     * En deçà, une occurrence n'est plus ni déplacée ni modifiable : l'ordonnanceur
     * peut la prendre en charge à tout instant, la toucher serait une course.
     */
    static final Duration FROZEN_HORIZON = Duration.ofMinutes(5);

    /** Les dates du journal, lisibles telles quelles : {@code 26/10/2026 18:30}. */
    private static final DateTimeFormatter JOURNAL_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final PublicationRepository publicationRepository;
    private final PublicationOccurrenceRepository publicationOccurrenceRepository;
    private final PublicationDeliveryRepository publicationDeliveryRepository;
    private final PublisherRegistry publisherRegistry;
    private final PublicationOccurrenceMapper publicationOccurrenceMapper;
    private final SchedulingProperties schedulingProperties;
    private final SecurityEventService events;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;
    private final OccurrenceHold occurrenceHold;
    private final OccurrenceSeriesRepository occurrenceSeriesRepository;

    /**
     * Programme une diffusion : une occurrence porteuse d'une livraison
     * {@code PENDING} par canal. L'ordonnanceur la servira le moment venu.
     * <p>
     * Avec une {@code date} seule, l'heure est choisie ici : l'occurrence rejoint
     * les diffusions automatiques du jour, et toutes sont réparties à nouveau
     * dans la fenêtre de publication. Avec {@code scheduledAt}, l'heure est
     * épinglée et n'influence pas la répartition des autres.
     * <p>
     * Les canaux sans publisher sont refusés ici plutôt qu'au moment de la
     * diffusion : mieux vaut un 501 immédiat qu'une occurrence qui échouera
     * silencieusement dans trois jours.
     *
     * @throws PublicationNotFoundException        la publication n'existe pas
     * @throws PublicationNotVerifiedException     la publication n'est pas vérifiée
     * @throws UnsupportedDeliveryChannelException un des canaux n'a pas de publisher
     * @throws InvalidScheduleException            jour passé, ou fenêtre du jour close
     */
    @Transactional
    public PublicationOccurrenceDTO create(CreatePublicationOccurrenceRequest request) {
        Publication publication = findSchedulable(request.getPublicationId());
        checkPublishers(request.getChannels());

        return publicationOccurrenceMapper.toDTO(
                schedule(publication, request.getChannels(), request.getDate(), request.getScheduledAt(), null, null));
    }

    /**
     * Programme une publication à plusieurs dates d'un coup, avec les mêmes règles
     * que {@link #create} pour chacune.
     * <p>
     * Tout ou rien : une seule date refusée (jour passé, fenêtre close) annule la
     * transaction entière, et le motif nomme le jour fautif. Mieux vaut corriger
     * la saisie que retrouver une programmation à trous.
     *
     * @return les diffusions créées, dans l'ordre des dates demandées
     * @throws PublicationNotFoundException        la publication n'existe pas
     * @throws PublicationNotVerifiedException     la publication n'est pas vérifiée
     * @throws UnsupportedDeliveryChannelException un des canaux n'a pas de publisher
     * @throws InvalidScheduleException            une des dates ne peut pas l'accueillir
     */
    @Transactional
    public List<PublicationOccurrenceDTO> createAll(CreatePublicationOccurrencesRequest request) {
        Publication publication = findSchedulable(request.getPublicationId());
        checkPublishers(request.getChannels());

        List<PublicationOccurrence> created = request.getSlots().stream()
                .map(slot -> schedule(publication, request.getChannels(), slot.getDate(), slot.getScheduledAt(), null, null))
                .toList();

        // Converties à la fin : une date ajoutée plus tard le même jour a pu
        // déplacer une diffusion automatique déjà créée.
        return created.stream().map(publicationOccurrenceMapper::toDTO).toList();
    }

    /**
     * @throws PublicationNotFoundException    la publication n'existe pas
     * @throws PublicationNotVerifiedException la publication n'est pas vérifiée
     */
    private Publication findSchedulable(Long publicationId) {
        Publication publication = publicationRepository.findByIdAndArchivedFalse(publicationId)
                .orElseThrow(() -> new PublicationNotFoundException("Publication with id " + publicationId + " does not exist."));

        if (publication.getStatus() != PublicationStatus.VERIFIED) {
            throw new PublicationNotVerifiedException(publication.getId());
        }

        return publication;
    }

    /** @throws UnsupportedDeliveryChannelException un des canaux n'a pas de publisher */
    private void checkPublishers(Set<DeliveryChannel> channels) {
        for (DeliveryChannel channel : channels) {
            if (publisherRegistry.forChannel(channel).isEmpty()) {
                throw new UnsupportedDeliveryChannelException("No publisher available for channel " + channel + ".");
            }
        }
    }

    /**
     * Crée la diffusion d'une série pour sa date {@code date}, à l'heure fixe de
     * la série ou en heure automatique, avec les mêmes règles qu'une
     * programmation à la main.
     * <p>
     * Ne lève rien pour une date qui ne peut plus l'accueillir (fenêtre du jour
     * close, heure fixe passée ou imminente) : elle est simplement écartée, le
     * job ne doit pas échouer pour autant.
     *
     * @return vrai si la diffusion a été créée
     */
    @Transactional
    public boolean scheduleFromSeries(OccurrenceSeries series, LocalDate date) {
        LocalTime time = series.getPublishTime();

        if (time == null ? remainingWindow(date).isEmpty() : !date.atTime(time).isAfter(frozenUntil())) {
            log.info("Série {} : le {} ne peut plus accueillir de diffusion, date écartée.", series.getId(), date);
            return false;
        }

        schedule(series.getPublication(), series.channelSet(),
                time == null ? date : null, time == null ? null : date.atTime(time), series, date);
        return true;
    }

    /**
     * Crée une occurrence épinglée à {@code scheduledAt}, ou automatique le jour
     * {@code date} — exactement l'un des deux. {@code series} et
     * {@code seriesDate} la rattachent à sa série, s'il y a lieu.
     *
     * @throws InvalidScheduleException jour passé, ou fenêtre du jour close
     */
    private PublicationOccurrence schedule(Publication publication, Set<DeliveryChannel> channels,
                                           LocalDate date, LocalDateTime scheduledAt,
                                           OccurrenceSeries series, LocalDate seriesDate) {
        PublicationOccurrence occurrence = new PublicationOccurrence();
        occurrence.setSeries(series);
        occurrence.setSeriesDate(seriesDate);

        for (DeliveryChannel channel : channels) {
            PublicationDelivery delivery = new PublicationDelivery();
            delivery.setChannel(channel);
            occurrence.addDelivery(delivery);
        }

        occurrence.setPublication(publication);

        if (date == null) {
            occurrence.setScheduledAt(scheduledAt);
            occurrence.setPinned(true);
            return publicationOccurrenceRepository.save(occurrence);
        }

        placeLastInWindow(occurrence, date);
        PublicationOccurrence saved = publicationOccurrenceRepository.save(occurrence);
        redistribute(date);

        return saved;
    }

    /**
     * Déplace une diffusion vers un autre jour, fixe son heure, ou la rend à la
     * répartition automatique (cf. {@link RescheduleOccurrenceRequest}). Le jour
     * quitté et le jour d'arrivée sont tous deux répartis à nouveau.
     *
     * @throws OccurrenceNotFoundException      l'occurrence n'existe pas
     * @throws OccurrenceNotModifiableException déjà servie, en cours, ou imminente
     * @throws InvalidScheduleException         jour ou heure qui ne peut plus l'accueillir
     */
    @Transactional
    public PublicationOccurrenceDTO reschedule(Long occurrenceId, RescheduleOccurrenceRequest request) {
        PublicationOccurrence occurrence = findModifiable(occurrenceId);
        LocalDate previousDay = occurrence.getScheduledAt().toLocalDate();
        LocalDateTime previous = occurrence.getScheduledAt();

        PublicationOccurrence saved = place(occurrence, request);
        events.recordAction(SecurityEventType.OCCURRENCE_RESCHEDULED,
                describe(saved) + " : " + previous.format(JOURNAL_TIME) + " → " + target(saved));

        redistribute(previousDay);
        if (!previousDay.equals(request.getDate())) {
            redistribute(request.getDate());
        }

        return publicationOccurrenceMapper.toDTO(saved);
    }

    /**
     * Reprend une diffusion en échec : ses canaux en échec repartent en attente,
     * au jour et à l'heure demandés comme pour {@link #reschedule}. Un canal déjà
     * publié ne l'est jamais une seconde fois.
     * <p>
     * La reprise reste un geste explicite, jamais une boucle automatique : un
     * échec peut cacher une publication que Facebook a acceptée avant de rompre
     * la connexion. C'est à l'utilisateur de le vérifier avant de reprendre.
     * <p>
     * Le motif de l'échec est effacé de la livraison, qui repart vierge ; il reste
     * dans les logs. Le jour de l'échec n'est pas réparti à nouveau : la diffusion
     * n'y occupait déjà plus de créneau.
     *
     * @throws OccurrenceNotFoundException         l'occurrence n'existe pas
     * @throws OccurrenceNotModifiableException    elle n'est pas en échec
     * @throws UnsupportedDeliveryChannelException un canal à reprendre n'a plus de publisher
     * @throws InvalidScheduleException            jour ou heure qui ne peut plus l'accueillir
     */
    @Transactional
    public PublicationOccurrenceDTO retry(Long occurrenceId, RescheduleOccurrenceRequest request) {
        PublicationOccurrence occurrence = publicationOccurrenceRepository.findById(occurrenceId)
                .orElseThrow(() -> new OccurrenceNotFoundException("Occurrence with id " + occurrenceId + " does not exist."));

        if (occurrence.getStatus() != PublicationOccurrenceStatus.FAILED) {
            throw new OccurrenceNotModifiableException("La diffusion " + occurrenceId
                    + " n'est pas en échec : seule une diffusion en échec peut être reprise.");
        }

        if (Boolean.TRUE.equals(occurrence.getPublication().getArchived())) {
            throw new OccurrenceNotModifiableException("La publication de la diffusion " + occurrenceId
                    + " a été supprimée : elle ne peut plus être reprise.");
        }

        if (occurrence.getPublication().getStatus() != PublicationStatus.VERIFIED) {
            throw new PublicationNotVerifiedException(occurrence.getPublication().getId());
        }

        for (PublicationDelivery delivery : occurrence.getDeliveries()) {
            if (delivery.getStatus() != DeliveryStatus.FAILED) {
                continue;
            }

            if (publisherRegistry.forChannel(delivery.getChannel()).isEmpty()) {
                throw new UnsupportedDeliveryChannelException("No publisher available for channel " + delivery.getChannel() + ".");
            }

            log.info("Reprise de la livraison {} ({}) de l'occurrence {}, en échec : {}",
                    delivery.getId(), delivery.getChannel(), occurrenceId, delivery.getErrorMessage());
            delivery.setStatus(DeliveryStatus.PENDING);
            delivery.setErrorMessage(null);
        }

        occurrence.setStatus(PublicationOccurrenceStatus.SCHEDULED);
        PublicationOccurrence saved = place(occurrence, request);
        redistribute(request.getDate());
        events.recordAction(SecurityEventType.OCCURRENCE_RETRIED, describe(saved) + " : reprise pour " + target(saved));

        return publicationOccurrenceMapper.toDTO(saved);
    }

    /**
     * Annule une diffusion programmée ; les autres diffusions du jour se
     * répartissent à nouveau dans la fenêtre.
     *
     * @throws OccurrenceNotFoundException      l'occurrence n'existe pas
     * @throws OccurrenceNotModifiableException déjà servie, en cours, ou imminente
     */
    @Transactional
    public void cancel(Long occurrenceId) {
        PublicationOccurrence occurrence = findModifiable(occurrenceId);
        LocalDate day = occurrence.getScheduledAt().toLocalDate();
        events.recordAction(SecurityEventType.OCCURRENCE_CANCELLED, describe(occurrence) + " : prévue le "
                + occurrence.getScheduledAt().format(JOURNAL_TIME) + (occurrence.getCreatedBy() == null ? "" : ", programmée par " + occurrence.getCreatedBy()));

        publicationOccurrenceRepository.delete(occurrence);
        redistribute(day);
    }

    /**
     * Déprogramme toutes les diffusions à venir des publications d'une
     * campagne — c'est ce qu'impliquent son annulation et sa clôture. Les diffusions passées,
     * publiées ou en échec, restent : elles sont l'historique de la campagne.
     * Les jours touchés sont répartis à nouveau, et chaque annulation est
     * tracée au journal.
     * <p>
     * Tout ou rien, comme la suppression d'une publication : si une seule
     * diffusion est en cours ou imminente, rien n'est touché.
     *
     * @return le nombre de diffusions déprogrammées
     * @throws OccurrenceNotModifiableException une diffusion est en cours ou imminente
     */
    @Transactional
    public int cancelScheduledOfCampaign(Long campaignId) {
        List<PublicationOccurrence> scheduled = publicationOccurrenceRepository
                .findAllByPublicationCampaignIdAndPublicationArchivedFalseOrderByScheduledAtAsc(campaignId)
                .stream()
                .filter(occurrence -> occurrence.getStatus() == PublicationOccurrenceStatus.SCHEDULED)
                .toList();

        for (PublicationOccurrence occurrence : scheduled) {
            if (!isModifiable(occurrence)) {
                throw new OccurrenceNotModifiableException("La campagne " + campaignId
                        + " a une diffusion en cours ou imminente (moins de " + FROZEN_HORIZON.toMinutes()
                        + " minutes) : réessayer une fois la diffusion passée.");
            }
        }

        Set<LocalDate> days = new TreeSet<>();

        for (PublicationOccurrence occurrence : scheduled) {
            days.add(occurrence.getScheduledAt().toLocalDate());
            events.recordAction(SecurityEventType.OCCURRENCE_CANCELLED, describe(occurrence) + " : prévue le "
                    + occurrence.getScheduledAt().format(JOURNAL_TIME) + ", déprogrammée avec sa campagne");
            // Retirée aussi de la collection de sa publication : sans quoi la
            // cascade la referait persister au flush.
            occurrence.getPublication().getOccurrences().remove(occurrence);
            publicationOccurrenceRepository.delete(occurrence);
        }

        // La répartition relit les occurrences du jour : les suppressions doivent être passées.
        publicationOccurrenceRepository.flush();
        days.forEach(this::redistribute);

        // Une campagne arrêtée ne diffuse plus : ses séries cessent aussi de produire.
        for (OccurrenceSeries series : occurrenceSeriesRepository
                .findAllByPublicationCampaignIdAndStatus(campaignId, OccurrenceSeriesStatus.ACTIVE)) {
            stopSeries(series, "Campagne clôturée ou annulée.");
        }

        return scheduled.size();
    }

    /**
     * Arrête une série : ses diffusions encore programmées sont annulées (les
     * jours touchés répartis à nouveau), celles déjà parties restent. Tout ou
     * rien, comme pour une campagne : si une diffusion est en cours ou imminente,
     * rien n'est touché.
     *
     * @return le nombre de diffusions annulées
     * @throws OccurrenceNotModifiableException une diffusion de la série est en cours ou imminente
     */
    @Transactional
    public int stopSeries(OccurrenceSeries series, String reason) {
        List<PublicationOccurrence> scheduled = publicationOccurrenceRepository
                .findAllBySeriesAndStatus(series, PublicationOccurrenceStatus.SCHEDULED);

        for (PublicationOccurrence occurrence : scheduled) {
            if (!isModifiable(occurrence)) {
                throw new OccurrenceNotModifiableException("La série " + series.getId()
                        + " a une diffusion en cours ou imminente (moins de " + FROZEN_HORIZON.toMinutes()
                        + " minutes) : réessayer une fois la diffusion passée.");
            }
        }

        Set<LocalDate> days = new TreeSet<>();
        for (PublicationOccurrence occurrence : scheduled) {
            days.add(occurrence.getScheduledAt().toLocalDate());
            occurrence.getPublication().getOccurrences().remove(occurrence);
            publicationOccurrenceRepository.delete(occurrence);
        }

        publicationOccurrenceRepository.flush();
        days.forEach(this::redistribute);

        series.stop(reason);
        occurrenceSeriesRepository.save(series);
        events.recordAction(SecurityEventType.SERIES_STOPPED, "Série " + series.getId() + " de "
                + PublicationService.excerpt(series.getPublication()) + " : " + reason
                + (scheduled.isEmpty() ? "" : " (" + scheduled.size() + " diffusion(s) à venir annulée(s))"));

        return scheduled.size();
    }

    /**
     * Prépare la suppression d'une publication : annule ses diffusions
     * programmées — leurs jours sont répartis à nouveau — et retire ses échecs
     * qui n'ont rien publié nulle part.
     * <p>
     * Tout ou rien : si une seule diffusion est en cours ou imminente, rien
     * n'est touché, la suppression est refusée.
     *
     * @return vrai s'il reste des diffusions à garder comme historique (au moins
     * un canal publié) : la publication doit alors être archivée, pas effacée
     * @throws OccurrenceNotModifiableException une diffusion est en cours ou imminente
     */
    @Transactional
    public boolean releaseOccurrencesOf(Publication publication) {
        List<PublicationOccurrence> occurrences = publication.getOccurrences();

        for (PublicationOccurrence occurrence : occurrences) {
            if (occurrence.getStatus() == PublicationOccurrenceStatus.SCHEDULED && !isModifiable(occurrence)) {
                throw new OccurrenceNotModifiableException("La publication " + publication.getId()
                        + " a une diffusion en cours ou imminente (moins de " + FROZEN_HORIZON.toMinutes()
                        + " minutes) : réessayer une fois la diffusion passée.");
            }
        }

        Set<LocalDate> days = new TreeSet<>();
        occurrences.removeIf(occurrence -> {
            if (occurrence.getStatus() == PublicationOccurrenceStatus.SCHEDULED) {
                days.add(occurrence.getScheduledAt().toLocalDate());
                return true;
            }

            return occurrence.getStatus() == PublicationOccurrenceStatus.FAILED && !hasPublishedDelivery(occurrence);
        });

        // `orphanRemoval` traduit les retraits en DELETE au flush : il doit avoir
        // lieu avant que la répartition ne relise les occurrences du jour.
        publicationOccurrenceRepository.flush();
        days.forEach(this::redistribute);

        // Les séries suivent leur publication. Gardée comme historique, elle garde
        // ses séries, arrêtées ; effacée, elle les emporte — aucune diffusion
        // restante n'y renvoie plus.
        boolean keptAsHistory = !occurrences.isEmpty();
        for (OccurrenceSeries series : occurrenceSeriesRepository.findAllByPublication(publication)) {
            if (keptAsHistory) {
                if (series.getStatus() == OccurrenceSeriesStatus.ACTIVE) {
                    series.stop("Publication supprimée.");
                    occurrenceSeriesRepository.save(series);
                }
            } else {
                occurrenceSeriesRepository.delete(series);
            }
        }
        occurrenceSeriesRepository.flush();

        return keptAsHistory;
    }

    /**
     * Toutes les diffusions d'une campagne, passées comme à venir, dans l'ordre
     * chronologique. Sans borne de dates : une campagne dure ce qu'elle dure, et
     * ses diffusions se comptent en dizaines, pas en milliers.
     */
    @Transactional(readOnly = true)
    public List<PublicationOccurrenceDTO> findByCampaign(Long campaignId) {
        return publicationOccurrenceRepository
                .findAllByPublicationCampaignIdAndPublicationArchivedFalseOrderByScheduledAtAsc(campaignId)
                .stream()
                .map(publicationOccurrenceMapper::toDTO)
                .toList();
    }

    /**
     * Toutes les diffusions en échec, en attente d'une reprise, de la plus
     * récente à la plus ancienne : celles que compte le tableau de bord.
     */
    @Transactional(readOnly = true)
    public List<PublicationOccurrenceDTO> findFailed() {
        return publicationOccurrenceRepository
                .findAllByStatusOrderByScheduledAtDesc(PublicationOccurrenceStatus.FAILED)
                .stream()
                .map(publicationOccurrenceMapper::toDTO)
                .toList();
    }

    /** Les occurrences de {@code [from, to)}, dans l'ordre chronologique. */
    @Transactional(readOnly = true)
    public List<PublicationOccurrenceDTO> findBetween(LocalDate from, LocalDate to) {
        return findBetween(from, to, null);
    }

    /**
     * Les occurrences de {@code [from, to)}, dans l'ordre chronologique, limitées
     * aux publications d'une campagne quand {@code campaignId} est renseigné —
     * le calendrier d'une campagne.
     */
    @Transactional(readOnly = true)
    public List<PublicationOccurrenceDTO> findBetween(LocalDate from, LocalDate to, Long campaignId) {
        if (!from.isBefore(to) || from.plusDays(MAX_RANGE_DAYS).isBefore(to)) {
            throw new InvalidScheduleException("Intervalle invalide : 'to' doit suivre 'from', sur "
                    + MAX_RANGE_DAYS + " jours au plus.");
        }

        List<PublicationOccurrence> occurrences = campaignId == null
                ? publicationOccurrenceRepository
                        .findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(from.atStartOfDay(), to.atStartOfDay())
                : publicationOccurrenceRepository
                        .findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThanAndPublicationCampaignId(
                                from.atStartOfDay(), to.atStartOfDay(), campaignId);

        return occurrences.stream()
                .sorted(Comparator.comparing(PublicationOccurrence::getScheduledAt))
                .map(publicationOccurrenceMapper::toDTO)
                .toList();
    }

    /**
     * Répartit uniformément les diffusions automatiques Facebook du jour dans ce
     * qui reste de sa fenêtre de publication.
     * <p>
     * Ne bougent que les occurrences encore {@code SCHEDULED}, non épinglées, et
     * au-delà de l'horizon figé : une occurrence imminente peut être prise en
     * charge par l'ordonnanceur à tout instant, la déplacer serait une course.
     * L'ordre relatif est conservé — une nouvelle venue, placée en fin de
     * fenêtre, prend le dernier créneau. Les créneaux se tiennent à
     * {@code pinned-gap} des diffusions qui ne bougent pas (cf.
     * {@link SlotPlanner#plan(LocalDateTime, LocalDateTime, int, java.util.Collection, java.time.Duration)}).
     */
    private void redistribute(LocalDate day) {
        Optional<Window> window = remainingWindow(day);

        if (window.isEmpty()) {
            return;
        }

        LocalDateTime frozenUntil = frozenUntil();
        List<PublicationOccurrence> facebookOfTheDay = publicationOccurrenceRepository
                .findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(day.atStartOfDay(), day.plusDays(1).atStartOfDay())
                .stream()
                .filter(PublicationOccurrenceService::goesToFacebook)
                .toList();

        List<PublicationOccurrence> movable = facebookOfTheDay.stream()
                .filter(occurrence -> occurrence.getStatus() == PublicationOccurrenceStatus.SCHEDULED)
                .filter(occurrence -> !occurrence.isPinned())
                .filter(occurrence -> occurrence.getScheduledAt().isAfter(frozenUntil))
                .sorted(Comparator.comparing(PublicationOccurrence::getScheduledAt)
                        .thenComparing(PublicationOccurrence::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();

        if (movable.isEmpty()) {
            return;
        }

        // Ce qui ne bouge pas, et dont les créneaux automatiques se tiennent à
        // distance : heures fixes, diffusions publiées ou imminentes. Une
        // diffusion en échec ne partira pas à son heure et ne compte pas.
        List<LocalDateTime> fixed = facebookOfTheDay.stream()
                .filter(occurrence -> !movable.contains(occurrence))
                .filter(occurrence -> occurrence.getStatus() != PublicationOccurrenceStatus.FAILED)
                .map(PublicationOccurrence::getScheduledAt)
                .toList();

        List<LocalDateTime> slots = SlotPlanner.plan(window.get().start(), window.get().end(), movable.size(),
                fixed, schedulingProperties.pinnedGap());

        for (int i = 0; i < movable.size(); i++) {
            PublicationOccurrence occurrence = movable.get(i);
            if (!occurrence.getScheduledAt().equals(slots.get(i))) {
                occurrence.setScheduledAt(slots.get(i));
                publicationOccurrenceRepository.save(occurrence);
            }
        }
    }

    /**
     * Place l'occurrence au jour demandé : en fin de fenêtre pour une heure
     * automatique — la répartition qui suit lui attribue son créneau —, à l'heure
     * dite et épinglée sinon.
     *
     * @throws InvalidScheduleException jour ou heure qui ne peut plus l'accueillir
     */
    private PublicationOccurrence place(PublicationOccurrence occurrence, RescheduleOccurrenceRequest request) {
        if (request.getTime() == null) {
            placeLastInWindow(occurrence, request.getDate());
        } else {
            LocalDateTime scheduledAt = request.getDate().atTime(request.getTime());
            if (!scheduledAt.isAfter(frozenUntil())) {
                throw new InvalidScheduleException("L'heure demandée (" + scheduledAt
                        + ") est passée ou trop proche : choisir une heure au-delà de "
                        + FROZEN_HORIZON.toMinutes() + " minutes.");
            }
            occurrence.setScheduledAt(scheduledAt);
            occurrence.setPinned(true);
        }

        return publicationOccurrenceRepository.save(occurrence);
    }

    /**
     * Rend l'occurrence automatique et la place provisoirement en fin de fenêtre :
     * la répartition qui suit lui attribue le dernier créneau du jour.
     *
     * @throws InvalidScheduleException jour passé, ou fenêtre du jour déjà close
     */
    private void placeLastInWindow(PublicationOccurrence occurrence, LocalDate day) {
        Window window = remainingWindow(day).orElseThrow(() -> new InvalidScheduleException(
                "Plus aucune publication possible le " + day + " : la fenêtre "
                        + schedulingProperties.windowStart() + "–" + schedulingProperties.windowEnd()
                        + " est passée. Choisir un autre jour."));

        occurrence.setScheduledAt(window.end());
        occurrence.setPinned(false);
    }

    /**
     * La part de la fenêtre de publication du jour encore utilisable : toute la
     * fenêtre pour un jour à venir, ce qu'il en reste au-delà de l'horizon figé
     * pour aujourd'hui, rien pour un jour passé ou une fenêtre close.
     */
    private Optional<Window> remainingWindow(LocalDate day) {
        LocalDateTime start = day.atTime(schedulingProperties.windowStart());
        LocalDateTime end = day.atTime(schedulingProperties.windowEnd());
        LocalDateTime earliest = SlotPlanner.ceilToGranularity(frozenUntil());

        if (earliest.isAfter(start)) {
            start = earliest;
        }

        return start.isBefore(end) ? Optional.of(new Window(start, end)) : Optional.empty();
    }

    private PublicationOccurrence findModifiable(Long occurrenceId) {
        PublicationOccurrence occurrence = publicationOccurrenceRepository.findById(occurrenceId)
                .orElseThrow(() -> new OccurrenceNotFoundException("Occurrence with id " + occurrenceId + " does not exist."));

        if (!isModifiable(occurrence)) {
            throw new OccurrenceNotModifiableException("La diffusion " + occurrenceId
                    + " est déjà traitée ou imminente (moins de " + FROZEN_HORIZON.toMinutes()
                    + " minutes) : elle ne peut plus être modifiée.");
        }

        return occurrence;
    }

    /**
     * Programmée, aucun canal encore servi, et au-delà de l'horizon figé — ou
     * retenue par une suspension : passée son heure, elle ne partira pas tant
     * que le canal reste suspendu, la toucher n'est pas une course.
     */
    private boolean isModifiable(PublicationOccurrence occurrence) {
        boolean untouched = occurrence.getStatus() == PublicationOccurrenceStatus.SCHEDULED
                && occurrence.getDeliveries().stream().allMatch(delivery -> delivery.getStatus() == DeliveryStatus.PENDING);

        return untouched && (occurrence.getScheduledAt().isAfter(frozenUntil()) || occurrenceHold.isHeld(occurrence));
    }

    private static boolean hasPublishedDelivery(PublicationOccurrence occurrence) {
        return occurrence.getDeliveries().stream().anyMatch(delivery -> delivery.getStatus() == DeliveryStatus.PUBLISHED);
    }

    /** « Diffusion 12 de « Marché de Noël… » », pour le journal. */
    static String describe(PublicationOccurrence occurrence) {
        return "Diffusion " + occurrence.getId() + " de " + PublicationService.excerpt(occurrence.getPublication());
    }

    /** L'heure placée, et si elle est fixée ou automatique : la répartition peut encore la déplacer. */
    private static String target(PublicationOccurrence occurrence) {
        return occurrence.getScheduledAt().format(JOURNAL_TIME) + (occurrence.isPinned() ? " (heure fixe)" : " (heure automatique)");
    }

    private LocalDateTime frozenUntil() {
        return LocalDateTime.now(clock).plus(FROZEN_HORIZON);
    }

    private record Window(LocalDateTime start, LocalDateTime end) {
    }

    /** Les créneaux ne concernent que Facebook. */
    private static boolean goesToFacebook(PublicationOccurrence occurrence) {
        return occurrence.getDeliveries().stream().anyMatch(delivery -> delivery.getChannel() == DeliveryChannel.FACEBOOK);
    }

    /**
     * Aligne le statut de l'occurrence sur celui de ses livraisons.
     * <p>
     * Tant qu'un canal est {@code PENDING} ou {@code IN_PROGRESS}, l'occurrence
     * reste {@code SCHEDULED} et l'ordonnanceur la reprendra — pour servir le
     * premier, ou solder le second s'il reste bloqué après une interruption. Une fois tous les canaux tranchés elle sort
     * de la file : {@code PUBLISHED} si tout est parti, {@code FAILED} dès qu'un
     * canal a échoué — auquel cas la reprise est un geste explicite, pas une
     * boucle automatique.
     */
    @Transactional
    public void refreshStatus(PublicationOccurrence occurrence) {
        List<PublicationDelivery> deliveries = publicationDeliveryRepository.findAllByOccurrence(occurrence);

        if (deliveries.isEmpty() || deliveries.stream().anyMatch(PublicationOccurrenceService::isUnresolved)) {
            return;
        }

        PublicationOccurrenceStatus status = deliveries.stream().anyMatch(delivery -> delivery.getStatus() == DeliveryStatus.FAILED)
                ? PublicationOccurrenceStatus.FAILED
                : PublicationOccurrenceStatus.PUBLISHED;

        if (occurrence.getStatus() != status) {
            occurrence.setStatus(status);
            publicationOccurrenceRepository.save(occurrence);

            // Sur le seul passage en échec : une occurrence déjà FAILED ne
            // renotifie pas. Les écouteurs ne reçoivent l'événement qu'après
            // validation de la transaction, donc pour un échec réellement tracé.
            if (status == PublicationOccurrenceStatus.FAILED) {
                eventPublisher.publishEvent(OccurrenceFailedEvent.of(occurrence, deliveries));
            }
        }
    }

    /**
     * Les occurrences des sept jours à venir, aujourd'hui compris, rangées par
     * jour. La borne haute est exclusive : minuit du huitième jour.
     */
    public Map<String, List<PublicationOccurrenceDTO>> getWeeklyOccurrences() {
        LocalDate today = LocalDate.now(clock);
        LocalDateTime start = today.atStartOfDay();
        LocalDateTime end = today.plusDays(WEEK_LENGTH).atStartOfDay();
        List<PublicationOccurrence> occurrences = publicationOccurrenceRepository
                .findAllByScheduledAtGreaterThanEqualAndScheduledAtLessThan(start, end);
        List<PublicationOccurrenceDTO> occurrencesDto = occurrences.stream().map(publicationOccurrenceMapper::toDTO).toList();
        return createMap(today, occurrencesDto);
    }

    private static boolean isUnresolved(PublicationDelivery delivery) {
        return delivery.getStatus() == DeliveryStatus.PENDING || delivery.getStatus() == DeliveryStatus.IN_PROGRESS;
    }

    private Map<String, List<PublicationOccurrenceDTO>> createMap(LocalDate today, List<PublicationOccurrenceDTO> occurrences) {
        Map<String, List<PublicationOccurrenceDTO>> map = new TreeMap<>();

        for (int i = 0; i < WEEK_LENGTH; i++) {
            LocalDate day = today.plusDays(i);
            List<PublicationOccurrenceDTO> list = occurrences.stream().filter(occurrence -> occurrence.scheduledAt().toLocalDate().equals(day)).toList();
            map.put(day.atStartOfDay().toString(), list);
        }

        return map;
    }
}
