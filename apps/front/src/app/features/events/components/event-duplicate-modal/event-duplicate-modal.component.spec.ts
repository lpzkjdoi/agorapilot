import { TestBed } from '@angular/core/testing';
import { LocalEvent } from '../../event.model';
import { localEvent } from '../../event.testing';
import { EventDuplicateModalComponent } from './event-duplicate-modal.component';

describe('EventDuplicateModalComponent', () => {
  function render(event: LocalEvent = localEvent(), saving = false) {
    const fixture = TestBed.createComponent(EventDuplicateModalComponent);
    fixture.componentRef.setInput('event', event);
    fixture.componentRef.setInput('saving', saving);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const submitted: string[] = [];
    fixture.componentInstance.submitted.subscribe((startsAt) => submitted.push(startsAt));
    const fill = (id: string, value: string) => {
      const input = compiled.querySelector<HTMLInputElement>(`#event-duplicate-${ id }`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () => {
      compiled.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    return { fixture, compiled, submitted, fill, submit };
  }

  it('should propose the same time one week later', () => {
    const { submitted, submit } = render();

    submit();

    expect(submitted).toEqual(['2027-01-23T20:00:00']);
  });

  it('should send the chosen date and time', () => {
    const { submitted, fill, submit } = render();

    fill('date', '2027-02-06');
    fill('time', '18:30');
    submit();

    expect(submitted).toEqual(['2027-02-06T18:30:00']);
  });

  it('should ask for a date only when the event lasts all day', () => {
    const { compiled, submitted, submit } = render(localEvent({ allDay: true, startsAt: '2027-01-16T00:00:00' }));

    expect(compiled.querySelector('#event-duplicate-time')).toBeNull();
    submit();

    expect(submitted).toEqual(['2027-01-23T00:00:00']);
  });

  it('should refuse an empty date', () => {
    const { compiled, submitted, fill, submit } = render();

    fill('date', '');
    submit();

    expect(submitted).toEqual([]);
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('obligatoires');
  });

  it('should ignore a second submission while saving', () => {
    const { submitted, submit } = render(localEvent(), true);

    submit();

    expect(submitted).toEqual([]);
  });

  it('should close on Escape', () => {
    const { fixture } = render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
