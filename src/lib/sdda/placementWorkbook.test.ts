import assert from 'node:assert/strict';
import test from 'node:test';
import XLSX from 'xlsx';
import { buildSddaPlacementWorkbook } from './placementWorkbook';

test('creates printable day sheets with separately labelled streams and Games', () => {
  const bytes = buildSddaPlacementWorkbook('Example Trial', [
    { dayNumber: 1, trialDate: '2026-11-01', category: 'Scent', className: 'Started Container', stream: 'Amateur', placement: 1, dogName: 'Scout', dogNumber: '1234', handlerName: 'A Handler', result: 'Qualifying', score: 30, timeSeconds: 27.7 },
    { dayNumber: 1, trialDate: '2026-11-01', category: 'Game', className: 'Distance', placement: 1, dogName: 'Dash', dogNumber: '5678', handlerName: 'B Handler', result: 'Pass', timeSeconds: 72.77 },
  ]);
  const workbook = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(workbook.SheetNames, ['Day 1 Placements']);
  const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets['Day 1 Placements'], { header: 1 });
  assert.equal(rows.some((row) => row[0] === 'Scent: Started Container — Amateur'), true);
  assert.equal(rows.some((row) => row[6] === '0:27.70'), true);
  assert.equal(rows.some((row) => row[0] === 'Game: Distance'), true);
  assert.equal(rows.some((row) => row[6] === '1:12.77'), true);
});
