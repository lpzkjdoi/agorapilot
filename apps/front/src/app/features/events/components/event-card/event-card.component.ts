import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { EventAction, LocalEvent } from "../../event.model";
import { describePeriod } from "../../event.utils";
import { scheduledSubject } from "../../event-warnings";
import { EventWarningsComponent } from "../event-warnings/event-warnings.component";

/** Actions qui demandent une confirmation ; rétablir un événement n'en demande pas. */
type ConfirmedAction = Exclude<EventAction, 'restore'>;

const CONFIRMATIONS: Record<ConfirmedAction, { question: string, button: string }> = {
  cancel: {
    question: 'Annuler cet événement ? Il restera affiché comme annulé.',
    button: 'Confirmer l’annulation',
  },
  archive: {
    question: 'Supprimer cet événement ? Il disparaîtra de la liste.',
    button: 'Confirmer la suppression',
  },
};

@Component({
  selector: 'app-event-card',
  imports: [DatePipe, EventWarningsComponent],
  templateUrl: './event-card.component.html',
  styleUrl: './event-card.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventCardComponent {
  readonly event = input.required<LocalEvent>();
  /** Droit `events:write` : sans lui, la carte est en lecture seule. */
  readonly canWrite = input(false);
  /** Vrai tant qu'une action est en vol. */
  readonly busy = input(false);

  readonly edit = output<void>();
  readonly duplicate = output<void>();
  readonly action = output<EventAction>();

  protected readonly confirmations = CONFIRMATIONS;
  protected readonly pending = signal<ConfirmedAction | null>(null);
  protected readonly period = computed(() => describePeriod(this.event()));

  /** Diffusions à revoir : avant d'annuler ou de supprimer, puis tant que l'événement est annulé. */
  protected readonly warnings = computed(() => {
    const { scheduledOccurrences: count, canceled } = this.event();

    if (count === 0 || (!canceled && !this.pending())) {
      return [];
    }

    return [`${ scheduledSubject(count, 'l’annonce et partira', 'l’annoncent et partiront') } quand même : `
      + 'à revoir dans le calendrier.'];
  });

  protected confirm(action: ConfirmedAction): void {
    this.pending.set(null);
    this.action.emit(action);
  }
}
