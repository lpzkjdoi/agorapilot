import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TestBed } from '@angular/core/testing';
import { LocalEvent } from '../../event.model';
import { localEvent } from '../../event.testing';
import { EventPickerComponent } from './event-picker.component';

registerLocaleData(localeFr, 'fr-FR');

describe('EventPickerComponent', () => {
  function render(events: LocalEvent[], selectedIds: number[] = []) {
    const fixture = TestBed.createComponent(EventPickerComponent);
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('selectedIds', selectedIds);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const options = () => Array.from(compiled.querySelectorAll('label'))
      .map((label) => label.textContent!.replace(/\s+/g, ' ').trim());
    const toggle = (index: number) => {
      compiled.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[index].click();
      fixture.detectChanges();
    };
    return { fixture, compiled, options, toggle };
  }

  const market = localEvent({ id: 2, title: 'Marché', location: 'Place', startsAt: '2027-01-10T08:00:00' });
  const old = localEvent({ id: 3, title: 'Vœux', startsAt: '2026-01-10T18:00:00', past: true });
  const canceled = localEvent({ id: 4, title: 'Bal', startsAt: '2027-02-01T20:00:00', canceled: true });

  it('should offer the upcoming events, the next one first', () => {
    expect(render([localEvent(), market, old, canceled]).options()).toEqual([
      'Marché dimanche 10 janvier 2027 à 08:00',
      'Concert samedi 16 janvier 2027 à 20:00',
    ]);
  });

  it('should keep the events already chosen, past or canceled since, even once unchecked', () => {
    const { fixture, options, toggle } = render([market, old, canceled], [3, 4]);
    expect(options()).toEqual([
      'Vœux samedi 10 janvier 2026 à 18:00 · passé',
      'Marché dimanche 10 janvier 2027 à 08:00',
      'Bal lundi 1 février 2027 à 20:00 · annulé',
    ]);

    toggle(0);

    expect(fixture.componentInstance.selectedIds()).toEqual([4]);
    expect(options().length).toBe(3);
  });

  it('should choose several events', () => {
    const { fixture, toggle } = render([localEvent(), market]);

    toggle(0);
    toggle(1);

    expect(fixture.componentInstance.selectedIds()).toEqual([2, 1]);
  });

  it('should say where to create events when there is none to come', () => {
    const { compiled } = render([old]);

    expect(compiled.textContent).toContain('Aucun événement à venir');
    expect(compiled.querySelector('input')).toBeNull();
  });

  it('should offer a search in a long list, without hiding what is checked', () => {
    const many = Array.from({ length: 7 }, (_, i) => localEvent({ id: 10 + i, title: `Concert ${ i }` }));
    expect(render(many.slice(1)).compiled.querySelector('[type="search"]')).toBeNull();
    const { fixture, compiled, options } = render([...many, market], [10]);
    const search = compiled.querySelector<HTMLInputElement>('[type="search"]')!;

    search.value = 'place';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(options().map((option) => option.split(' ')[0])).toEqual(['Marché', 'Concert']);

    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    search.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
  });
});
