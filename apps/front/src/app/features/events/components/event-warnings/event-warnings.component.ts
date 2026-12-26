import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Avertissements sur les événements annoncés : ils informent, sans rien bloquer. */
@Component({
  selector: 'app-event-warnings',
  templateUrl: './event-warnings.component.html',
  styleUrl: './event-warnings.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventWarningsComponent {
  readonly messages = input.required<string[]>();
}
