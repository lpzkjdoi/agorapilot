import { DatePipe } from "@angular/common";
import { RouterLink } from "@angular/router";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

@Component({
  selector: 'app-weekly-occurrence-card',
  imports: [DatePipe, RouterLink],
  templateUrl: './weekly-occurrence-card.component.html',
  styleUrl: './weekly-occurrence-card.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeeklyOccurrenceCardComponent {
  entry = input.required<[string, string]>()
  date = computed(() => this.entry()[0])
  /** Le jour seul (`2026-07-20`), pour ouvrir le calendrier dessus. */
  day = computed(() => this.entry()[0].slice(0, 10))
  numberOfPosts = computed(() => this.entry()[1].length)
  hasPosts = computed(() => this.entry()[1].length > 0)
}
