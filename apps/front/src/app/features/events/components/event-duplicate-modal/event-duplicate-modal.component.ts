import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  OnInit,
  output,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { LocalEvent } from "../../event.model";
import { oneWeekLater } from "../../event.utils";

/**
 * Nouvelle date d'un événement dupliqué : une semaine plus tard par défaut,
 * comme pour un marché hebdomadaire. Le back conserve la durée.
 */
@Component({
  selector: 'app-event-duplicate-modal',
  imports: [ReactiveFormsModule, LoaderComponent],
  templateUrl: './event-duplicate-modal.component.html',
  styleUrl: './event-duplicate-modal.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventDuplicateModalComponent implements OnInit {
  readonly event = input.required<LocalEvent>();
  /** Vrai tant que la requête est en vol. */
  readonly saving = input(false);
  readonly closed = output<void>();
  /** Début de la copie, `LocalDateTime` ISO. */
  readonly submitted = output<string>();

  readonly form = new FormGroup({
    date: new FormControl('', { nonNullable: true, validators: Validators.required }),
    time: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  ngOnInit(): void {
    const { startsAt } = this.event();
    // Journée entière : minuit, dans un champ qui n'est pas affiché.
    this.form.setValue({ date: oneWeekLater(startsAt), time: startsAt.slice(11, 16) });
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
    this.submitted.emit(`${ date }T${ time }:00`);
  }
}
