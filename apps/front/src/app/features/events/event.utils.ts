import { formatDate } from '@angular/common';
import { AnnouncedEvent, EventFormValue, LocalEvent, LocalEventRequest } from "./event.model";

const format = (date: string, pattern: string) => formatDate(date, pattern, 'fr-FR');

/**
 * Quand a lieu l'événement, en toutes lettres : « samedi 16 janvier 2027, de
 * 20:00 à 22:00 ». Suppose la locale `fr-FR` enregistrée.
 */
export function describePeriod({ startsAt, endsAt, allDay }: AnnouncedEvent): string {
  const sameDay = endsAt === null || endsAt.slice(0, 10) === startsAt.slice(0, 10);

  if (sameDay) {
    const day = format(startsAt, 'EEEE d MMMM y');

    if (allDay) {
      return `${ day }, toute la journée`;
    }
    return endsAt === null || endsAt === startsAt
      ? `${ day } à ${ format(startsAt, 'HH:mm') }`
      : `${ day }, de ${ format(startsAt, 'HH:mm') } à ${ format(endsAt, 'HH:mm') }`;
  }

  return allDay
    ? `du ${ format(startsAt, 'd MMMM y') } au ${ format(endsAt, 'd MMMM y') }`
    : `du ${ format(startsAt, 'd MMMM y') } à ${ format(startsAt, 'HH:mm') } `
      + `au ${ format(endsAt, 'd MMMM y') } à ${ format(endsAt, 'HH:mm') }`;
}

/** Début au format du back ; `null` tant que la date, ou l'heure si elle compte, manque. */
export function startOf({ allDay, startDate, startTime }: EventFormValue): string | null {
  if (!startDate || (!allDay && !startTime)) {
    return null;
  }

  return `${ startDate }T${ allDay ? '00:00' : startTime }:00`;
}

/** Fin au format du back. Une heure de fin sans date vaut pour le jour du début. */
export function endOf({ allDay, startDate, endDate, endTime }: EventFormValue): string | null {
  if (allDay) {
    return endDate ? `${ endDate }T00:00:00` : null;
  }

  const day = endDate || startDate;
  return day && endTime ? `${ day }T${ endTime }:00` : null;
}

/** Suppose un formulaire valide : le début est renseigné. */
export function toEventRequest(value: EventFormValue): LocalEventRequest {
  return {
    title: value.title.trim(),
    description: value.description.trim() || null,
    location: value.location.trim() || null,
    startsAt: startOf(value)!,
    endsAt: endOf(value),
    allDay: value.allDay,
  };
}

export function toFormValue(event: LocalEvent): EventFormValue {
  return {
    title: event.title,
    description: event.description ?? '',
    location: event.location ?? '',
    allDay: event.allDay,
    startDate: event.startsAt.slice(0, 10),
    startTime: event.allDay ? '' : event.startsAt.slice(11, 16),
    endDate: event.endsAt?.slice(0, 10) ?? '',
    endTime: event.allDay ? '' : event.endsAt?.slice(11, 16) ?? '',
  };
}

/** Le même jour de la semaine suivante, au format `AAAA-MM-JJ`. */
export function oneWeekLater(startsAt: string): string {
  const [year, month, day] = startsAt.slice(0, 10).split('-').map(Number);
  // Calculé en UTC de bout en bout : ni fuseau ni changement d'heure ne décalent le jour.
  return new Date(Date.UTC(year, month - 1, day + 7)).toISOString().slice(0, 10);
}
