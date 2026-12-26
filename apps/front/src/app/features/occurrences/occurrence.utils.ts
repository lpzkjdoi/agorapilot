import { formatDate } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { eventWarnings } from "../events/event-warnings";
import {
  CreateOccurrencesRequest,
  Occurrence,
  OccurrenceSlot,
  ScheduleFormValue,
  ScheduleSlotValue,
} from "./occurrence.model";

/**
 * En deçà, le back refuse de déplacer ou d'annuler une diffusion : l'ordonnanceur
 * peut la prendre en charge à tout instant (`FROZEN_HORIZON` côté back).
 */
export const FROZEN_MINUTES = 5;

/** `2026-10-03` : le jour d'une occurrence, lu tel quel dans son heure serveur. */
export function scheduledDay(occurrence: Occurrence): string {
  return occurrence.scheduledAt.slice(0, 10);
}

/** `18:30` : l'heure d'une occurrence, lue telle quelle dans son heure serveur. */
export function scheduledTime(occurrence: Occurrence): string {
  return occurrence.scheduledAt.slice(11, 16);
}

/**
 * Date du jour au format ISO dans le fuseau du navigateur : `toISOString()`
 * bascule en UTC et renverrait la veille entre minuit et l'aube, heure française.
 */
export function toIsoDate(date: Date): string {
  const month = `${ date.getMonth() + 1 }`.padStart(2, '0');
  const day = `${ date.getDate() }`.padStart(2, '0');

  return `${ date.getFullYear() }-${ month }-${ day }`;
}

/**
 * Une diffusion se déplace ou s'annule tant qu'aucun canal n'a été servi et
 * qu'elle n'est pas imminente, ou qu'elle est retenue par une suspension — la
 * règle que le back applique, reprise ici pour ne proposer que des gestes qui
 * aboutiront.
 */
export function isModifiable(occurrence: Occurrence, now: Date): boolean {
  if (occurrence.status !== 'SCHEDULED') {
    return false;
  }

  if (!occurrence.deliveries.every((delivery) => delivery.status === 'PENDING')) {
    return false;
  }

  // Rien ne part tant que le canal reste suspendu : pas de course avec l'ordonnanceur.
  if (occurrence.held) {
    return true;
  }

  // Sans suffixe de fuseau, la chaîne est lue en heure locale — celle du
  // serveur et du navigateur, tous deux en France.
  const scheduledAt = new Date(occurrence.scheduledAt).getTime();

  return scheduledAt > now.getTime() + FROZEN_MINUTES * 60_000;
}

/** Avertissements d'une diffusion encore programmée, sur les événements qu'elle annonce. */
export function occurrenceWarnings(occurrence: Occurrence): string[] {
  return occurrence.status === 'SCHEDULED'
    ? eventWarnings(occurrence.publication.events, [
      { date: scheduledDay(occurrence), time: scheduledTime(occurrence) },
    ])
    : [];
}

/** Motif du premier canal en échec, s'il y en a un. */
export function failureReason(occurrence: Occurrence): string | null {
  return occurrence.deliveries.find((delivery) => delivery.status === 'FAILED')?.errorMessage ?? null;
}

/** Heure vide : programmation « pour un jour », heure choisie par le back. */
export function toOccurrenceSlot(slot: ScheduleSlotValue): OccurrenceSlot {
  return slot.time ? { scheduledAt: `${ slot.date }T${ slot.time }:00` } : { date: slot.date };
}

export function toCreateOccurrencesRequest(publicationId: number, value: ScheduleFormValue): CreateOccurrencesRequest {
  return { publicationId, channels: value.channels, slots: value.slots.map(toOccurrenceSlot) };
}

/**
 * Le back explique ses refus (fenêtre du jour close, diffusion imminente…) dans
 * `message` : c'est l'information utile, préférée au message générique.
 */
export function apiErrorMessage(err: HttpErrorResponse, fallback: string): string {
  const reason = typeof err.error?.message === 'string' ? err.error.message : null;

  return reason ? `${ fallback } ${ reason }` : fallback;
}

/**
 * L'heure retenue par le back est annoncée tout de suite ; si elle est
 * automatique, on prévient qu'elle suivra les autres programmations du jour.
 * Plusieurs dates sont résumées par leurs jours, dans l'ordre du calendrier.
 * Suppose la locale `fr-FR` enregistrée.
 */
export function scheduledMessage(occurrences: Occurrence[]): string {
  const adjusts = occurrences.some((occurrence) => !occurrence.pinned)
    ? ' — l’heure s’ajustera si d’autres publications sont programmées ce jour-là.'
    : '.';

  if (occurrences.length === 1) {
    const when = formatDate(occurrences[0].scheduledAt, "EEEE d MMMM 'à' HH:mm", 'fr-FR');

    return `Diffusion programmée le ${ when }${ adjusts }`;
  }

  const days = occurrences.map((occurrence) => formatDate(occurrence.scheduledAt, 'dd/MM/yyyy', 'fr-FR'));

  return `${ occurrences.length } diffusions programmées : ${ days.join(', ') }${ adjusts }`;
}
