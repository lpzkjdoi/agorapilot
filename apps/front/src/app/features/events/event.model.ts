/** Reflète `LocalEventDTO` côté back (`GET /api/events`). Les dates sont des `LocalDateTime` ISO. */
export interface LocalEvent {
  id: number
  title: string
  description: string | null
  location: string | null
  startsAt: string
  /** Pour une journée entière : le dernier jour, inclus. */
  endsAt: string | null
  allDay: boolean
  canceled: boolean
  /** Déduit des dates par le back. */
  past: boolean
  /** Diffusions encore programmées des publications qui l'annoncent. */
  scheduledOccurrences: number
}

/** L'événement tel que le porte une publication qui l'annonce (`PublicationEventDTO`). */
export type AnnouncedEvent = Pick<LocalEvent, 'id' | 'title' | 'startsAt' | 'endsAt' | 'allDay' | 'canceled'>;

/** Corps de `POST /api/events` et de `PUT /api/events/{id}`. */
export interface LocalEventRequest {
  title: string
  description: string | null
  location: string | null
  startsAt: string
  endsAt: string | null
  allDay: boolean
}

/** Valeur du formulaire : dates `AAAA-MM-JJ`, heures `HH:mm`, vides si absentes. */
export interface EventFormValue {
  title: string
  description: string
  location: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
}

/** Actions de la carte d'un événement. */
export type EventAction = 'cancel' | 'restore' | 'archive';
