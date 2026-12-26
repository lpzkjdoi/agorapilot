import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TestBed } from '@angular/core/testing';
import { EventAction, LocalEvent } from '../../event.model';
import { localEvent } from '../../event.testing';
import { EventCardComponent } from './event-card.component';

registerLocaleData(localeFr, 'fr-FR');

describe('EventCardComponent', () => {
  function render(event: LocalEvent = localEvent(), canWrite = true, busy = false) {
    const fixture = TestBed.createComponent(EventCardComponent);
    fixture.componentRef.setInput('event', event);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.componentRef.setInput('busy', busy);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const actions: EventAction[] = [];
    fixture.componentInstance.action.subscribe((action) => actions.push(action));
    const labels = () => Array.from(compiled.querySelectorAll('button')).map((b) => b.textContent!.trim());
    const click = (label: string) => {
      Array.from(compiled.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!.click();
      fixture.detectChanges();
    };
    return { fixture, compiled, actions, labels, click };
  }

  it('should show when and where the event takes place', () => {
    const { compiled } = render(localEvent({ location: 'Église', description: 'Chorale' }));

    expect(compiled.querySelector('h2')?.textContent).toBe('Concert');
    expect(compiled.querySelector('.event-card-day')?.textContent).toBe('16');
    expect(compiled.querySelector('.event-card-period')?.textContent).toBe('samedi 16 janvier 2027 à 20:00');
    expect(compiled.querySelector('.event-card-location')?.textContent).toContain('Église');
    expect(compiled.querySelector('.event-card-description')?.textContent).toBe('Chorale');
    expect(compiled.querySelector('.campaign-badge')).toBeNull();
  });

  it('should leave out the location and description when there is none', () => {
    const { compiled } = render();

    expect(compiled.querySelector('.event-card-location')).toBeNull();
    expect(compiled.querySelector('.event-card-description')).toBeNull();
  });

  it('should be read-only without the right to write', () => {
    expect(render(localEvent(), false).labels()).toEqual([]);
  });

  it('should ask for the edition and the duplication', () => {
    const { fixture, click } = render();
    const edit = vi.fn();
    const duplicate = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);
    fixture.componentInstance.duplicate.subscribe(duplicate);

    click('Modifier');
    click('Dupliquer');

    expect(edit).toHaveBeenCalledTimes(1);
    expect(duplicate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Annuler l’événement', 'Confirmer l’annulation', 'cancel'],
    ['Supprimer', 'Confirmer la suppression', 'archive'],
  ])('should confirm « %s » before acting', (label, confirmation, action) => {
    const { compiled, actions, click } = render();

    click(label);
    expect(compiled.querySelector('[role="alert"]')).not.toBeNull();
    click('Retour');
    expect(actions).toEqual([]);

    click(label);
    click(confirmation);
    expect(actions).toEqual([action]);
    expect(compiled.querySelector('[role="alert"]')).toBeNull();
  });

  it('should mark a canceled event and restore it at once', () => {
    const { compiled, labels, actions, click } = render(localEvent({ canceled: true }));

    expect(compiled.querySelector('.campaign-badge')?.textContent).toBe('Annulé');
    expect(labels()).not.toContain('Annuler l’événement');
    click('Rétablir');
    expect(actions).toEqual(['restore']);
  });

  it('should disable its buttons while an action is in flight', () => {
    const { compiled } = render(localEvent(), true, true);

    expect(Array.from(compiled.querySelectorAll('button')).every((b) => b.disabled)).toBe(true);
  });

  it('should warn about the diffusions left before canceling or deleting', () => {
    const { compiled, click } = render(localEvent({ scheduledOccurrences: 2 }));
    expect(compiled.querySelector('.event-warning')).toBeNull();

    click('Annuler l’événement');
    expect(compiled.querySelector('.event-warning')?.textContent)
      .toContain('2 diffusions programmées l’annoncent et partiront quand même');
    click('Retour');
    expect(compiled.querySelector('.event-warning')).toBeNull();
  });

  it('should keep warning as long as a canceled event has diffusions left', () => {
    expect(render(localEvent({ canceled: true, scheduledOccurrences: 1 }), false).compiled.querySelector('.event-warning')?.textContent)
      .toContain('Une diffusion programmée l’annonce et partira quand même');
    expect(render(localEvent({ canceled: true })).compiled.querySelector('.event-warning')).toBeNull();
  });
});
