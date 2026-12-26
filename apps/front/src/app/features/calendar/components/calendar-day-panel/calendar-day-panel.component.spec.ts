import { localEvent } from '../../../events/event.testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Occurrence } from '../../../occurrences/occurrence.model';
import { CalendarDayPanelComponent } from './calendar-day-panel.component';

registerLocaleData(localeFr, 'fr-FR');

const NOW = new Date(2026, 9, 1, 12, 0);

function occurrence(overrides: Partial<Occurrence> = {}): Occurrence {
  return {
    id: 12,
    scheduledAt: '2026-10-03T18:30:00',
    pinned: false,
    status: 'SCHEDULED',
    publication: { id: 1, content: 'Marché de Noël samedi', status: 'VERIFIED', medias: [], campaign: null },
    deliveries: [{ id: 100, channel: 'FACEBOOK', status: 'PENDING' }],
    ...overrides,
  };
}

describe('CalendarDayPanelComponent', () => {
  let fixture: ComponentFixture<CalendarDayPanelComponent>;
  let element: HTMLElement;

  function render(occurrences: Occurrence[]): void {
    fixture = TestBed.createComponent(CalendarDayPanelComponent);
    fixture.componentRef.setInput('date', '2026-10-03');
    fixture.componentRef.setInput('occurrences', occurrences);
    fixture.componentRef.setInput('now', NOW);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CalendarDayPanelComponent] }).compileComponents();
  });

  it('should title the day in French and list its occurrences with their badges', () => {
    render([occurrence()]);

    expect(element.querySelector('h3')?.textContent).toContain('samedi 3 octobre 2026');
    expect(element.querySelector('.day-panel-content')?.textContent).toContain('Marché de Noël samedi');
    const badges = Array.from(element.querySelectorAll('.occurrence-badge')).map((badge) => badge.textContent?.trim());
    expect(badges).toEqual(['Facebook', 'Programmée']);
    expect(element.querySelector('.day-panel-time')?.textContent).toContain('18:30 · heure auto');
  });

  it('should tell a pinned time apart', () => {
    render([occurrence({ pinned: true })]);

    expect(element.querySelector('.day-panel-time')?.textContent).toContain('18:30 · heure fixe');
  });

  it('should say when the day is empty', () => {
    render([]);

    expect(element.textContent).toContain('Aucune diffusion ce jour-là.');
  });

  it('should show why an occurrence failed, and offer to retry it rather than edit it', () => {
    render([occurrence({
      status: 'FAILED',
      deliveries: [{ id: 100, channel: 'FACEBOOK', status: 'FAILED', errorMessage: 'Token expired' }],
    })]);

    expect(element.querySelector('.occurrence-badge-failed')?.textContent).toContain('Échec');
    expect(element.querySelector('.day-panel-reason')?.textContent).toContain('Motif : Token expired');
    expect(element.querySelector('.day-panel-edit')?.textContent).toContain('Reprendre');
    expect(element.textContent).not.toContain('Modifier');
  });

  it('should ask to retry a failed occurrence', () => {
    render([occurrence({
      status: 'FAILED',
      deliveries: [{ id: 100, channel: 'FACEBOOK', status: 'FAILED', errorMessage: 'Token expired' }],
    })]);
    const retry = vi.fn();
    const edit = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.componentInstance.edit.subscribe(edit);

    element.querySelector<HTMLButtonElement>('.day-panel-retry')!.click();

    expect(retry).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
    expect(edit).not.toHaveBeenCalled();
  });

  it('should offer nothing for a published occurrence', () => {
    render([occurrence({
      scheduledAt: '2026-09-30T18:30:00',
      status: 'PUBLISHED',
      deliveries: [{ id: 100, channel: 'FACEBOOK', status: 'PUBLISHED' }],
    })]);

    expect(element.querySelector('.day-panel-edit')).toBeNull();
    expect(element.querySelector('.day-panel-note')).toBeNull();
  });

  it('should explain that an imminent occurrence can no longer change', () => {
    render([occurrence({ scheduledAt: '2026-10-01T12:03:00' })]);

    expect(element.querySelector('.day-panel-edit')).toBeNull();
    expect(element.textContent).toContain('elle ne peut plus être modifiée');
  });

  it('should badge a held occurrence « En attente », explain why, and still offer to edit it', () => {
    render([occurrence({ scheduledAt: '2026-10-01T11:30:00', held: true })]);
    const edit = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);

    expect(element.querySelector('.occurrence-badge-held')?.textContent).toBe('En attente');
    expect(element.querySelector('.occurrence-badge-scheduled')).toBeNull();
    expect(element.querySelector('.day-panel-held')?.textContent).toContain('Retenue par la suspension du canal');
    expect(element.querySelector('.day-panel-held')?.textContent).toContain('déplacer ou l’annuler');
    expect(element.textContent).not.toContain('elle ne peut plus être modifiée');

    element.querySelector<HTMLButtonElement>('.day-panel-edit')!.click();

    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
  });

  it('should not offer to move a held occurrence without the right to schedule', () => {
    fixture = TestBed.createComponent(CalendarDayPanelComponent);
    fixture.componentRef.setInput('date', '2026-10-01');
    fixture.componentRef.setInput('occurrences', [occurrence({ scheduledAt: '2026-10-01T11:30:00', held: true })]);
    fixture.componentRef.setInput('now', NOW);
    fixture.componentRef.setInput('canSchedule', false);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.day-panel-held')?.textContent).not.toContain('déplacer');
    expect(element.querySelector('.day-panel-edit')).toBeNull();
  });

  it('should ask to edit a modifiable occurrence', () => {
    render([occurrence()]);
    const edit = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);

    element.querySelector<HTMLButtonElement>('.day-panel-edit')!.click();

    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
  });

  it('should close on Escape and on a click outside', () => {
    render([]);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    element.querySelector<HTMLButtonElement>('.day-panel-backdrop')!.click();

    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('should offer neither « Modifier » nor « Reprendre » without the right to schedule', () => {
    fixture = TestBed.createComponent(CalendarDayPanelComponent);
    fixture.componentRef.setInput('date', '2026-10-03');
    fixture.componentRef.setInput('occurrences', [occurrence(), occurrence({ id: 2, status: 'FAILED' })]);
    fixture.componentRef.setInput('now', NOW);
    fixture.componentRef.setInput('canSchedule', false);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.day-panel-edit')).toHaveLength(0);
  });

  it('should say who scheduled the delivery, when known', () => {
    render([occurrence({ createdBy: 'camille' }), occurrence({ id: 2 })]);

    const times = element.querySelectorAll('.day-panel-time');
    expect(times[0].textContent).toContain('programmée par camille');
    expect(times[1].textContent).not.toContain('programmée par');
  });

  describe('répétition', () => {
    const repeated = () => occurrence({ seriesId: 3 });

    it('should badge an occurrence created by a repetition', () => {
      render([repeated()]);

      expect(element.querySelector('.occurrence-badge-series')?.textContent).toContain('Répétée');
    });

    it('should stop the repetition only after confirming it on the spot', () => {
      render([repeated()]);
      const stop = vi.fn();
      fixture.componentInstance.stopSeries.subscribe(stop);

      element.querySelector<HTMLButtonElement>('.day-panel-stop')!.click();
      fixture.detectChanges();
      expect(stop).not.toHaveBeenCalled();
      expect(element.textContent).toContain('annule toutes ses diffusions à venir');

      element.querySelector<HTMLButtonElement>('.day-panel-stop-keep')!.click();
      fixture.detectChanges();
      expect(element.querySelector('.day-panel-stop-confirm')).toBeNull();

      element.querySelector<HTMLButtonElement>('.day-panel-stop')!.click();
      fixture.detectChanges();
      element.querySelector<HTMLButtonElement>('.day-panel-stop-confirm')!.click();

      expect(stop).toHaveBeenCalledWith(expect.objectContaining({ id: 12, seriesId: 3 }));
    });

    it('should not offer to stop without the right to schedule, nor for a single occurrence', () => {
      fixture = TestBed.createComponent(CalendarDayPanelComponent);
      fixture.componentRef.setInput('date', '2026-10-03');
      fixture.componentRef.setInput('occurrences', [repeated()]);
      fixture.componentRef.setInput('now', NOW);
      fixture.componentRef.setInput('canSchedule', false);
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('.day-panel-stop')).toBeNull();

      render([occurrence()]);
      expect(element.querySelector('.day-panel-stop')).toBeNull();
    });
  });

  it('should warn about a diffusion that comes after its event', () => {
    const publication = { ...occurrence().publication, events: [localEvent({ startsAt: '2026-10-02T20:00:00' })] };

    render([occurrence({ publication })]);
    expect(element.querySelector('.event-warning')?.textContent).toContain('« Concert » sera déjà terminé le 03/10/2026.');

    render([occurrence({ publication, status: 'PUBLISHED' })]);
    expect(element.querySelector('.event-warning')).toBeNull();
  });
});
