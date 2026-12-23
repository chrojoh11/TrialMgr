import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calendarDraft,
  parseListing,
  readCalendar,
  assignedKeys,
  checkCalendar,
} from './eventImport';
const line = [
  '2750',
  '2025-12-27 00:00:00',
  'Chelsea Dujardin',
  'Containers, Interior,',
  'Containers, Interior,',
  'Containers, Interior,',
  '',
  'Distance, Speed, Team, Aerial,',
].join('\t');
test('SDDA event table retains empty Elite and separates games', () => {
  const rows = parseListing('Trial Number\tTrial Date\tJudge\n' + line);
  assert.equal(rows[0].scent.length, 6);
  assert.equal(rows[0].games.length, 4);
  const keys = assignedKeys(rows, [{ id: 'a', trial_date: '2025-12-27' }], 'combined');
  assert.equal(keys[0].key, 'a|Started|Container');
  assert.equal(keys[9].key, 'a|Aerial');
  assert.throws(() => assignedKeys(rows, [], 'combined'), /matching/);
  assert.throws(
    () => assignedKeys(rows, [{ id: 'a', trial_date: '2025-12-27' }], 'scent'),
    /format/
  );
});
test('partial and conflicting input fails before staging', () => {
  for (const bad of [
    line + '\n' + line,
    line.replace('12-27', '02-30'),
    line.replace('Chelsea Dujardin', ''),
    line.replace('Containers', 'Unknown'),
    line.replaceAll('\t', ' '),
  ])
    assert.throws(() => parseListing(bad));
});
test('separate judges per day and trial number', () => {
  const extra = ['2751', '2025-12-27', 'Judge B', '', '', '', 'Yes', ''].join('\t');
  const rows = parseListing(line + '\n' + extra);
  assert.equal(rows[1].scent.length, 3);
  assert.equal(rows[1].judge, 'Judge B');
});
test('workbook lookup requires both date and number and excludes contact data', () => {
  const calendar = readCalendar([
    [, , , , , , 'Trial Number', 'Trial Date'],
    [, , , , , , 2750, 46018, 'Quebec', 'private'],
  ]);
  assert.deepEqual(calendar, [{ date: '2025-12-27', city: 'Quebec', number: '2750' }]);
  assert.equal(checkCalendar(parseListing(line), calendar).length, 1);
  assert.throws(() => checkCalendar(parseListing(line.replace('2750', '2751')), calendar));
});
test(
  'official future trials worksheet can be read',
  { skip: !process.env.SDDA_WORKBOOK_TEMPLATE },
  async () => {
    const x = await import('xlsx');
    const name = 'Processed and Future Trials';
    const s = x.read(readFileSync(process.env.SDDA_WORKBOOK_TEMPLATE!), {
      type: 'array',
      sheets: [name],
      sheetRows: 5000,
    }).Sheets[name];
    const calendar = readCalendar(x.utils.sheet_to_json<unknown[]>(s, { header: 1, defval: '' }));
    assert.ok(calendar.length > 0);
    if (process.env.SDDA_WORKBOOK_TEMPLATE?.includes('20261218')) {
      assert.equal(calendar.length, 135);
      const weekend = calendarDraft(calendar.filter((c) => ['3405', '3406'].includes(c.number)));
      assert.deepEqual(weekend, {
        city: 'Leduc County, Alberta',
        dates: ['2027-03-13', '2027-03-14'],
        numbers: { '2027-03-13': '3405', '2027-03-14': '3406' },
      });
    }
  }
);
import { premiumFees } from './eventImport';
test('premium amounts require explicit dollars and preserve cents without inferring fee types', () => {
  assert.deepEqual(premiumFees('2026 $30, $ 30.00 or $85.25, 3 runs. $2.345 $1,300'), [
    '30.00',
    '85.25',
  ]);
});
test('same-day sanctions do not imply one default trial number', () => {
  const a = { number: '1', date: '2027-03-13', city: 'Leduc' };
  assert.deepEqual(calendarDraft([a, { ...a, number: '2' }]).numbers, {});
  assert.throws(() => calendarDraft([a, { ...a, city: 'Other' }]));
  assert.throws(() => calendarDraft([]));
});

import { matchDraftNumbers } from './eventImport';
const weekendRows = ['13', '14'].map((day, i) => ({
  date: '2027-03-' + day,
  number: String(3405 + i),
  city: 'Leduc County, Alberta',
}));
const draftDays = weekendRows.map((r) => ({
  id: r.date,
  trial_date: r.date,
  sdda_trial_number: null,
}));
const fields = Object.fromEntries(
  weekendRows.map((r) => [r.date, { trialDate: r.date, trialNumber: '' }])
);
test('existing draft fills blank numbers by date irrespective of selected order', () => {
  assert.deepEqual(matchDraftNumbers([...weekendRows].reverse(), draftDays, fields), {
    '2027-03-13': '3405',
    '2027-03-14': '3406',
  });
  assert.deepEqual(
    matchDraftNumbers(weekendRows, draftDays, {
      ...fields,
      '2027-03-13': { trialDate: '2027-03-13', trialNumber: '3405' },
    }),
    { '2027-03-14': '3406' }
  );
});
test('draft import rejects conflicts and dates outside the existing trial', () => {
  assert.throws(
    () => matchDraftNumbers(weekendRows, draftDays.slice(0, 1), fields),
    /No draft day/
  );
  assert.throws(
    () =>
      matchDraftNumbers(weekendRows, draftDays, {
        ...fields,
        '2027-03-14': { trialDate: '2027-03-14', trialNumber: '1234' },
      }),
    /different number/
  );
  assert.throws(
    () =>
      matchDraftNumbers(
        weekendRows,
        draftDays.map((d) => ({ ...d, sdda_trial_number: '1234' })),
        fields
      ),
    /different number/
  );
  assert.throws(
    () =>
      matchDraftNumbers(weekendRows, draftDays, {
        ...fields,
        '2027-03-14': { trialDate: '2027-03-15', trialNumber: '' },
      }),
    /unsaved date/
  );
  assert.throws(
    () => matchDraftNumbers([...weekendRows, weekendRows[0]], draftDays, fields),
    /one default/
  );
});
