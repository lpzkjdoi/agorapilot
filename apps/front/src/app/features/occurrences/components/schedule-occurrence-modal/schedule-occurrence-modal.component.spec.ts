import { localEvent } from '../../../events/event.testing';
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Publication } from '../../../publications/publication.model';
import { MAX_SLOTS, ScheduleOccurrenceModalComponent } from './schedule-occurrence-modal.component';

const publication: Publication = {
  id: 7,
  content: 'Marché de Noël samedi sur la place',
  status: 'VERIFIED',
  medias: [],
  campaign: null,
};

describe('ScheduleOccurrenceModalComponent', () => {
  let fixture: ComponentFixture<ScheduleOccurrenceModalComponent>;
  let component: ScheduleOccurrenceModalComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScheduleOccurrenceModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ScheduleOccurrenceModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('publication', publication);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  it('should recall which publication is being scheduled', () => {
    expect(element.querySelector('.schedule-publication')?.textContent).toContain('Marché de Noël');
  });

  it('should submit a day without time, leaving the time to the back', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.slots.at(0).controls.date.setValue('2026-10-03');
    component.onSubmit();

    expect(submitted).toHaveBeenCalledWith({ slots: [{ date: '2026-10-03', time: '' }], channels: ['FACEBOOK'] });
  });

  it('should submit a precise time when one is entered', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.slots.at(0).setValue({ date: '2026-10-03', time: '17:45' });
    component.onSubmit();

    expect(submitted).toHaveBeenCalledWith({ slots: [{ date: '2026-10-03', time: '17:45' }], channels: ['FACEBOOK'] });
  });

  it('should add dates and submit them in calendar order', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    element.querySelector<HTMLButtonElement>('.schedule-add')!.click();
    element.querySelector<HTMLButtonElement>('.schedule-add')!.click();
    fixture.detectChanges();

    expect(element.querySelectorAll('.schedule-when').length).toBe(3);

    component.slots.at(0).setValue({ date: '2027-02-05', time: '' });
    component.slots.at(1).setValue({ date: '2026-11-11', time: '' });
    component.slots.at(2).setValue({ date: '2026-12-04', time: '17:45' });
    component.onSubmit();

    expect(submitted).toHaveBeenCalledWith({
      slots: [
        { date: '2026-11-11', time: '' },
        { date: '2026-12-04', time: '17:45' },
        { date: '2027-02-05', time: '' },
      ],
      channels: ['FACEBOOK'],
    });
  });

  it('should remove a date, but never the last one', () => {
    expect(element.querySelector('.schedule-remove')).toBeNull();

    element.querySelector<HTMLButtonElement>('.schedule-add')!.click();
    fixture.detectChanges();
    component.slots.at(1).controls.date.setValue('2026-12-04');
    element.querySelectorAll<HTMLButtonElement>('.schedule-remove')[0].click();
    fixture.detectChanges();

    expect(component.slots.length).toBe(1);
    expect(component.slots.at(0).controls.date.value).toBe('2026-12-04');
    expect(element.querySelector('.schedule-remove')).toBeNull();

    component.removeSlot(0);
    expect(component.slots.length).toBe(1);
  });

  it('should refuse the same date twice, and say so', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.addSlot();
    component.slots.at(0).setValue({ date: '2026-11-11', time: '' });
    component.slots.at(1).setValue({ date: '2026-11-11', time: '' });
    component.onSubmit();
    fixture.detectChanges();

    expect(submitted).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Une même date figure deux fois');

    // Le même jour, à une heure fixée, est une autre diffusion.
    component.slots.at(1).controls.time.setValue('17:45');
    component.onSubmit();

    expect(submitted).toHaveBeenCalled();
  });

  it('should stop offering new dates at the cap of the back', () => {
    for (let i = 1; i < MAX_SLOTS; i++) {
      element.querySelector<HTMLButtonElement>('.schedule-add')!.click();
      fixture.detectChanges();
    }

    component.addSlot();

    expect(component.slots.length).toBe(MAX_SLOTS);
    expect(element.querySelector('.schedule-add')).toBeNull();
  });

  it('should refuse to submit without a day, and say so', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.onSubmit();
    fixture.detectChanges();

    expect(submitted).not.toHaveBeenCalled();
    expect(element.querySelector('.schedule-error')?.textContent).toContain('Choisissez un jour');
  });

  it('should refuse to submit without any channel', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.slots.at(0).controls.date.setValue('2026-10-03');
    component.form.controls.facebook.setValue(false);
    component.onSubmit();
    fixture.detectChanges();

    expect(submitted).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Choisissez au moins un canal');
  });

  it('should offer Intramuros as a disabled, upcoming channel', () => {
    const soon = element.querySelector<HTMLInputElement>('.schedule-channel-soon input');

    expect(soon?.disabled).toBe(true);
  });

  it('should not allow picking a past day', () => {
    const date = element.querySelector<HTMLInputElement>('#schedule-date-0');

    expect(date?.min).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('should ignore a second submit while the first one is in flight', () => {
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);
    fixture.componentRef.setInput('saving', true);

    component.slots.at(0).controls.date.setValue('2026-10-03');
    component.onSubmit();

    expect(submitted).not.toHaveBeenCalled();
  });

  it('should close on Escape and on the backdrop', () => {
    const closed = vi.fn();
    component.closed.subscribe(closed);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    element.querySelector<HTMLButtonElement>('.modal-backdrop')?.click();

    expect(closed).toHaveBeenCalledTimes(2);
  });

  describe('répétition', () => {
    function repeatMode(): void {
      element.querySelector<HTMLButtonElement>('.schedule-mode-repeat')!.click();
      fixture.detectChanges();
    }

    it('should switch to the repeat fields and back', () => {
      repeatMode();
      expect(element.querySelector('app-repeat-fields')).not.toBeNull();
      expect(element.querySelector('.schedule-slots')).toBeNull();
      expect(element.querySelector('.primary')?.textContent).toContain('Programmer la répétition');

      element.querySelector<HTMLButtonElement>('.schedule-mode-dates')!.click();
      fixture.detectChanges();
      expect(element.querySelector('.schedule-slots')).not.toBeNull();
    });

    it('should emit the rule, the start, the time and a summary', () => {
      const repeated = vi.fn();
      const submitted = vi.fn();
      component.repeatSubmitted.subscribe(repeated);
      component.submitted.subscribe(submitted);
      repeatMode();

      component.repeat.patchValue({ startDate: '2026-11-23', time: '18:00', preset: 'BIWEEKLY', endKind: 'count', count: 6 });
      component.onSubmit();

      expect(submitted).not.toHaveBeenCalled();
      expect(repeated).toHaveBeenCalledWith({
        startDate: '2026-11-23',
        time: '18:00',
        rule: 'FREQ=WEEKLY;INTERVAL=2;COUNT=6',
        channels: ['FACEBOOK'],
        summary: 'Toutes les 2 semaines, à partir du 23/11/2026, à 18:00, 6 fois.',
      });
    });

    it('should not emit without a start day, nor with an end before the start', () => {
      const repeated = vi.fn();
      component.repeatSubmitted.subscribe(repeated);
      repeatMode();

      component.onSubmit();
      component.repeat.patchValue({ startDate: '2026-11-23', endKind: 'until', until: '2026-11-01' });
      component.onSubmit();
      fixture.detectChanges();

      expect(repeated).not.toHaveBeenCalled();
      expect(element.textContent).toContain('La fin doit suivre le jour de départ.');
    });

    it('should propose the end of the campaign as end of the repetition', () => {
      const modal = TestBed.createComponent(ScheduleOccurrenceModalComponent);
      modal.componentRef.setInput('publication', publication);
      modal.componentRef.setInput('campaignEnd', '2099-03-31');
      modal.detectChanges();

      expect(modal.componentInstance.repeat.getRawValue()).toEqual(expect.objectContaining({ endKind: 'until', until: '2099-03-31' }));
    });

    it('should not propose a campaign end already past', () => {
      const modal = TestBed.createComponent(ScheduleOccurrenceModalComponent);
      modal.componentRef.setInput('publication', publication);
      modal.componentRef.setInput('campaignEnd', '2000-01-01');
      modal.detectChanges();

      expect(modal.componentInstance.repeat.controls.endKind.value).toBe('never');
    });
  });

  describe('avertissements sur les événements annoncés', () => {
    const warnings = () => {
      // Les valeurs sont posées par le code : sans saisie réelle, la vue ne se sait pas à relire.
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
      fixture.detectChanges();
      return Array.from(element.querySelectorAll('.event-warning')).map((p) => p.textContent!.trim());
    };

    beforeEach(() => fixture.componentRef.setInput('publication', { ...publication, events: [localEvent()] }));

    it('should point at the dates that come after the event', () => {
      expect(warnings()).toEqual([]);

      component.slots.at(0).setValue({ date: '2027-01-15', time: '' });
      component.addSlot();
      component.slots.at(1).setValue({ date: '2027-01-17', time: '' });

      expect(warnings()).toEqual(['⚠ « Concert » sera déjà terminé le 17/01/2027.']);
    });

    it('should warn when a repetition outlives the event', () => {
      element.querySelector<HTMLButtonElement>('.schedule-mode-repeat')!.click();
      expect(warnings()).toEqual([]);

      component.repeat.patchValue({ startDate: '2027-01-02' });
      expect(warnings()).toEqual(['⚠ La répétition continuera après « Concert ».']);

      component.repeat.patchValue({ endKind: 'until', until: '2027-01-16' });
      expect(warnings()).toEqual([]);

      component.repeat.patchValue({ startDate: '2027-01-20', until: '2027-02-20' });
      expect(warnings()).toEqual(['⚠ « Concert » sera déjà terminé le 20/01/2027.']);
    });
  });
});
