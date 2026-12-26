import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  input,
  OnInit,
  output,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from "@angular/forms";
import { LoaderComponent } from "../../../../core/loader/loader.component";
import { EventFormValue, LocalEvent, LocalEventRequest } from "../../event.model";
import { scheduledSubject } from "../../event-warnings";
import { EventWarningsComponent } from "../event-warnings/event-warnings.component";
import { endOf, startOf, toEventRequest, toFormValue } from "../../event.utils";

/** Début complet, fin complète ou absente, et fin jamais avant le début. */
function validPeriod(group: AbstractControl): ValidationErrors | null {
  const value = (group as FormGroup).getRawValue() as EventFormValue;
  const start = startOf(value);
  const end = endOf(value);

  if (start === null) {
    return { startMissing: true };
  }
  if (!value.allDay && value.endDate && !value.endTime) {
    return { endTimeMissing: true };
  }
  // Même format des deux côtés : l'ordre des textes est celui des dates.
  return end !== null && end < start ? { periodReversed: true } : null;
}

/**
 * Formulaire d'événement, en création ou — quand `event` est fourni — en
 * modification. Une date passée est acceptée, comme par le back.
 */
@Component({
  selector: 'app-event-form-modal',
  imports: [ReactiveFormsModule, LoaderComponent, EventWarningsComponent],
  templateUrl: './event-form-modal.component.html',
  styleUrl: './event-form-modal.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventFormModalComponent implements OnInit {
  /** L'événement à modifier ; absent, le formulaire en crée un. */
  readonly event = input<LocalEvent | null>(null);
  /** Vrai tant que la requête d'enregistrement est en vol. */
  readonly saving = input(false);
  readonly closed = output<void>();
  readonly submitted = output<LocalEventRequest>();

  protected readonly editing = computed(() => this.event() !== null);

  readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)],
    }),
    description: new FormControl('', { nonNullable: true, validators: Validators.maxLength(10000) }),
    location: new FormControl('', { nonNullable: true, validators: Validators.maxLength(255) }),
    allDay: new FormControl(false, { nonNullable: true }),
    startDate: new FormControl('', { nonNullable: true }),
    startTime: new FormControl('', { nonNullable: true }),
    endDate: new FormControl('', { nonNullable: true }),
    endTime: new FormControl('', { nonNullable: true }),
  }, { validators: validPeriod });

  ngOnInit(): void {
    const event = this.event();

    if (event) {
      this.form.setValue(toFormValue(event));
    }
  }

  /** Les champs de date ont été quittés ou l'envoi tenté : leurs erreurs peuvent s'afficher. */
  protected get startTouched(): boolean {
    const { startDate, startTime } = this.form.controls;
    return startDate.touched && (this.form.controls.allDay.value || startTime.touched);
  }

  /** Relu à chaque saisie : l'événement change de date alors que des diffusions l'annoncent. */
  protected warnings(): string[] {
    const event = this.event();

    if (!event?.scheduledOccurrences || this.form.invalid) {
      return [];
    }

    const { startsAt, endsAt, allDay } = toEventRequest(this.form.getRawValue());
    const moved = startsAt !== event.startsAt || endsAt !== event.endsAt || allDay !== event.allDay;

    return moved
      ? [`${ scheduledSubject(event.scheduledOccurrences, 'annonce', 'annoncent') } cet événement : `
        + 'vérifiez leur texte et leur date, rien ne sera modifié automatiquement.']
      : [];
  }

  /** La modale n'est rendue que lorsqu'elle est ouverte : la touche Échap la ferme. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  onSubmit(): void {
    // Un double envoi créerait deux événements : on ignore le second.
    if (this.saving()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitted.emit(toEventRequest(this.form.getRawValue()));
  }
}
