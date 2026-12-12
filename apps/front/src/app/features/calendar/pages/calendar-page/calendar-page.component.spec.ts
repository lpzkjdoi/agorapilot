import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { Occurrence } from '../../../occurrences/occurrence.model';
import { OCCURRENCE_DRAG_TYPE } from '../../calendar.utils';
import { CalendarPageComponent } from './calendar-page.component';
import { provideSignedInAs } from '../../../../core/auth/auth.testing';

registerLocaleData(localeFr, 'fr-FR');

function occurrence(
  id: number,
  scheduledAt: string,
  overrides: Partial<Occurrence> = {},
): Occurrence {
  return {
    id,
    scheduledAt,
    pinned: false,
    status: 'SCHEDULED',
    publication: {
      id,
      content: `Publication ${id}`,
      status: 'VERIFIED',
      medias: [],
      campaign: null,
    },
    deliveries: [{ id: id * 10, channel: 'FACEBOOK', status: 'PENDING' }],
    ...overrides,
  };
}

const october: Occurrence[] = [
  occurrence(1, '2026-10-12T16:45:00'),
  occurrence(2, '2026-10-12T20:15:00', { pinned: true }),
  occurrence(3, '2026-10-05T18:30:00', { status: 'PUBLISHED' }),
];

/** jsdom n'implémente pas `DataTransfer`. */
function drop(target: HTMLElement, id: number): void {
  for (const type of ['dragover', 'drop']) {
    const event = new Event(type, { cancelable: true, bubbles: true });
    Object.defineProperty(event, 'dataTransfer', {
      value: { types: [OCCURRENCE_DRAG_TYPE], dropEffect: 'none', getData: () => String(id) },
    });
    target.dispatchEvent(event);
  }
}

