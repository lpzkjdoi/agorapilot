import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from "../../../../core/auth/auth.service";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { NotificationService } from "../../../../core/notifications/notification.service";
import { apiErrorMessage } from "../../../occurrences/occurrence.utils";
import { EventCardComponent } from "../../components/event-card/event-card.component";
import {
  EventDuplicateModalComponent,
} from "../../components/event-duplicate-modal/event-duplicate-modal.component";
import {
  EventFormModalComponent,
} from "../../components/event-form-modal/event-form-modal.component";
import { EventAction, LocalEvent, LocalEventRequest } from "../../event.model";
import { EventsService } from "../../events.service";

type Tab = 'upcoming' | 'past';

/** La modale ouverte, avec l'événement qu'elle concerne. */
type Modal =
  | { kind: 'create' }
  | { kind: 'edit', event: LocalEvent }
  | { kind: 'duplicate', event: LocalEvent };

const ACTION_MESSAGES: Record<EventAction, { success: string, failure: string }> = {
  cancel: { success: 'Événement annulé.', failure: 'L’événement n’a pas pu être annulé.' },
  restore: { success: 'Événement rétabli.', failure: 'L’événement n’a pas pu être rétabli.' },
  archive: { success: 'Événement supprimé.', failure: 'L’événement n’a pas pu être supprimé.' },
};

@Component({
  selector: 'app-events-page',
  imports: [EventCardComponent, EventDuplicateModalComponent, EventFormModalComponent, LoaderComponent],
  templateUrl: './events-page.component.html',
  styleUrl: './events-page.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventsPageComponent {
  private readonly auth = inject(AuthService);
  private readonly eventsService = inject(EventsService);
  private readonly notifications = inject(NotificationService);

  protected readonly canWrite = computed(() => this.auth.can('events:write'));

  private readonly events = signal<LocalEvent[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly tab = signal<Tab>('upcoming');
  protected readonly query = signal('');
  protected readonly modal = signal<Modal | null>(null);
  protected readonly saving = signal(false);
  /** Une annulation, un rétablissement ou une suppression en vol. */
  protected readonly acting = signal(false);

  /** Le prochain d'abord. */
  private readonly upcoming = computed(() => this.events()
    .filter((event) => !event.past)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt)));

  /** Le plus récent d'abord. */
  private readonly past = computed(() => this.events()
    .filter((event) => event.past)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt)));

  protected readonly tabs = computed(() => [
    { id: 'upcoming' as const, label: 'À venir', count: this.upcoming().length },
    { id: 'past' as const, label: 'Passés', count: this.past().length },
  ]);

  protected readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    const events = this.tab() === 'past' ? this.past() : this.upcoming();

    return query
      ? events.filter(({ title, location }) => `${ title } ${ location ?? '' }`.toLowerCase().includes(query))
      : events;
  });

  protected readonly placeholder = computed(() => {
    if (this.query().trim()) {
      return 'Aucun événement ne correspond à cette recherche';
    }
    return this.tab() === 'past' ? 'Aucun événement passé' : 'Aucun événement à venir';
  });

  constructor() {
    this.eventsService.getEvents().subscribe({
      next: (events) => {
        this.events.set(events);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Chargement des événements impossible', err);
        this.error.set('Les événements n’ont pas pu être chargés.');
        this.loading.set(false);
      },
    });
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onSubmit(request: LocalEventRequest): void {
    const modal = this.modal();

    if (modal?.kind === 'edit') {
      this.save(this.eventsService.updateEvent(modal.event.id, request),
        'Événement modifié.', 'L’événement n’a pas pu être modifié.');
    } else {
      this.save(this.eventsService.createEvent(request),
        'Événement créé.', 'L’événement n’a pas pu être créé.');
    }
  }

  protected onDuplicate(event: LocalEvent, startsAt: string): void {
    this.save(this.eventsService.duplicateEvent(event.id, startsAt),
      'Événement dupliqué.', 'L’événement n’a pas pu être dupliqué.');
  }

  protected onAction(event: LocalEvent, action: EventAction): void {
    if (this.acting()) {
      return;
    }

    this.acting.set(true);
    const messages = ACTION_MESSAGES[action];
    const request: Observable<LocalEvent | void> = action === 'archive'
      ? this.eventsService.archiveEvent(event.id)
      : action === 'cancel'
        ? this.eventsService.cancelEvent(event.id)
        : this.eventsService.restoreEvent(event.id);

    request.subscribe({
      next: (updated) => {
        if (updated) {
          this.put(updated);
        } else {
          this.events.update((events) => events.filter(({ id }) => id !== event.id));
        }
        this.acting.set(false);
        this.notifications.success(messages.success);
      },
      error: (err: HttpErrorResponse) => {
        console.error(`Action « ${ action } » impossible sur l’événement ${ event.id }`, err);
        this.acting.set(false);
        this.notifications.error(apiErrorMessage(err, messages.failure));
      },
    });
  }

  private save(request: Observable<LocalEvent>, success: string, failure: string): void {
    this.saving.set(true);

    request.subscribe({
      next: (saved) => {
        this.put(saved);
        // L'onglet et la recherche en cours pourraient masquer ce qui vient d'être enregistré.
        this.tab.set(saved.past ? 'past' : 'upcoming');
        this.query.set('');
        this.saving.set(false);
        this.modal.set(null);
        this.notifications.success(success);
      },
      error: (err: HttpErrorResponse) => {
        console.error(failure, err);
        this.saving.set(false);
        // La modale reste ouverte : la saisie n'est pas perdue.
        this.notifications.error(apiErrorMessage(err, failure));
      },
    });
  }

  /** Remplace l'événement dans la liste, ou l'y ajoute. */
  private put(saved: LocalEvent): void {
    this.events.update((events) => [...events.filter(({ id }) => id !== saved.id), saved]);
  }
}
