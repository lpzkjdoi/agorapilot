import { TestBed } from '@angular/core/testing';
import { LocalEvent, LocalEventRequest } from '../../event.model';
import { localEvent } from '../../event.testing';
import { EventFormModalComponent } from './event-form-modal.component';

describe('EventFormModalComponent', () => {
  function render(event: LocalEvent | null = null, saving = false) {
    const fixture = TestBed.createComponent(EventFormModalComponent);
    fixture.componentRef.setInput('event', event);
    fixture.componentRef.setInput('saving', saving);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const submitted: LocalEventRequest[] = [];
    fixture.componentInstance.submitted.subscribe((request) => submitted.push(request));
    const field = (id: string) => compiled.querySelector<HTMLInputElement>(`#event-${ id }`);
    const fill = (id: string, value: string) => {
      field(id)!.value = value;
      field(id)!.dispatchEvent(new Event('input'));
    };
    const submit = () => {
      compiled.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    const errors = () => Array.from(compiled.querySelectorAll('.event-form-error')).map((e) => e.textContent!.trim());
    return { fixture, compiled, submitted, field, fill, submit, errors };
  }

  it('should create an event from a title and a start', () => {
    const { compiled, submitted, fill, submit } = render();
    expect(compiled.querySelector('h2')?.textContent).toBe('Créer un événement');

    fill('title', 'Concert');
    fill('start-date', '2027-01-16');
    fill('start-time', '20:00');
    submit();

    expect(submitted).toEqual([{
      title: 'Concert', description: null, location: null, startsAt: '2027-01-16T20:00:00', endsAt: null, allDay: false,
    }]);
  });

  it('should show no error before the user has a chance to type', () => {
    expect(render().errors()).toEqual([]);
  });

  it('should ask for the title and the start', () => {
    const { submitted, fill, submit, errors } = render();

    fill('title', '   ');
    submit();

    expect(submitted).toEqual([]);
    expect(errors()).toEqual([
      'Le titre est obligatoire (255 caractères maximum).',
      'La date et l’heure de début sont obligatoires.',
    ]);
  });

  it('should drop the hours of an event lasting all day', () => {
    const { fixture, submitted, field, fill, submit } = render();
    fill('title', 'Fête');
    fill('start-date', '2027-01-16');
    fill('end-date', '2027-01-17');

    field('all-day')!.click();
    fixture.detectChanges();
    expect(field('start-time')).toBeNull();
    expect(field('end-time')).toBeNull();
    submit();

    expect(submitted[0]).toMatchObject({
      allDay: true, startsAt: '2027-01-16T00:00:00', endsAt: '2027-01-17T00:00:00',
    });
  });

  it('should refuse an end before the start, hinting at the next day', () => {
    const { submitted, fill, submit, errors } = render(localEvent());

    fill('end-time', '01:00');
    submit();

    expect(submitted).toEqual([]);
    expect(errors()[0]).toContain('la date du lendemain');
  });

  it('should refuse an end date without its time', () => {
    const { submitted, fill, submit, errors } = render(localEvent());

    fill('end-date', '2027-01-17');
    submit();

    expect(submitted).toEqual([]);
    expect(errors()).toEqual(['Indiquez l’heure de fin, ou effacez la date de fin.']);
  });

  it('should be filled with the event to edit', () => {
    const { compiled, submitted, field, fill, submit } = render(
      localEvent({ location: 'Église', endsAt: '2027-01-16T22:00:00' }));

    expect(compiled.querySelector('h2')?.textContent).toBe('Modifier l’événement');
    expect(field('location')!.value).toBe('Église');
    fill('title', 'Récital');
    submit();

    expect(submitted[0]).toMatchObject({
      title: 'Récital', location: 'Église', startsAt: '2027-01-16T20:00:00', endsAt: '2027-01-16T22:00:00',
    });
  });

  it('should ignore a second submission while saving', () => {
    const { submitted, submit } = render(localEvent(), true);

    submit();

    expect(submitted).toEqual([]);
  });

  it('should close on Escape and on the backdrop', () => {
    const { fixture, compiled } = render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    compiled.querySelector<HTMLButtonElement>('.modal-backdrop')!.click();

    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('should warn when moving an event that diffusions announce', () => {
    const { fixture, compiled, fill } = render(localEvent({ scheduledOccurrences: 2 }));
    const warning = () => {
      fixture.detectChanges();
      return compiled.querySelector('.event-warning')?.textContent;
    };

    fill('title', 'Grand concert');
    expect(warning()).toBeUndefined();
    fill('start-date', '2027-01-23');
    expect(warning()).toContain('2 diffusions programmées annoncent cet événement');
    fill('start-date', '2027-01-16');
    expect(warning()).toBeUndefined();
  });

  it('should not warn when moving an event that no diffusion announces', () => {
    const { fixture, compiled, fill } = render(localEvent());

    fill('start-date', '2027-01-23');
    fixture.detectChanges();

    expect(compiled.querySelector('.event-warning')).toBeNull();
  });
});