describe('CalendarPageComponent', () => {
  let httpTesting: HttpTestingController;
  let notifications: NotificationService;
  let fixture: ComponentFixture<CalendarPageComponent>;
  let element: HTMLElement;
  /** Paramètres d'URL de la page, lus à sa création. */
  let queryParams: Record<string, string>;

  function expectMonth(from: string, to: string): TestRequest {
    return httpTesting.expectOne(
      (request) =>
        request.url === '/api/occurrences' &&
        request.params.get('from') === from &&
        request.params.get('to') === to,
    );
  }

  function render(occurrences: Occurrence[] = october): void {
    fixture = TestBed.createComponent(CalendarPageComponent);
    expectMonth('2026-10-01', '2026-11-01').flush(occurrences);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  }

  /** La case du `day` du mois affiché. */
  function cell(day: number): HTMLElement {
    const cells = Array.from(element.querySelectorAll<HTMLElement>('.month-cell'));
    return cells.filter((candidate) => !candidate.classList.contains('month-cell-outside'))[
      day - 1
    ];
  }

  function reloadWith(occurrences: Occurrence[]): void {
    expectMonth('2026-10-01', '2026-11-01').flush(occurrences);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    // Seule `Date` est figée : les requêtes simulées restent synchrones.
    vi.useFakeTimers({ now: new Date(2026, 9, 10, 12, 0), toFake: ['Date'] });
    queryParams = {};

    await TestBed.configureTestingModule({
      imports: [CalendarPageComponent],
      providers: [
        provideSignedInAs(),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            get snapshot() {
              return { queryParamMap: convertToParamMap(queryParams) };
            },
          },
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    httpTesting.verify();
    vi.useRealTimers();
  });

  it('should load the current month and title it as in the maquette', () => {
    render();

    expect(element.querySelector('h1')?.textContent).toBe('Octobre 2026');
    expect(element.querySelector('.calendar-subtitle')?.textContent).toContain(
      'Planification des publications',
    );
    expect(element.querySelector('.calendar-legend')?.textContent).toContain('Facebook');
    expect(element.querySelector('.calendar-legend')?.textContent).toContain('Intramuros');
  });

  it('should place each occurrence on its day', () => {
    render();

    expect(cell(12).querySelectorAll('app-calendar-occurrence-chip')).toHaveLength(2);
    expect(cell(5).textContent).toContain('Publication 3');
  });

  it('should show the loader until the month is loaded', () => {
    fixture = TestBed.createComponent(CalendarPageComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-loader')).not.toBeNull();
    expectMonth('2026-10-01', '2026-11-01').flush([]);
  });

  it('should surface a loading error', () => {
    fixture = TestBed.createComponent(CalendarPageComponent);
    expectMonth('2026-10-01', '2026-11-01').flush('boom', {
      status: 500,
      statusText: 'Server Error',
    });
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent,
    ).toContain('Le calendrier n’a pas pu être chargé.');
  });

  it('should move between months and back to today', () => {
    render();
    const [previous, today, next] = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.calendar-nav button'),
    );

    next.click();
    expectMonth('2026-11-01', '2026-12-01').flush([]);
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Novembre 2026');

    previous.click();
    previous.click();
    expectMonth('2026-10-01', '2026-11-01').flush([]);
    expectMonth('2026-09-01', '2026-10-01').flush([]);
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Septembre 2026');

    today.click();
    expectMonth('2026-10-01', '2026-11-01').flush([]);
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Octobre 2026');
  });

  it('should ignore a late answer for a month that is no longer displayed', () => {
    render();
    const [previous, , next] = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.calendar-nav button'),
    );

    next.click();
    previous.click();
    const late = expectMonth('2026-11-01', '2026-12-01');
    expectMonth('2026-10-01', '2026-11-01').flush(october);
    late.flush([occurrence(9, '2026-11-12T18:30:00')]);
    fixture.detectChanges();

    expect(element.querySelector('h1')?.textContent).toBe('Octobre 2026');
    expect(cell(12).textContent).toContain('Publication 1');
    expect(cell(12).textContent).not.toContain('Publication 9');
  });

  describe('glisser-déposer', () => {
    it('should move an automatic occurrence to the new day, leaving the time to the back', () => {
      render();

      drop(cell(14), 1);

      const request = httpTesting.expectOne('/api/occurrences/1/schedule');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ date: '2026-10-14', time: null });

      request.flush(occurrence(1, '2026-10-14T18:30:00'));
      reloadWith([occurrence(1, '2026-10-14T18:30:00')]);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Diffusion reprogrammée le mercredi 14 octobre à 18:30.',
        }),
      ]);
      expect(cell(14).textContent).toContain('Publication 1');
    });

    it('should keep a pinned time when the occurrence changes day', () => {
      render();

      drop(cell(14), 2);

      expect(httpTesting.expectOne('/api/occurrences/2/schedule').request.body).toEqual({
        date: '2026-10-14',
        time: '20:15',
      });
    });

    it('should do nothing when dropped back on its own day', () => {
      render();

      drop(cell(12), 1);

      httpTesting.expectNone('/api/occurrences/1/schedule');
    });

    it('should relay the reason of a refusal and reload the month', () => {
      render();

      drop(cell(14), 1);
      httpTesting
        .expectOne('/api/occurrences/1/schedule')
        .flush(
          { message: 'La diffusion 1 est déjà traitée ou imminente.', code: 409 },
          { status: 409, statusText: 'Conflict' },
        );
      reloadWith(october);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'La diffusion n’a pas pu être déplacée. La diffusion 1 est déjà traitée ou imminente.',
        }),
      ]);
    });
  });

  describe('bulle du jour et modification', () => {
    function openDay(day: number): void {
      cell(day).querySelector<HTMLButtonElement>('.month-day')!.click();
      fixture.detectChanges();
    }

    function editFirstOf(day: number): void {
      openDay(day);
      cell(day).querySelector<HTMLButtonElement>('.day-panel-edit')!.click();
      fixture.detectChanges();
    }

    it('should open on the clicked day and list its occurrences', () => {
      render();

      openDay(12);

      const panel = cell(12).querySelector('app-calendar-day-panel');
      expect(panel?.textContent).toContain('lundi 12 octobre 2026');
      expect(panel?.querySelectorAll('.day-panel-item')).toHaveLength(2);
    });

    it('should close on a click outside without reopening', () => {
      render();
      openDay(12);

      cell(12).querySelector<HTMLButtonElement>('.day-panel-backdrop')!.click();
      fixture.detectChanges();

      expect(element.querySelector('app-calendar-day-panel')).toBeNull();
    });

    it('should hand over to the edit modal', () => {
      render();

      editFirstOf(12);

      expect(element.querySelector('app-calendar-day-panel')).toBeNull();
      expect(element.querySelector('.edit-publication')?.textContent).toContain('Publication 1');
    });

    it('should pin the time entered in the modal and reload the month', () => {
      render();
      editFirstOf(12);

      const time = element.querySelector<HTMLInputElement>('#edit-time')!;
      time.value = '17:00';
      time.dispatchEvent(new Event('input'));
      element.querySelector<HTMLButtonElement>('app-edit-occurrence-modal .primary')!.click();
      fixture.detectChanges();

      const request = httpTesting.expectOne('/api/occurrences/1/schedule');
      expect(request.request.body).toEqual({ date: '2026-10-12', time: '17:00' });
      request.flush(occurrence(1, '2026-10-12T17:00:00', { pinned: true }));
      reloadWith(october);

      expect(element.querySelector('app-edit-occurrence-modal')).toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Diffusion reprogrammée le lundi 12 octobre à 17:00.',
        }),
      ]);
    });

    it('should cancel after confirmation and reload the month', () => {
      render();
      editFirstOf(12);

      const cancel = () => element.querySelector<HTMLButtonElement>('.edit-cancel')!;
      cancel().click();
      fixture.detectChanges();
      cancel().click();

      const request = httpTesting.expectOne('/api/occurrences/1');
      expect(request.request.method).toBe('DELETE');
      request.flush(null, { status: 204, statusText: 'No Content' });
      reloadWith(october.slice(1));

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({ level: 'success', message: 'Diffusion annulée.' }),
      ]);
      expect(element.querySelector('app-edit-occurrence-modal')).toBeNull();
      expect(cell(12).querySelectorAll('app-calendar-occurrence-chip')).toHaveLength(1);
    });

    it('should not offer to edit what is already published', () => {
      render();

      openDay(5);

      expect(cell(5).querySelector('.day-panel-edit')).toBeNull();
    });

    it('should stop a repetition after confirmation and reload the month', () => {
      render([
        occurrence(1, '2026-10-12T16:45:00', { seriesId: 3 }),
        occurrence(5, '2026-10-19T16:45:00', { seriesId: 3 }),
      ]);
      openDay(12);

      cell(12).querySelector<HTMLButtonElement>('.day-panel-stop')!.click();
      fixture.detectChanges();
      cell(12).querySelector<HTMLButtonElement>('.day-panel-stop-confirm')!.click();

      const request = httpTesting.expectOne('/api/occurrence-series/3');
      expect(request.request.method).toBe('DELETE');
      request.flush({ id: 3, status: 'STOPPED', upcoming: 0 });
      reloadWith([]);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Répétition arrêtée : ses diffusions à venir sont annulées.',
        }),
      ]);
      expect(element.querySelector('app-calendar-day-panel')).toBeNull();
    });

    it('should explain why a repetition could not be stopped', () => {
      render([occurrence(1, '2026-10-12T16:45:00', { seriesId: 3 })]);
      openDay(12);
      cell(12).querySelector<HTMLButtonElement>('.day-panel-stop')!.click();
      fixture.detectChanges();
      cell(12).querySelector<HTMLButtonElement>('.day-panel-stop-confirm')!.click();

      httpTesting
        .expectOne('/api/occurrence-series/3')
        .flush(
          { message: 'La série 3 est déjà terminée ou arrêtée.' },
          { status: 409, statusText: 'Conflict' },
        );
      reloadWith([]);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'La répétition n’a pas pu être arrêtée. La série 3 est déjà terminée ou arrêtée.',
        }),
      ]);
    });
  });

  describe('reprise d’une diffusion en échec', () => {
    const REFUSAL = 'Confirmez votre identité (Facebook, code 368, sous-code 4854002)';
    const failed = occurrence(4, '2026-10-08T17:05:00', {
      status: 'FAILED',
      deliveries: [{ id: 40, channel: 'FACEBOOK', status: 'FAILED', errorMessage: REFUSAL }],
    });

    function openRetry(): void {
      render([...october, failed]);
      cell(8).querySelector<HTMLButtonElement>('.month-day')!.click();
      fixture.detectChanges();
      cell(8).querySelector<HTMLButtonElement>('.day-panel-retry')!.click();
      fixture.detectChanges();
    }

    function submit(): void {
      element.querySelector<HTMLButtonElement>('app-retry-occurrence-modal .primary')!.click();
      fixture.detectChanges();
    }

    it('should open the retry modal on the day a failed occurrence is dropped', () => {
      render([...october, failed]);

      drop(cell(14), 4);
      fixture.detectChanges();

      httpTesting.expectNone('/api/occurrences/4/retry');
      expect(element.querySelector('.retry-reason')?.textContent).toContain(REFUSAL);
      expect(element.querySelector<HTMLInputElement>('#retry-date')?.value).toBe('2026-10-14');

      submit();

      const request = httpTesting.expectOne('/api/occurrences/4/retry');
      expect(request.request.body).toEqual({ date: '2026-10-14', time: null });
      request.flush(occurrence(4, '2026-10-14T18:30:00'));
      reloadWith(october);

      expect(element.querySelector('app-retry-occurrence-modal')).toBeNull();
    });

    it('should propose today again when the retry is opened from the day panel after a drop', () => {
      render([...october, failed]);
      drop(cell(14), 4);
      fixture.detectChanges();
      element.querySelector<HTMLButtonElement>('app-retry-occurrence-modal .secondary')!.click();
      fixture.detectChanges();

      cell(8).querySelector<HTMLButtonElement>('.month-day')!.click();
      fixture.detectChanges();
      cell(8).querySelector<HTMLButtonElement>('.day-panel-retry')!.click();
      fixture.detectChanges();

      expect(element.querySelector<HTMLInputElement>('#retry-date')?.value).toBe('2026-10-10');
    });

    it('should hand over to the retry modal, reason included', () => {
      openRetry();

      expect(element.querySelector('app-calendar-day-panel')).toBeNull();
      expect(element.querySelector('.retry-reason')?.textContent).toContain(REFUSAL);
    });

    it('should retry today by default, then reload the month', () => {
      openRetry();

      submit();

      const request = httpTesting.expectOne('/api/occurrences/4/retry');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ date: '2026-10-10', time: null });
      request.flush(occurrence(4, '2026-10-10T18:30:00'));
      reloadWith(october);

      expect(element.querySelector('app-retry-occurrence-modal')).toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'success',
          message: 'Diffusion reprise : elle partira le samedi 10 octobre à 18:30.',
        }),
      ]);
    });

    /** Fenêtre du jour close : il suffit de choisir un autre jour, la modale reste ouverte. */
    it('should keep the modal open when the day cannot take it', () => {
      openRetry();

      submit();
      httpTesting
        .expectOne('/api/occurrences/4/retry')
        .flush(
          { message: 'Plus aucune publication possible le 2026-10-10.', code: 400 },
          { status: 400, statusText: 'Bad Request' },
        );
      fixture.detectChanges();

      expect(element.querySelector('app-retry-occurrence-modal')).not.toBeNull();
      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message:
            'La diffusion n’a pas pu être reprise. Plus aucune publication possible le 2026-10-10.',
        }),
      ]);
    });

    it('should close and reload when the occurrence is no longer in failure', () => {
      openRetry();

      submit();
      httpTesting
        .expectOne('/api/occurrences/4/retry')
        .flush(
          { message: 'La diffusion 4 n’est pas en échec.', code: 409 },
          { status: 409, statusText: 'Conflict' },
        );
      reloadWith(october);

      expect(element.querySelector('app-retry-occurrence-modal')).toBeNull();
    });
  });

  describe('arrivée depuis le tableau de bord', () => {
    const failedDecember = occurrence(7, '2026-12-03T18:00:00', {
      status: 'FAILED',
      deliveries: [{ id: 70, channel: 'FACEBOOK', status: 'FAILED', errorMessage: 'Jeton expiré' }],
    });
    const failedOctober = occurrence(4, '2026-10-08T17:05:00', {
      status: 'FAILED',
      deliveries: [{ id: 40, channel: 'FACEBOOK', status: 'FAILED', errorMessage: 'Jeton expiré' }],
    });
    const failedOctoberAgain = occurrence(5, '2026-10-08T19:40:00', {
      status: 'FAILED',
      deliveries: [{ id: 50, channel: 'FACEBOOK', status: 'FAILED', errorMessage: 'Jeton expiré' }],
    });

    function withQuery(params: Record<string, string>): void {
      queryParams = params;
    }

    function create(): void {
      fixture = TestBed.createComponent(CalendarPageComponent);
      element = fixture.nativeElement as HTMLElement;
    }

    function filterDays(): string[] {
      return Array.from(element.querySelectorAll('.calendar-filter-day')).map(
        (button) => button.textContent!.replace(/\s+/g, ' ').trim(),
      );
    }

    it('should open the month and the day given by « jour »', () => {
      withQuery({ jour: '2026-11-17' });
      create();
      expectMonth('2026-11-01', '2026-12-01').flush([occurrence(9, '2026-11-17T18:00:00')]);
      fixture.detectChanges();

      expect(element.querySelector('h1')?.textContent).toContain('Novembre 2026');
      expect(element.querySelector('app-calendar-day-panel')).not.toBeNull();
      expect(element.querySelector('app-calendar-day-panel')?.textContent).toContain('Publication 9');
    });

    it('should ignore an invalid « jour »', () => {
      withQuery({ jour: '2026-02-31' });
      render();

      expect(element.querySelector('h1')?.textContent).toContain('Octobre 2026');
      expect(element.querySelector('app-calendar-day-panel')).toBeNull();
    });

    it('should open the failure filter on the month of the latest failure', () => {
      withQuery({ filtre: 'echecs' });
      create();
      httpTesting.expectOne('/api/occurrences/failed').flush([failedDecember, failedOctoberAgain, failedOctober]);
      expectMonth('2026-12-01', '2027-01-01').flush([failedDecember, occurrence(8, '2026-12-03T10:00:00')]);
      fixture.detectChanges();

      expect(element.querySelector('h1')?.textContent).toContain('Décembre 2026');
      expect(element.querySelector('.calendar-filter-count')?.textContent?.trim()).toBe('3');
      expect(filterDays()).toEqual(['jeu. 3 déc. 2026', 'jeu. 8 oct. 2026 × 2']);
      // Seules les diffusions en échec restent dans la grille.
      expect(element.querySelectorAll('app-calendar-occurrence-chip')).toHaveLength(1);
    });

    it('should jump to a failure day from the filter', () => {
      withQuery({ filtre: 'echecs' });
      create();
      httpTesting.expectOne('/api/occurrences/failed').flush([failedDecember, failedOctober]);
      expectMonth('2026-12-01', '2027-01-01').flush([failedDecember]);
      fixture.detectChanges();

      element.querySelectorAll<HTMLButtonElement>('.calendar-filter-day')[1].click();
      fixture.detectChanges();
      reloadWith([...october, failedOctober]);

      expect(element.querySelector('h1')?.textContent).toContain('Octobre 2026');
      expect(element.querySelector('.calendar-filter-day-active')?.textContent).toContain('8 oct.');
      expect(element.querySelector('app-calendar-day-panel .day-panel-retry')).not.toBeNull();
    });

    it('should say when nothing has failed', () => {
      withQuery({ filtre: 'echecs' });
      create();
      httpTesting.expectOne('/api/occurrences/failed').flush([]);
      reloadWith(october);

      expect(element.querySelector('.calendar-filter-empty')?.textContent).toContain('Aucune diffusion en échec');
      expect(element.querySelectorAll('app-calendar-occurrence-chip')).toHaveLength(0);
    });

    it('should show everything again and drop the filter from the URL', () => {
      withQuery({ filtre: 'echecs' });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      create();
      httpTesting.expectOne('/api/occurrences/failed').flush([failedOctober]);
      reloadWith([...october, failedOctober]);

      element.querySelector<HTMLButtonElement>('.calendar-filter-clear')!.click();
      fixture.detectChanges();

      expect(element.querySelector('.calendar-filter')).toBeNull();
      expect(element.querySelectorAll('app-calendar-occurrence-chip')).toHaveLength(4);
      expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { filtre: null } }));
    });

    it('should refresh the failure list after a retry', () => {
      withQuery({ filtre: 'echecs', jour: '2026-10-08' });
      create();
      expectMonth('2026-10-01', '2026-11-01').flush([...october, failedOctober]);
      httpTesting.expectOne('/api/occurrences/failed').flush([failedOctober]);
      fixture.detectChanges();

      element.querySelector<HTMLButtonElement>('.day-panel-retry')!.click();
      fixture.detectChanges();
      element.querySelector<HTMLButtonElement>('app-retry-occurrence-modal .primary')!.click();
      fixture.detectChanges();
      httpTesting.expectOne('/api/occurrences/4/retry').flush(occurrence(4, '2026-10-10T18:30:00'));
      reloadWith(october);
      httpTesting.expectOne('/api/occurrences/failed').flush([]);
      fixture.detectChanges();

      expect(element.querySelector('.calendar-filter-empty')).not.toBeNull();
    });

    it('should warn when the failure list cannot be loaded', () => {
      withQuery({ filtre: 'echecs' });
      create();
      httpTesting
        .expectOne('/api/occurrences/failed')
        .flush(null, { status: 500, statusText: 'Server Error' });
      reloadWith(october);

      expect(notifications.notifications()).toEqual([
        expect.objectContaining({
          level: 'error',
          message: 'La liste des diffusions en échec n’a pas pu être chargée.',
        }),
      ]);
    });
  });
});
