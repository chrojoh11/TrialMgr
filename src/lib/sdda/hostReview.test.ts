import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applicationDue,
  minimumRefund,
  openingChecks,
  outstanding,
  rotationWarnings,
  scheduleBalance,
} from './hostReview';
test('sanction checks require current completion', () => {
  const rows = openingChecks.map(([item_key]) => ({
    item_key,
    checklist: 'sanction',
    completed: true,
  }));
  assert.equal(outstanding([]).length, 3);
  assert.deepEqual(outstanding(rows), []);
  rows[1].completed = false;
  rows[2].checklist = 'closeout';
  assert.equal(outstanding(rows).length, 2);
});
test('first day minus 60 calendar days', () => {
  assert.equal(
    applicationDue([{ trial_date: '2027-01-21' }, { trial_date: '2027-01-01' }]),
    '2026-11-02'
  );
  assert.equal(applicationDue([]), null);
});
test('include breaks and reject reversed schedules', () => {
  assert.equal(scheduleBalance('08:00', '16:00'), 0);
  assert.equal(scheduleBalance('08:00', '16:01'), -1);
  assert.equal(scheduleBalance('16:00', '08:00'), null);
});
test('refund rounds odd cents up', () => {
  assert.equal(minimumRefund('35.01'), 17.51);
  assert.equal(minimumRefund('-4'), null);
  assert.equal(minimumRefund(''), null);
});
test('rotation checks both prior events', () => {
  assert.deepEqual(rotationWarnings(['A', 'B'], [[' a ', 'B'], ['A']]), ['A']);
  assert.deepEqual(rotationWarnings(['A'], [['A']]), []);
});
import { priorEvents, earlierWaiting, type PreviousTrial } from './hostReview';
const event = (date: string, judge: string): PreviousTrial => ({
  id: date,
  host_club: 'Club',
  status: 'completed',
  sdda_trial_days: [{ id: date, trial_date: date, judge_name: judge }],
  sdda_trial_offerings: [],
  sdda_game_offerings: [],
});
test('rotation combines consecutive days and excludes other hosts, future, cancelled and current events', () => {
  const current = event('2026-12-10', 'A');
  const day = event('2026-12-02', 'B');
  day.sdda_game_offerings.push({ trial_day_id: day.id, judge_name: 'C' });
  const result = priorEvents(current, [
    { ...event('2026-12-01', 'A'), host_club: ' CLUB ' },
    day,
    event('2026-11-01', 'D'),
    event('2026-10-01', 'E'),
    event('2026-12-09', 'X'),
    { ...event('2026-12-06', 'X'), status: 'cancelled' },
    { ...event('2026-12-07', 'X'), host_club: 'Other' },
    current,
    event('2026-12-20', 'X'),
  ]);
  assert.deepEqual(
    result.map((e) => e.names),
    [['C', 'A'], ['D']]
  );
});
test('an event with unknown judges keeps its place', () => {
  assert.deepEqual(priorEvents(event('2026-12-10', 'A'), [event('2026-12-01', '')])[0].names, []);
});
test('waitlist compares actual receipt times, ignores component count and treats exact ties equally', () => {
  const rows = [
    { selectionId: 'a', entry: { created_at: '2026-01-01T10:30:00Z' }, components: 1 },
    { selectionId: 'b', entry: { submitted_at: '2026-01-01T04:00:00-07:00' }, components: 3 },
    { selectionId: 'c', entry: { submitted_at: '2026-01-01T11:00:00Z' }, components: 1 },
  ];
  assert.equal(earlierWaiting(rows, 'b'), 1);
  assert.equal(earlierWaiting(rows, 'a'), 0);
  assert.equal(earlierWaiting(rows, 'c'), 1);
});
