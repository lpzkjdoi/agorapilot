import { DatePipe, formatDate } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from "@angular/router";
import { AuthService } from "../../../../core/auth/auth.service";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { NotificationService } from "../../../../core/notifications/notification.service";
import { Occurrence } from "../../../occurrences/occurrence.model";
import {
  apiErrorMessage,
  isModifiable,
  scheduledDay,
  scheduledTime,
  toIsoDate,
} from "../../../occurrences/occurrence.utils";
import { OccurrencesService } from "../../../occurrences/occurrences.service";
import {
  CalendarMonth,
  monthGrid,
  monthOf,
  monthRange,
  monthTitle,
  shiftMonth,
} from "../../calendar.utils";
import {
  CalendarDayPanelComponent,
} from "../../components/calendar-day-panel/calendar-day-panel.component";
import {
  EditOccurrenceModalComponent,
  RescheduleIntent,
} from "../../components/edit-occurrence-modal/edit-occurrence-modal.component";
import {
  CalendarMonthGridComponent,
  OccurrenceMove,
} from "../../components/calendar-month-grid/calendar-month-grid.component";
import {
  RetryOccurrenceModalComponent,
} from "../../components/retry-occurrence-modal/retry-occurrence-modal.component";

/**
 * Calendrier du mois (maquette `/calendar`) : voir ce qui est programmé,
 * déplacer une diffusion d'un jour à l'autre, fixer son heure, l'annuler, ou la
 * reprendre après un échec.
 *
 * Le tableau de bord y mène par l'URL : `?jour=2026-10-12` ouvre ce jour, et
 * `?filtre=echecs` ne montre que les diffusions en échec, avec la liste des
 * jours où il y en a, tous mois confondus.
 *
 * Tout changement re-répartit, côté back, les autres diffusions des jours
 * touchés : la page recharge le mois après chaque modification plutôt que de
 * deviner les nouveaux horaires.
 */
