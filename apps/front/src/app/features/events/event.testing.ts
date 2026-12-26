import { LocalEvent } from './event.model';

/** Pour les specs : un concert à venir, un samedi soir. */
export function localEvent(overrides: Partial<LocalEvent> = {}): LocalEvent {
  return {
    id: 1,
    title: 'Concert',
    description: null,
    location: null,
    startsAt: '2027-01-16T20:00:00',
    endsAt: null,
    allDay: false,
    canceled: false,
    past: false,
    scheduledOccurrences: 0,
    ...overrides,
  };
}
