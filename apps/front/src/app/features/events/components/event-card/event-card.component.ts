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
  imports: [DatePipe],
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

  protected confirm(action: ConfirmedAction): void {
    this.pending.set(null);
    this.action.emit(action);
  }
}
