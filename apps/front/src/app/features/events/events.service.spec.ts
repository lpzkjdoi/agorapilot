import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { LocalEventRequest } from './event.model';
import { localEvent } from './event.testing';
import { EventsService } from './events.service';

const REQUEST: LocalEventRequest = {
  title: 'Concert', description: null, location: null, startsAt: '2027-01-16T20:00:00', endsAt: null, allDay: false,
};

describe('EventsService', () => {
  let service: EventsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
    service = TestBed.inject(EventsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  const calls: [string, () => Observable<unknown>, string, string, unknown][] = [
    ['list', () => service.getEvents(), 'GET', '/api/events', null],
    ['create', () => service.createEvent(REQUEST), 'POST', '/api/events', REQUEST],
    ['update', () => service.updateEvent(4, REQUEST), 'PUT', '/api/events/4', REQUEST],
    ['duplicate', () => service.duplicateEvent(4, '2027-01-23T20:00:00'), 'POST', '/api/events/4/duplication',
      { startsAt: '2027-01-23T20:00:00' }],
    ['cancel', () => service.cancelEvent(4), 'POST', '/api/events/4/cancellation', null],
    ['restore', () => service.restoreEvent(4), 'DELETE', '/api/events/4/cancellation', null],
    ['archive', () => service.archiveEvent(4), 'DELETE', '/api/events/4', null],
  ];

  it.each(calls)('should %s through the API and return its answer', (_name, call, method, url, body) => {
    const next = vi.fn();
    call().subscribe(next);

    const req = httpTesting.expectOne({ method, url });
    expect(req.request.body).toEqual(body);
    req.flush(localEvent());
    expect(next).toHaveBeenCalledWith(localEvent());
  });
});
