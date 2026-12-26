import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { EventFormValue } from './event.model';
import { localEvent } from './event.testing';
import { describePeriod, endOf, oneWeekLater, startOf, toEventRequest, toFormValue } from './event.utils';

registerLocaleData(localeFr, 'fr-FR');

function value(overrides: Partial<EventFormValue> = {}): EventFormValue {
  return {
    title: 'Concert', description: '', location: '', allDay: false,
    startDate: '2027-01-16', startTime: '20:00', endDate: '', endTime: '', ...overrides,
  };
}

describe('event.utils', () => {
  describe('describePeriod', () => {
    it.each([
      ['without an end', {}, 'samedi 16 janvier 2027 à 20:00'],
      ['within a day', { endsAt: '2027-01-16T22:30:00' }, 'samedi 16 janvier 2027, de 20:00 à 22:30'],
      ['ending as it starts', { endsAt: '2027-01-16T20:00:00' }, 'samedi 16 janvier 2027 à 20:00'],
      ['past midnight', { endsAt: '2027-01-17T01:00:00' }, 'du 16 janvier 2027 à 20:00 au 17 janvier 2027 à 01:00'],
      ['for a whole day', { allDay: true, startsAt: '2027-01-16T00:00:00' }, 'samedi 16 janvier 2027, toute la journée'],
      ['for several whole days', { allDay: true, startsAt: '2027-01-16T00:00:00', endsAt: '2027-01-17T00:00:00' },
        'du 16 janvier 2027 au 17 janvier 2027'],
    ])('should describe an event %s', (_name, overrides, expected) => {
      expect(describePeriod(localEvent(overrides))).toBe(expected);
    });
  });

  it('should need a time to start, unless the event lasts all day', () => {
    expect(startOf(value())).toBe('2027-01-16T20:00:00');
    expect(startOf(value({ startTime: '' }))).toBeNull();
    expect(startOf(value({ startTime: '', allDay: true }))).toBe('2027-01-16T00:00:00');
    expect(startOf(value({ startDate: '' }))).toBeNull();
  });

  it('should take an end time alone for the day of the start', () => {
    expect(endOf(value())).toBeNull();
    expect(endOf(value({ endTime: '22:00' }))).toBe('2027-01-16T22:00:00');
    expect(endOf(value({ endDate: '2027-01-17', endTime: '01:00' }))).toBe('2027-01-17T01:00:00');
    expect(endOf(value({ allDay: true, endDate: '2027-01-17', endTime: '01:00' }))).toBe('2027-01-17T00:00:00');
    expect(endOf(value({ allDay: true, endTime: '22:00' }))).toBeNull();
  });

  it('should trim the texts and send empty ones as null', () => {
    expect(toEventRequest(value({ title: ' Concert ', location: ' Église ', description: '  ' }))).toEqual({
      title: 'Concert', location: 'Église', description: null,
      startsAt: '2027-01-16T20:00:00', endsAt: null, allDay: false,
    });
  });

  it.each([
    localEvent({ description: 'Chorale', location: 'Église', endsAt: '2027-01-17T01:00:00' }),
    localEvent({ allDay: true, startsAt: '2027-01-16T00:00:00', endsAt: '2027-01-17T00:00:00' }),
    localEvent(),
  ])('should give back the same event when nothing is edited', (event) => {
    const { title, description, location, startsAt, endsAt, allDay } = event;
    expect(toEventRequest(toFormValue(event))).toEqual({ title, description, location, startsAt, endsAt, allDay });
  });

  it('should move one week later across months, years and clock changes', () => {
    expect(oneWeekLater('2027-01-16T20:00:00')).toBe('2027-01-23');
    expect(oneWeekLater('2026-12-26T00:00:00')).toBe('2027-01-02');
    expect(oneWeekLater('2027-03-27T23:30:00')).toBe('2027-04-03');
  });
});
