import test from 'node:test';
import assert from 'node:assert/strict';
import { findLinkableTrials, type LinkableTrial } from './linkedTrialSearch';

const trial = (id: string, number = '3465', date = '2027-02-28'): LinkableTrial => ({
  id, name: id, owner_id: 'secretary', status: 'draft',
  sdda_trial_days: [{ trial_date: date, sdda_trial_number: number }],
});
const source = trial('3464 source', '3464');

test('only matches a different, same-owner, single-day trial on the same date', () => {
  const match = trial('West Kelowna #3465');
  assert.deepEqual(findLinkableTrials(source, [
    source, match, trial('other date', '3465', '2027-03-01'),
    trial('other number', '3466'),
    { ...trial('other owner'), owner_id: 'someone else' },
    { ...trial('cancelled'), status: 'cancelled' },
    { ...trial('multi-day'), sdda_trial_days: [...match.sdda_trial_days, ...match.sdda_trial_days] },
  ], ' 3465 '), [match]);
});

test('leaves ambiguous matches for the secretary to choose and rejects invalid searches', () => {
  const candidates = [trial('Zulu'), trial('Alpha')];
  assert.deepEqual(findLinkableTrials(source, candidates, '3465').map(({ name }) => name), ['Alpha', 'Zulu']);
  for (const invalid of ['346', '3464', '34-65', '']) assert.deepEqual(findLinkableTrials(source, candidates, invalid), []);
});
