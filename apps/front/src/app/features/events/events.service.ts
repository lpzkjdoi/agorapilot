import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from "../../../environments/environment";
import { LocalEvent, LocalEventRequest } from "./event.model";

@Injectable({
  providedIn: 'root',
})
export class EventsService {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl + "/events"

  /** Tous les événements, passés compris, par date de début. */
  getEvents(): Observable<LocalEvent[]> {
    return this.http.get<LocalEvent[]>(this.url);
  }

  createEvent(request: LocalEventRequest): Observable<LocalEvent> {
    return this.http.post<LocalEvent>(this.url, request);
  }

  /** Remplace la fiche ; un événement annulé le reste. */
  updateEvent(id: number, request: LocalEventRequest): Observable<LocalEvent> {
    return this.http.put<LocalEvent>(`${ this.url }/${ id }`, request);
  }

  /** Copie l'événement à une autre date, avec la même durée. */
  duplicateEvent(id: number, startsAt: string): Observable<LocalEvent> {
    return this.http.post<LocalEvent>(`${ this.url }/${ id }/duplication`, { startsAt });
  }

  cancelEvent(id: number): Observable<LocalEvent> {
    return this.http.post<LocalEvent>(`${ this.url }/${ id }/cancellation`, null);
  }

  /** Lève l'annulation. */
  restoreEvent(id: number): Observable<LocalEvent> {
    return this.http.delete<LocalEvent>(`${ this.url }/${ id }/cancellation`);
  }

  /** « Supprime » l'événement : le back l'archive. */
  archiveEvent(id: number): Observable<void> {
    return this.http.delete<void>(`${ this.url }/${ id }`);
  }
}
