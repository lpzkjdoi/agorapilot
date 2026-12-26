import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  output,
  signal,
} from '@angular/core';
import { EventWarningsComponent } from "../../../events/components/event-warnings/event-warnings.component";
import { DeliveryChannel } from "../../../publications/publication.model";
import { Occurrence, OccurrenceStatus } from "../../../occurrences/occurrence.model";
import { failureReason, isModifiable, occurrenceWarnings, scheduledTime } from "../../../occurrences/occurrence.utils";

export const STATUS_LABELS: Record<OccurrenceStatus, string> = {
  SCHEDULED: 'Programmée',
  PUBLISHED: 'Publiée',
  FAILED: 'Échec',
};

const CHANNEL_LABELS: Record<DeliveryChannel, string> = {
  FACEBOOK: 'Facebook',
  INTRAMUROS: 'Intramuros',
};

/**
 * Bulle d'un jour du calendrier (maquette : popover au clic sur un jour) : les
 * diffusions du jour avec leur canal, leur statut et leur heure.
 *
 * Elle reste une liste compacte, comme dans la maquette ; la modification passe
 * par « Modifier », la reprise d'une diffusion en échec par « Reprendre » :
 * chacun ouvre une modale.
 */
@Component({
  selector: 'app-calendar-day-panel',
  imports: [DatePipe, EventWarningsComponent],
  templateUrl: './calendar-day-panel.component.html',
  styleUrl: './calendar-day-panel.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarDayPanelComponent {
  /** Le jour affiché, `2026-10-03`. */
  readonly date = input.required<string>();
  readonly occurrences = input.required<Occurrence[]>();
  readonly now = input.required<Date>();
  /** `occurrences:schedule` : sans lui, la bulle se lit mais ne propose aucune action. */
  readonly canSchedule = input(true);

  readonly closed = output<void>();
  readonly edit = output<Occurrence>();
  readonly retry = output<Occurrence>();
  /** Arrêter la répétition dont fait partie la diffusion, après confirmation. */
  readonly stopSeries = output<Occurrence>();

  /** Diffusion dont on confirme l'arrêt de la répétition, sur place plutôt qu'avec `confirm()`. */
  protected readonly confirmingStop = signal<number | null>(null);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly channelLabels = CHANNEL_LABELS;
  protected readonly time = scheduledTime;
  protected readonly reason = failureReason;
  protected readonly warnings = occurrenceWarnings;

  protected modifiable(occurrence: Occurrence): boolean {
    return isModifiable(occurrence, this.now());
  }

  protected confirmStop(occurrence: Occurrence): void {
    this.confirmingStop.set(null);
    this.stopSeries.emit(occurrence);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }
}
