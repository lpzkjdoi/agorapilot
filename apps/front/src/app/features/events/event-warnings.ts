import { AnnouncedEvent } from "./event.model";

/** Quand une diffusion est prévue ; `time` vide si l'heure reste à choisir. */
export interface DiffusionSlot {
  date: string
  time: string
}

/** Dernier jour de l'événement, au format `AAAA-MM-JJ`. */
export function lastDay({ startsAt, endsAt }: AnnouncedEvent): string {
  return (endsAt ?? startsAt).slice(0, 10);
}

/**
 * Vrai si l'événement sera terminé au moment de la diffusion. Comme côté back,
 * sans heure de fin il dure jusqu'au soir ; et sans heure de diffusion, on ne
 * peut rien dire du jour même.
 */
export function isOverAt(event: AnnouncedEvent, { date, time }: DiffusionSlot): boolean {
  if (!date) {
    return false;
  }
  if (date > lastDay(event)) {
    return true;
  }

  return !!time && !event.allDay && event.endsAt !== null && `${ date }T${ time }:00` >= event.endsAt;
}

/**
 * Ce qui mérite un second regard avant de diffuser aux dates données. Rien n'est
 * bloqué : on peut vouloir annoncer une annulation, ou remercier après coup.
 */
export function eventWarnings(events: AnnouncedEvent[] | undefined, slots: DiffusionSlot[]): string[] {
  return (events ?? []).flatMap((event) => {
    if (event.canceled) {
      return [`« ${ event.title } » est annulé.`];
    }

    const days = [...new Set(slots.filter((slot) => isOverAt(event, slot)).map(({ date }) => frenchDate(date)))];
    return days.length ? [`« ${ event.title } » sera déjà terminé le ${ days.join(', le ') }.`] : [];
  });
}

/** « 2 diffusions programmées annoncent » : le sujet et son verbe, accordés. */
export function scheduledSubject(count: number, singular: string, plural: string): string {
  return count > 1 ? `${ count } diffusions programmées ${ plural }` : `Une diffusion programmée ${ singular }`;
}

function frenchDate(iso: string): string {
  return iso.split('-').reverse().join('/');
}
