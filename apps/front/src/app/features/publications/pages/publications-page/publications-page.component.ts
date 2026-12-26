import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ChannelSuspensionsService } from "../../../../core/channel-suspensions/channel-suspensions.service";
import { AuthService } from "../../../../core/auth/auth.service";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { saveFile } from "../../../../core/files/save-file";
import { NotificationService } from "../../../../core/notifications/notification.service";
import {
  MediaPickerModalComponent,
} from "../../../medias/components/media-picker-modal/media-picker-modal.component";
import { Media } from "../../../medias/media.model";
import { MediasService } from "../../../medias/medias.service";
import {
  ScheduleOccurrenceModalComponent,
} from "../../../occurrences/components/schedule-occurrence-modal/schedule-occurrence-modal.component";
import { RepeatFormValue, ScheduleFormValue } from "../../../occurrences/occurrence.model";
import {
  apiErrorMessage,
  scheduledMessage,
  toCreateOccurrencesRequest,
} from "../../../occurrences/occurrence.utils";
import { OccurrencesService } from "../../../occurrences/occurrences.service";
import { Campaign } from "../../../campaigns/campaign.model";
import { CampaignsService } from "../../../campaigns/campaigns.service";
import { LocalEvent } from "../../../events/event.model";
import { EventsService } from "../../../events/events.service";
import {
  AssignCampaignModalComponent,
} from "../../components/assign-campaign-modal/assign-campaign-modal.component";
import {
  CreatePublicationModalComponent,
} from "../../components/create-publication-modal/create-publication-modal.component";
import {
  PublicationCardComponent,
} from "../../components/publication-card/publication-card.component";
import {
  PublicationFiltersComponent,
  PublicationStats,
} from "../../components/publication-filters/publication-filters.component";
import {
  CreatePublicationFormValue,
  Publication,
  PublicationCampaignFilter,
  PublicationStatusFilter,
} from "../../publication.model";
import { PublicationsService } from "../../publications.service";