@Component({
  selector: 'app-calendar-page',
  imports: [
    CalendarMonthGridComponent,
    CalendarDayPanelComponent,
    EditOccurrenceModalComponent,
    RetryOccurrenceModalComponent,
    LoaderComponent,
    DatePipe,
  ],
  templateUrl: './calendar-page.component.html',
  styleUrl: './calendar-page.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarPageComponent {
  private readonly occurrencesService = inject(OccurrencesService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Sans `occurrences:schedule`, le calendrier se consulte sans rien proposer de modifier. */
  protected readonly canSchedule = computed(() => this.auth.can('occurrences:schedule'));

  protected readonly month = signal<CalendarMonth>(monthOf(new Date()));
  protected readonly occurrences = signal<Occurrence[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly selectedDay = signal<string | null>(null);
  /** Diffusion ouverte dans la modale de modification. */
  protected readonly editing = signal<Occurrence | null>(null);
  /** Diffusion en échec ouverte dans la modale de reprise. */
  protected readonly retrying = signal<Occurrence | null>(null);
  /** Jour où la diffusion en échec a été déposée : la modale de reprise le propose. */
  protected readonly retryDate = signal<string | null>(null);
  /** Diffusion dont la modification est en vol. */
  protected readonly busyId = signal<number | null>(null);

  /** Rafraîchie à chaque chargement : elle décide de ce qui est encore modifiable. */
  protected readonly now = signal(new Date());
  protected readonly today = computed(() => toIsoDate(this.now()));

  protected readonly title = computed(() => monthTitle(this.month()));
  protected readonly days = computed(() => monthGrid(this.month()));

  /** Filtre « diffusions en échec » (`?filtre=echecs`). */
  protected readonly failedOnly = signal(false);
  /** Toutes les diffusions en échec, tous mois confondus ; `null` hors filtre ou avant chargement. */
  protected readonly failedList = signal<Occurrence[] | null>(null);

  /** Jours qui ont des diffusions en échec, du plus récent au plus ancien. */
  protected readonly failedDays = computed(() => {
    const days = new Map<string, number>();

    for (const occurrence of this.failedList() ?? []) {
      const day = scheduledDay(occurrence);
      days.set(day, (days.get(day) ?? 0) + 1);
    }

    return Array.from(days, ([date, count]) => ({ date, count }));
  });

  protected readonly occurrencesByDay = computed(() => {
    const byDay = new Map<string, Occurrence[]>();
    const visible = this.failedOnly()
      ? this.occurrences().filter((occurrence) => occurrence.status === 'FAILED')
      : this.occurrences();

    for (const occurrence of visible) {
      const day = scheduledDay(occurrence);
      byDay.set(day, [...(byDay.get(day) ?? []), occurrence]);
    }

    return byDay;
  });

  /** Numéro du dernier chargement lancé : une réponse plus ancienne est ignorée. */
  private lastLoad = 0;

  protected readonly selectedOccurrences = computed(
    () => this.occurrencesByDay().get(this.selectedDay() ?? '') ?? [],
  );

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const day = parseDay(params.get('jour'));
    this.failedOnly.set(params.get('filtre') === 'echecs');

    if (day) {
      this.month.set(monthOf(day));
      this.selectedDay.set(toIsoDate(day));
    }

    // Sans jour demandé, le filtre s'ouvre sur le mois du dernier échec.
    if (this.failedOnly() && !day) {
      this.loadFailed(true);
    } else {
      this.load();
      if (this.failedOnly()) {
        this.loadFailed(false);
      }
    }
  }

  /** Ouvre un jour, en changeant de mois au besoin. */
  protected goToDay(date: string): void {
    const day = parseDay(date);

    if (!day) {
      return;
    }

    const month = monthOf(day);
    if (month.year !== this.month().year || month.month !== this.month().month) {
      this.goTo(month);
    }
    this.selectedDay.set(date);
  }

  /** Retire le filtre, de l'écran comme de l'URL. */
  protected showAll(): void {
    this.failedOnly.set(false);
    this.failedList.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { filtre: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected previous(): void {
    this.goTo(shiftMonth(this.month(), -1));
  }

  protected next(): void {
    this.goTo(shiftMonth(this.month(), 1));
  }

  protected goToToday(): void {
    this.goTo(monthOf(new Date()));
  }

  /** La bulle se ferme : la modale prend le relais, et la touche Échap ne fermerait qu'elle. */
  protected openEdit(occurrence: Occurrence): void {
    this.selectedDay.set(null);
    this.editing.set(occurrence);
  }

  protected openRetry(occurrence: Occurrence): void {
    this.selectedDay.set(null);
    this.retryDate.set(null);
    this.retrying.set(occurrence);
  }

  protected onMoved({ occurrenceId, date }: OccurrenceMove): void {
    const occurrence = this.occurrences().find((candidate) => candidate.id === occurrenceId);

    if (!occurrence) {
      return;
    }

    // Reprendre peut publier deux fois (échec survenu après la mise en ligne) :
    // le dépôt ouvre la modale de reprise sur ce jour, avec sa mise en garde,
    // au lieu de reprendre aussitôt.
    if (occurrence.status === 'FAILED') {
      this.selectedDay.set(null);
      this.retryDate.set(date);
      this.retrying.set(occurrence);
      return;
    }

    if (date === scheduledDay(occurrence)) {
      return;
    }

    // Une heure fixée voyage avec la diffusion ; une heure automatique est
    // recalculée dans la fenêtre du jour d'arrivée.
    this.reschedule({ occurrence, date, time: occurrence.pinned ? scheduledTime(occurrence) : null });
  }

  protected reschedule({ occurrence, date, time }: RescheduleIntent): void {
    if (this.busyId() !== null || !isModifiable(occurrence, new Date())) {
      return;
    }

    this.busyId.set(occurrence.id);

    this.occurrencesService.reschedule(occurrence.id, { date, time }).subscribe({
      next: (updated) => {
        this.busyId.set(null);
        const when = formatDate(updated.scheduledAt, "EEEE d MMMM 'à' HH:mm", 'fr-FR');
        this.notifications.success(`Diffusion reprogrammée le ${ when }.`);
        this.editing.set(null);
        this.refresh();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Déplacement impossible', err);
        this.busyId.set(null);
        this.notifications.error(apiErrorMessage(err, 'La diffusion n’a pas pu être déplacée.'));
        // Le refus vient souvent d'un état qui a changé (diffusion partie
        // entre-temps) : la modale se ferme sur un calendrier rechargé.
        this.editing.set(null);
        this.refresh();
      },
    });
  }

  protected retry({ occurrence, date, time }: RescheduleIntent): void {
    if (this.busyId() !== null || occurrence.status !== 'FAILED') {
      return;
    }

    this.busyId.set(occurrence.id);

    this.occurrencesService.retry(occurrence.id, { date, time }).subscribe({
      next: (updated) => {
        this.busyId.set(null);
        const when = formatDate(updated.scheduledAt, "EEEE d MMMM 'à' HH:mm", 'fr-FR');
        this.notifications.success(`Diffusion reprise : elle partira le ${ when }.`);
        this.retrying.set(null);
        this.refresh();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Reprise impossible', err);
        this.busyId.set(null);
        this.notifications.error(apiErrorMessage(err, 'La diffusion n’a pas pu être reprise.'));
        // Une fenêtre close se corrige en changeant de jour : la modale reste
        // ouverte. Un autre refus vient d'un état qui a changé : on recharge.
        if (err.status !== 400) {
          this.retrying.set(null);
          this.refresh();
        }
      },
    });
  }

  /** Arrête la répétition de la diffusion : ses diffusions à venir sont annulées. */
  protected stopSeries(occurrence: Occurrence): void {
    if (this.busyId() !== null || !occurrence.seriesId) {
      return;
    }

    this.busyId.set(occurrence.id);

    this.occurrencesService.stopSeries(occurrence.seriesId).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notifications.success('Répétition arrêtée : ses diffusions à venir sont annulées.');
        this.selectedDay.set(null);
        this.refresh();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Arrêt de la répétition impossible', err);
        this.busyId.set(null);
        this.notifications.error(apiErrorMessage(err, 'La répétition n’a pas pu être arrêtée.'));
        this.refresh();
      },
    });
  }

  protected cancel(occurrence: Occurrence): void {
    if (this.busyId() !== null) {
      return;
    }

    this.busyId.set(occurrence.id);

    this.occurrencesService.cancel(occurrence.id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notifications.success('Diffusion annulée.');
        this.editing.set(null);
        this.refresh();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Annulation impossible', err);
        this.busyId.set(null);
        this.notifications.error(apiErrorMessage(err, 'La diffusion n’a pas pu être annulée.'));
        this.editing.set(null);
        this.refresh();
      },
    });
  }

  /** Après une modification : le mois, et la liste des échecs si le filtre est posé. */
  private refresh(): void {
    this.load(false);
    if (this.failedOnly()) {
      this.loadFailed(false);
    }
  }

  /**
   * @param openLatest vrai à l'arrivée sans jour demandé : le mois affiché
   *                   devient celui du dernier échec, puis il est chargé
   */
  private loadFailed(openLatest: boolean): void {
    this.occurrencesService.getFailed().subscribe({
      next: (failed) => {
        this.failedList.set(failed);
        if (openLatest) {
          if (failed.length > 0) {
            this.month.set(monthOf(new Date(failed[0].scheduledAt)));
          }
          this.load();
        }
      },
      error: (err) => {
        console.error('Chargement des diffusions en échec impossible', err);
        this.failedList.set([]);
        this.notifications.error('La liste des diffusions en échec n’a pas pu être chargée.');
        if (openLatest) {
          this.load();
        }
      },
    });
  }

  private goTo(month: CalendarMonth): void {
    this.month.set(month);
    this.selectedDay.set(null);
    this.load();
  }

  /**
   * @param showLoader faux pour un rechargement après modification : la grille
   *                   reste en place au lieu de clignoter
   */
  private load(showLoader = true): void {
    const { from, to } = monthRange(this.month());
    const load = ++this.lastLoad;
    this.loading.set(showLoader);
    this.error.set(null);

    this.occurrencesService.getBetween(from, to).subscribe({
      next: (occurrences) => {
        // Changer vite de mois laisse des réponses en route : seule la
        // dernière correspond au mois affiché.
        if (load !== this.lastLoad) {
          return;
        }

        this.now.set(new Date());
        this.occurrences.set(occurrences);
        this.loading.set(false);
      },
      error: (err) => {
        if (load !== this.lastLoad) {
          return;
        }

        console.error('Chargement du calendrier impossible', err);
        this.error.set('Le calendrier n’a pas pu être chargé.');
        this.loading.set(false);
      },
    });
  }
}

/** `2026-10-12` → minuit local de ce jour ; `null` si la valeur n'est pas un jour valide. */
function parseDay(value: string | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');

  if (!match) {
    return null;
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);

  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}
