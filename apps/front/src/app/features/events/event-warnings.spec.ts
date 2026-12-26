import { eventWarnings, isOverAt, lastDay, scheduledSubject } from './event-warnings';
import { localEvent } from './event.testing';

describe('event warnings', () => {
  const evening = localEvent({ endsAt: '2027-01-16T22:00:00' });

  it('should find the last day of an event', () => {
    expect(lastDay(localEvent())).toBe('2027-01-16');
    expect(lastDay(localEvent({ endsAt: '2027-01-18T00:00:00' }))).toBe('2027-01-18');
  });

  it.each([
    ['la veille', evening, '2027-01-15', '', false],
    ['le lendemain, sans heure', evening, '2027-01-17', '', true],
    ['le jour même, sans heure : on ne sait pas', evening, '2027-01-16', '', false],
    ['le jour même, pendant', evening, '2027-01-16', '21:00', false],
    ['le jour même, à l’heure de fin', evening, '2027-01-16', '22:00', true],
    ['le jour même, sans heure de fin', localEvent(), '2027-01-16', '23:30', false],
    ['le dernier jour d’une journée entière',
      localEvent({ allDay: true, startsAt: '2027-01-16T00:00:00', endsAt: '2027-01-17T00:00:00' }), '2027-01-17', '23:00', false],
    ['sans date choisie', evening, '', '', false],
  ])('should tell whether the event is over: %s', (_, event, date, time, expected) => {
    expect(isOverAt(event, { date, time })).toBe(expected);
  });

  it('should list the dates that come too late, each once', () => {
    expect(eventWarnings([evening], [
      { date: '2027-01-10', time: '' },
      { date: '2027-01-20', time: '' },
      { date: '2027-01-20', time: '18:00' },
      { date: '2027-02-03', time: '' },
    ])).toEqual(['« Concert » sera déjà terminé le 20/01/2027, le 03/02/2027.']);
  });

  it('should warn about each event on its own, and only once about a canceled one', () => {
    expect(eventWarnings([
      localEvent({ title: 'Marché', startsAt: '2027-01-10T08:00:00' }),
      localEvent({ id: 2, canceled: true }),
      localEvent({ id: 3, title: 'Bal', startsAt: '2027-03-01T20:00:00' }),
    ], [{ date: '2027-01-20', time: '' }])).toEqual([
      '« Marché » sera déjà terminé le 20/01/2027.',
      '« Concert » est annulé.',
    ]);
  });

  it('should have nothing to say without events', () => {
    expect(eventWarnings(undefined, [{ date: '2027-01-20', time: '' }])).toEqual([]);
    expect(eventWarnings([evening], [])).toEqual([]);
  });

  it('should agree with the number of diffusions', () => {
    expect(scheduledSubject(1, 'annonce', 'annoncent')).toBe('Une diffusion programmée annonce');
    expect(scheduledSubject(3, 'annonce', 'annoncent')).toBe('3 diffusions programmées annoncent');
  });
});