@Component({
  selector: 'app-publications-page',
  imports: [
    PublicationCardComponent,
    PublicationFiltersComponent,
    CreatePublicationModalComponent,
    AssignCampaignModalComponent,
    MediaPickerModalComponent,
    ScheduleOccurrenceModalComponent,
    LoaderComponent,
  ],
  templateUrl: './publications-page.component.html',
  styleUrl: './publications-page.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicationsPageComponent {
  private readonly publicationsService = inject(PublicationsService);
  private readonly campaignsService = inject(CampaignsService);
  private readonly eventsService = inject(EventsService);
  private readonly mediasService = inject(MediasService);
  private readonly occurrencesService = inject(OccurrencesService);
  private readonly notifications = inject(NotificationService);
  private readonly channelSuspensions = inject(ChannelSuspensionsService);
  private readonly auth = inject(AuthService);

  // Droits du compte : seules les actions permises sont proposées. Le back les
  // refuserait de toute façon.
  protected readonly canCreate = computed(() => this.auth.can('publications:write'));
  protected readonly canVerify = computed(() => this.auth.can('publications:verify'));
  protected readonly canDelete = computed(() => this.auth.can('publications:delete'));
  protected readonly canPublish = computed(() => this.auth.can('publications:publish'));
  protected readonly canSchedule = computed(() => this.auth.can('occurrences:schedule'));
  protected readonly canManageMedias = computed(() => this.canCreate() && this.auth.can('medias:read'));
  protected readonly canAssignCampaign = computed(() => this.canCreate() && this.auth.can('campaigns:read'));

  protected readonly publications = signal<Publication[]>([]);
  protected readonly campaigns = signal<Campaign[]>([]);
  /** Événements proposés dans le formulaire ; `null` sans le droit de les voir, ou s'ils n'ont pas chargé. */
  protected readonly events = signal<LocalEvent[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly createModalOpen = signal(false);
  protected readonly creating = signal(false);

  /** Publication qu'on modifie, `null` quand la modale est fermée. */
  protected readonly editingFor = signal<Publication | null>(null);
  protected readonly saving = signal(false);

  /** Ids des publications dont la suppression est en cours. */
  protected readonly deleting = signal<ReadonlySet<number>>(new Set());

  /** Ids des publications dont la diffusion Facebook est en cours. */
  protected readonly publishing = signal<ReadonlySet<number>>(new Set());

  /** Médiathèque, chargée à la demande la première fois qu'on ouvre le sélecteur. */
  protected readonly medias = signal<Media[]>([]);
  protected readonly mediasLoading = signal(false);
  private mediasLoaded = false;

  /** Publication dont on modifie les visuels, `null` quand le sélecteur est fermé. */
  protected readonly pickingFor = signal<Publication | null>(null);
  protected readonly savingMedias = signal(false);

  /** Publication dont on choisit la campagne, `null` quand la modale est fermée. */
  protected readonly assigningFor = signal<Publication | null>(null);
  protected readonly assigning = signal(false);

  /** Publication qu'on programme, `null` quand la modale est fermée. */
  protected readonly schedulingFor = signal<Publication | null>(null);
  protected readonly scheduling = signal(false);

  /** Fin de la campagne de la publication à programmer : fin proposée d'une répétition. */
  protected readonly schedulingCampaignEnd = computed(() => {
    const campaignId = this.schedulingFor()?.campaign?.id;
    const campaign = this.campaigns().find((candidate) => candidate.id === campaignId);

    return campaign?.endDate?.slice(0, 10) ?? null;
  });

  protected readonly search = signal('');
  protected readonly statusFilter = signal<PublicationStatusFilter>('ALL');
  protected readonly campaignFilter = signal<PublicationCampaignFilter>('ALL');

  protected readonly stats = computed<PublicationStats>(() => {
    const publications = this.publications();

    return {
      total: publications.length,
      verified: publications.filter((publication) => publication.status === 'VERIFIED').length,
      drafts: publications.filter((publication) => publication.status === 'DRAFT').length,
      inCampaigns: publications.filter((publication) => !!publication.campaign).length,
    };
  });

  protected readonly filteredPublications = computed(() => {
    const search = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const campaign = this.campaignFilter();

    return this.publications().filter((publication) => {
      if (search && !publication.content.toLowerCase().includes(search)) {
        return false;
      }

      if (status !== 'ALL' && publication.status !== status) {
        return false;
      }

      if (campaign === 'NONE') {
        return !publication.campaign;
      }

      if (campaign !== 'ALL') {
        return publication.campaign?.id === campaign;
      }

      return true;
    });
  });

  constructor() {
    this.loadPublications();

    if (this.auth.can('events:read')) {
      this.eventsService.getEvents().subscribe({
        next: (events) => this.events.set(events),
        error: (err) => console.error('Chargement des événements impossible', err),
      });
    }

    // Les campagnes alimentent le filtre « Toutes les campagnes ». Sans le droit
    // de les voir, le filtre ne propose que « Sans campagne ».
    if (!this.auth.can('campaigns:read')) {
      return;
    }

    this.campaignsService.getCampaigns().subscribe({
      next: (campaigns) => this.campaigns.set(campaigns),
      error: (err) => console.error('Chargement des campagnes impossible', err),
    });
  }

  protected onCreate(value: CreatePublicationFormValue): void {
    this.creating.set(true);

    this.publicationsService
        .createPublication({
          content: value.content,
          status: value.status ? 'VERIFIED' : 'DRAFT',
          eventIds: value.eventIds,
        })
        .subscribe({
          next: (publication) => {
            this.publications.update((publications) => [publication, ...publications]);
            this.creating.set(false);
            this.createModalOpen.set(false);
            this.notifications.success('Publication créée.');
          },
          error: (err) => {
            console.error('Création de la publication impossible', err);
            this.creating.set(false);
            this.notifications.error('La publication n’a pas pu être créée.');
          },
        });
  }

  // ------------------------- Modification, suppression -------------------------

  protected onEdit(publication: Publication): void {
    this.editingFor.set(publication);
  }

  protected onEditSubmitted(value: CreatePublicationFormValue): void {
    const publication = this.editingFor();

    if (!publication) {
      return;
    }

    this.saving.set(true);

    this.publicationsService
        .updatePublication(publication.id, {
          content: value.content,
          status: value.status ? 'VERIFIED' : 'DRAFT',
          eventIds: value.eventIds,
        })
        .subscribe({
          next: (updated) => {
            this.replacePublication(updated);
            this.saving.set(false);
            this.editingFor.set(null);
            this.notifications.success(publication.status === 'VERIFIED' && updated.status === 'DRAFT'
              ? 'Publication enregistrée, repassée en brouillon : elle devra être vérifiée à nouveau.'
              : 'Publication enregistrée.');
          },
          error: (err: HttpErrorResponse) => {
            console.error('Modification de la publication impossible', err);
            this.saving.set(false);
            this.notifications.error(apiErrorMessage(err, 'La publication n’a pas pu être enregistrée.'));
          },
        });
  }

  protected onDelete(publication: Publication): void {
    if (this.deleting().has(publication.id)) {
      return;
    }

    this.setDeleting(publication.id, true);

    this.publicationsService.deletePublication(publication.id).subscribe({
      next: () => {
        this.publications.update((publications) => publications.filter((item) => item.id !== publication.id));
        this.setDeleting(publication.id, false);
        this.notifications.success('Publication supprimée.');
      },
      error: (err: HttpErrorResponse) => {
        console.error('Suppression de la publication impossible', err);
        this.setDeleting(publication.id, false);
        // 409 : une diffusion est en cours ou imminente, le back dit quand réessayer.
        this.notifications.error(apiErrorMessage(err, 'La publication n’a pas pu être supprimée.'));
      },
    });
  }

  // ------------------------------- Visuels -------------------------------

  protected onManageMedias(publication: Publication): void {
    this.pickingFor.set(publication);

    // Chargée une seule fois : la médiathèque ne change pas pendant qu'on
    // parcourt la page Publications.
    if (this.mediasLoaded || this.mediasLoading()) {
      return;
    }

    this.mediasLoading.set(true);

    this.mediasService.getMedias(false).subscribe({
      next: (medias) => {
        this.medias.set(medias);
        this.mediasLoaded = true;
        this.mediasLoading.set(false);
      },
      error: (err) => {
        console.error('Chargement de la médiathèque impossible', err);
        this.mediasLoading.set(false);
        this.notifications.error('La médiathèque n’a pas pu être chargée.');
      },
    });
  }

  protected onMediasSubmitted(mediaIds: number[]): void {
    const publication = this.pickingFor();

    if (!publication) {
      return;
    }

    this.savingMedias.set(true);

    this.publicationsService.setMedias(publication.id, mediaIds).subscribe({
      next: (updated) => {
        this.publications.update((publications) =>
          publications.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.savingMedias.set(false);
        this.pickingFor.set(null);
        this.notifications.success(
          mediaIds.length === 0 ? 'Visuels détachés.' : 'Visuels enregistrés.',
        );
      },
      error: (err) => {
        console.error('Rattachement des visuels impossible', err);
        this.savingMedias.set(false);
        this.notifications.error('Les visuels n’ont pas pu être enregistrés.');
      },
    });
  }

  /**
   * Sélection de départ du sélecteur.
   *
   * Un `computed` et non une méthode appelée depuis le gabarit : une méthode
   * renverrait un tableau neuf à chaque détection de changement, et le
   * `linkedSignal` du sélecteur, qui suit cette entrée, effacerait la sélection
   * en cours d'édition à chaque cycle.
   */
  protected readonly pickingSelection = computed(
    () => (this.pickingFor()?.medias ?? []).map((media) => media.id),
  );

  protected onGenerateXlsx(publication: Publication): void {
    this.publicationsService.exportXlsx(publication.id).subscribe({
      next: ({ content, filename }) => saveFile(content, filename),
      error: (err: HttpErrorResponse) => {
        console.error('Export XLSX impossible', err);
        this.notifications.error(err.status === 409
          ? 'Seule une publication vérifiée peut être exportée.'
          : 'L’export XLSX a échoué. Réessayez dans un instant.');
      },
    });
  }

  protected onPublishOnFacebook(publication: Publication): void {
    if (this.publishing().has(publication.id)) {
      return;
    }

    this.setPublishing(publication.id, true);

    this.publicationsService.publishOnFacebook(publication.id).subscribe({
      next: () => {
        this.setPublishing(publication.id, false);
        this.notifications.success('Publication diffusée sur Facebook.');
      },
      error: (err: HttpErrorResponse) => {
        console.error('Diffusion Facebook impossible', err);
        this.setPublishing(publication.id, false);
        this.notifications.error(this.deliveryErrorMessage(err));
        // Ce refus a pu suspendre le canal (compte bloqué), ou se heurter à une
        // suspension : le bandeau doit l'afficher sans attendre son prochain passage.
        this.channelSuspensions.refresh().subscribe({ error: () => undefined });
      },
    });
  }

  protected onAssignCampaign(publication: Publication): void {
    this.assigningFor.set(publication);
  }

  protected onCampaignSubmitted(campaignId: number | null): void {
    const publication = this.assigningFor();

    if (!publication) {
      return;
    }

    this.assigning.set(true);

    this.publicationsService.assignToCampaign(publication.id, campaignId).subscribe({
      next: (updated) => {
        this.publications.update((publications) =>
          publications.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.assigning.set(false);
        this.assigningFor.set(null);
        this.notifications.success(
          updated.campaign ? `Publication rattachée à « ${ updated.campaign.name } ».`
                           : 'Publication détachée de sa campagne.',
        );
      },
      error: (err) => {
        console.error('Rattachement à la campagne impossible', err);
        this.assigning.set(false);
        this.notifications.error('La campagne n’a pas pu être enregistrée.');
      },
    });
  }

  // ----------------------------- Programmation -----------------------------

  protected onSchedule(publication: Publication): void {
    this.schedulingFor.set(publication);
  }

  protected onScheduleSubmitted(value: ScheduleFormValue): void {
    const publication = this.schedulingFor();

    if (!publication) {
      return;
    }

    this.scheduling.set(true);

    this.occurrencesService.createAll(toCreateOccurrencesRequest(publication.id, value)).subscribe({
      next: (occurrences) => {
        this.scheduling.set(false);
        this.schedulingFor.set(null);
        this.notifications.success(scheduledMessage(occurrences));
      },
      error: (err: HttpErrorResponse) => {
        console.error('Programmation impossible', err);
        this.scheduling.set(false);
        // La modale reste ouverte : le motif (fenêtre du jour close, heure
        // passée…) invite à corriger la saisie plutôt qu'à tout recommencer.
        this.notifications.error(apiErrorMessage(err, value.slots.length > 1
          ? 'Aucune diffusion n’a été programmée.'
          : 'La diffusion n’a pas pu être programmée.'));
      },
    });
  }

  protected onRepeatSubmitted(value: RepeatFormValue): void {
    const publication = this.schedulingFor();

    if (!publication) {
      return;
    }

    this.scheduling.set(true);

    this.occurrencesService.createSeries({
      publicationId: publication.id,
      channels: value.channels,
      rule: value.rule,
      startDate: value.startDate,
      time: value.time || null,
    }).subscribe({
      next: (series) => {
        this.scheduling.set(false);
        this.schedulingFor.set(null);
        const created = series.upcoming > 1
          ? `${ series.upcoming } diffusions déjà programmées`
          : series.upcoming === 1 ? 'une diffusion déjà programmée' : 'les diffusions suivront';
        this.notifications.success(`${ value.summary } ${ created[0].toUpperCase() }${ created.slice(1) } ; les suivantes sont créées au fil des semaines.`, 'Répétition programmée');
      },
      error: (err: HttpErrorResponse) => {
        console.error('Répétition impossible', err);
        this.scheduling.set(false);
        this.notifications.error(apiErrorMessage(err, 'La répétition n’a pas pu être programmée.'));
      },
    });
  }

  private loadPublications(): void {
    this.loading.set(true);

    this.publicationsService.getPublications().subscribe({
      next: (publications) => {
        this.publications.set(publications);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Chargement des publications impossible', err);
        this.error.set('Les publications n’ont pas pu être chargées.');
        this.loading.set(false);
      },
    });
  }

  private replacePublication(updated: Publication): void {
    this.publications.update((publications) =>
      publications.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  private setDeleting(publicationId: number, active: boolean): void {
    this.deleting.update((ids) => {
      const next = new Set(ids);

      if (active) {
        next.add(publicationId);
      } else {
        next.delete(publicationId);
      }

      return next;
    });
  }

  private setPublishing(publicationId: number, active: boolean): void {
    this.publishing.update((ids) => {
      const next = new Set(ids);

      if (active) {
        next.add(publicationId);
      } else {
        next.delete(publicationId);
      }

      return next;
    });
  }

  /**
   * Le back renvoie 502 avec le message du canal distant quand Facebook refuse
   * la publication : c'est l'information utile, on la préfère au message
   * générique quand elle est présente.
   */
  private deliveryErrorMessage(err: HttpErrorResponse): string {
    const reason = typeof err.error?.message === 'string' ? err.error.message : null;

    if (err.status === 501) {
      return 'Ce canal de diffusion n’est pas encore disponible.';
    }

    return reason
      ? `La publication n’a pas pu être diffusée sur Facebook : ${ reason }`
      : 'La publication n’a pas pu être diffusée sur Facebook.';
  }
}
