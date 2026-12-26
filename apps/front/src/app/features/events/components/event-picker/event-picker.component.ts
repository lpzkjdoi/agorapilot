import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { LocalEvent } from "../../event.model";
import { describePeriod } from "../../event.utils";

/** Au-delà, la liste se parcourt mal : un champ de recherche apparaît. */
const SEARCH_THRESHOLD = 6;

/**
 * Choix des événements qu'annonce une publication : ceux à venir, et ceux déjà
 * choisis, même passés ou annulés depuis, pour pouvoir les retirer.
 */
@Component({
  selector: 'app-event-picker',
  templateUrl: './event-picker.component.html',
  styleUrl: './event-picker.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventPickerComponent {
  readonly events = input.required<LocalEvent[]>();
  readonly selectedIds = model<number[]>([]);

  protected readonly query = signal('');

  /** Sélection à l'ouverture : un événement passé qu'on décoche reste affiché, pour se raviser. */
  private readonly initialIds = computed(() => {
    this.events();
    return untracked(this.selectedIds);
  });

  private readonly options = computed(() => this.events()
    .filter((event) => (!event.past && !event.canceled) || this.initialIds().includes(event.id))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((event) => ({ ...event, period: describePeriod(event) })));

  protected readonly empty = computed(() => this.options().length === 0);
  protected readonly searchable = computed(() => this.options().length > SEARCH_THRESHOLD);

  /** Un événement coché reste visible quelle que soit la recherche. */
  protected readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();

    return this.options().filter(({ id, title, location }) =>
      this.selectedIds().includes(id) || `${ title } ${ location ?? '' }`.toLowerCase().includes(query));
  });

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected toggle(id: number): void {
    this.selectedIds.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }
}
