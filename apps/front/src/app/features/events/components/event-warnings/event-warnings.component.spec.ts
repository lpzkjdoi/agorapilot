import { TestBed } from '@angular/core/testing';
import { EventWarningsComponent } from './event-warnings.component';

describe('EventWarningsComponent', () => {
  it('should show its messages in a zone that is there beforehand', () => {
    const fixture = TestBed.createComponent(EventWarningsComponent);
    fixture.componentRef.setInput('messages', []);
    fixture.detectChanges();
    const zone = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]')!;
    expect(zone.querySelector('.event-warning')).toBeNull();

    fixture.componentRef.setInput('messages', ['« Concert » est annulé.', '« Bal » est annulé.']);
    fixture.detectChanges();

    expect(Array.from(zone.querySelectorAll('.event-warning')).map((p) => p.textContent!.trim()))
      .toEqual(['⚠ « Concert » est annulé.', '⚠ « Bal » est annulé.']);
  });
});
