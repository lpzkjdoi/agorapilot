import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSignedInAs, signInAs } from '../../../../core/auth/auth.testing';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { LocalEvent } from '../../event.model';
import { localEvent } from '../../event.testing';
import { EventsPageComponent } from './events-page.component';

registerLocaleData(localeFr, 'fr-FR');

const MARKET = localEvent({ id: 2, title: 'Marché', location: 'Place', startsAt: '2027-01-10T08:00:00' });
const OLD = localEvent({ id: 3, title: 'Vœux', startsAt: '2026-01-10T18:00:00', past: true });
const OLDER = localEvent({ id: 4, title: 'Fête', startsAt: '2025-06-21T18:00:00', past: true });

describe('EventsPageComponent', () => {
  let fixture: ComponentFixture<EventsPageComponent>;
  let compiled: HTMLElement;
  let httpTesting: HttpTestingController;
  let notifications: NotificationService;

  function render(events: LocalEvent[] = [localEvent(), MARKET, OLDER, OLD]): void {
    fixture = TestBed.createComponent(EventsPageComponent);
    fixture.detectChanges();
    httpTesting.expectOne('/api/events').flush(events);
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  }

  const titles = () => Array.from(compiled.querySelectorAll('app-event-card h2')).map((h) => h.textContent);
  const tabs = () => Array.from(compiled.querySelectorAll('.events-tab')).map((t) => t.textContent!.trim());

  function click(label: string, within: Element = compiled): void {
    Array.from(within.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!.click();
    fixture.detectChanges();
  }

  function card(title: string): Element {
    return Array.from(compiled.querySelectorAll('app-event-card'))
                .find((c) => c.querySelector('h2')!.textContent === title)!;
  }

  function search(text: string): void {
    const input = compiled.querySelector<HTMLInputElement>('.events-search')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    compiled.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function expectNotified(level: string, message: string): void {
    expect(notifications.notifications()).toEqual([expect.objectContaining({ level, message })]);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventsPageComponent],
      providers: [provideSignedInAs(), provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
  });

  afterEach(() => httpTesting.verify());

  it('should list the upcoming events, the next one first, then the past ones, the latest first', () => {
    render();

    expect(tabs()).toEqual(['À venir (2)', 'Passés (2)']);
    expect(titles()).toEqual(['Marché', 'Concert']);

    click('Passés (2)');
    expect(titles()).toEqual(['Vœux', 'Fête']);
  });

  it('should search by title and location', () => {
    render();

    search('place');
    expect(titles()).toEqual(['Marché']);

    search('inconnu');
    expect(compiled.querySelector('.events-placeholder')?.textContent).toContain('recherche');
  });

  it('should say when there is nothing in a tab', () => {
    render([]);

    expect(compiled.querySelector('.events-placeholder')?.textContent).toBe('Aucun événement à venir');
    click('Passés (0)');
    expect(compiled.querySelector('.events-placeholder')?.textContent).toBe('Aucun événement passé');
  });

  it('should show a loader, then report a loading failure', () => {
    fixture = TestBed.createComponent(EventsPageComponent);
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-loader')).not.toBeNull();

    httpTesting.expectOne('/api/events').flush('boom', { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect(compiled.querySelector('.events-error')?.textContent).toContain('n’ont pas pu être chargés');
    expect(compiled.querySelector('.events-create')).toBeNull();
  });

  it('should be read-only without the right to write', () => {
    signInAs(['events:read']);
    render();

    expect(compiled.querySelector('.events-create')).toBeNull();
    expect(compiled.querySelector('app-event-card button')).toBeNull();
  });

  it('should create an event and show it, whatever the tab and search', () => {
    render();
    click('Passés (2)');
    search('fête');
    click('Créer un événement');
    const form = fixture.debugElement.query((d) => d.name === 'app-event-form-modal').componentInstance.form;
    form.patchValue({ title: 'Brocante', startDate: '2027-05-01', startTime: '08:00' });
    submit();

    const req = httpTesting.expectOne({ method: 'POST', url: '/api/events' });
    expect(req.request.body).toMatchObject({ title: 'Brocante', startsAt: '2027-05-01T08:00:00' });
    req.flush(localEvent({ id: 9, title: 'Brocante', startsAt: '2027-05-01T08:00:00' }));
    fixture.detectChanges();

    expect(titles()).toEqual(['Marché', 'Concert', 'Brocante']);
    expect(compiled.querySelector<HTMLInputElement>('.events-search')!.value).toBe('');
    expect(compiled.querySelector('app-event-form-modal')).toBeNull();
    expectNotified('success', 'Événement créé.');
  });

  it('should keep the form open when saving fails, with the reason', () => {
    render();
    click('Modifier', card('Concert'));
    submit();

    httpTesting.expectOne({ method: 'PUT', url: '/api/events/1' })
               .flush({ message: 'Événement 1 introuvable' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(compiled.querySelector('app-event-form-modal')).not.toBeNull();
    expectNotified('error', 'L’événement n’a pas pu être modifié. Événement 1 introuvable');
  });

  it('should replace an edited event', () => {
    render();
    click('Modifier', card('Concert'));
    submit();
    httpTesting.expectOne({ method: 'PUT', url: '/api/events/1' }).flush(localEvent({ title: 'Récital' }));
    fixture.detectChanges();

    expect(titles()).toEqual(['Marché', 'Récital']);
    expectNotified('success', 'Événement modifié.');
  });

  it('should duplicate an event one week later by default', () => {
    render();
    click('Dupliquer', card('Marché'));
    submit();

    const req = httpTesting.expectOne({ method: 'POST', url: '/api/events/2/duplication' });
    expect(req.request.body).toEqual({ startsAt: '2027-01-17T08:00:00' });
    req.flush({ ...MARKET, id: 9, startsAt: '2027-01-17T08:00:00' });
    fixture.detectChanges();

    expect(titles()).toEqual(['Marché', 'Concert', 'Marché']);
    expect(compiled.querySelector('app-event-duplicate-modal')).toBeNull();
    expectNotified('success', 'Événement dupliqué.');
  });

  it('should cancel an event, then restore it', () => {
    render();
    click('Annuler l’événement', card('Concert'));
    click('Confirmer l’annulation', card('Concert'));
    httpTesting.expectOne({ method: 'POST', url: '/api/events/1/cancellation' }).flush(localEvent({ canceled: true }));
    fixture.detectChanges();
    expect(card('Concert').textContent).toContain('Annulé');

    click('Rétablir', card('Concert'));
    httpTesting.expectOne({ method: 'DELETE', url: '/api/events/1/cancellation' }).flush(localEvent());
    fixture.detectChanges();
    expect(card('Concert').textContent).not.toContain('Annulé');
  });

  it('should remove a deleted event', () => {
    render();
    click('Supprimer', card('Concert'));
    click('Confirmer la suppression', card('Concert'));
    httpTesting.expectOne({ method: 'DELETE', url: '/api/events/1' }).flush(null);
    fixture.detectChanges();

    expect(titles()).toEqual(['Marché']);
    expectNotified('success', 'Événement supprimé.');
  });

  it('should report a refused action and free the buttons', () => {
    render();
    click('Annuler l’événement', card('Concert'));
    click('Confirmer l’annulation', card('Concert'));
    httpTesting.expectOne({ method: 'POST', url: '/api/events/1/cancellation' })
               .flush({ message: 'L’événement 1 est déjà annulé' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expectNotified('error', 'L’événement n’a pas pu être annulé. L’événement 1 est déjà annulé');
    expect(card('Concert').querySelector('button')!.disabled).toBe(false);
  });
});
