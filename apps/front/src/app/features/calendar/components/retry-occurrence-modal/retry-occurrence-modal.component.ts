import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  OnInit,
  output,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { EventWarningsComponent } from "../../../events/components/event-warnings/event-warnings.component";
import { eventWarnings } from "../../../events/event-warnings";
import { Occurrence } from "../../../occurrences/occurrence.model";
import { failureReason, toIsoDate } from "../../../occurrences/occurrence.utils";
import { RescheduleIntent } from "../edit-occurrence-modal/edit-occurrence-modal.component";

/**
 * Reprendre une diffusion en échec : choisir le jour, et éventuellement l'heure,
 * où ses canaux en échec repartiront.
 *
 * Aujourd'hui par défaut (ou le jour où on l'a déposée dans le calendrier) :
 * on reprend en général une fois la cause réglée. Le
 * motif est rappelé, avec une mise en garde : certains échecs (coupure réseau,
 * diffusion interrompue) surviennent après la mise en ligne, et reprendre
 * publierait alors deux fois.
 */
@Component({
  selector: 'app-retry-occurrence-modal',
  imports: [ReactiveFormsModule, DatePipe, LoaderComponent, EventWarningsComponent],
  templateUrl: './retry-occurrence-modal.component.html',
  styleUrl: './retry-occurrence-modal.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RetryOccurrenceModalComponent implements OnInit {
  readonly occurrence = input.required<Occurrence>();

  /** Jour proposé (`2026-10-14`), quand la diffusion a été déposée sur un jour du calendrier. */
  readonly date = input<string | null>(null);

  /** Vrai tant que la reprise est en vol. */
  readonly saving = input(false);

  readonly closed = output<void>();
  readonly retried = output<RescheduleIntent>();

  protected readonly minDate = toIsoDate(new Date());
  protected readonly reason = failureReason;

  readonly form = new FormGroup({
    date: new FormControl(this.minDate, { nonNullable: true, validators: [Validators.required] }),
    time: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const date = this.date();

    if (date) {
      this.form.controls.date.setValue(date);
    }
  }

  /** Relu à chaque saisie : événement annulé, ou terminé à la date choisie. */
  protected warnings(): string[] {
    return eventWarnings(this.occurrence().publication.events, [this.form.getRawValue()]);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  onSubmit(): void {
    if (this.saving()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { date, time } = this.form.getRawValue();
    this.retried.emit({ occurrence: this.occurrence(), date, time: time || null });
  }
}
