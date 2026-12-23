import { SDDA_COMPONENTS, SDDA_LEVELS, type SddaComponent, type SddaLevel } from './offerings';
const games = ['Aerial', 'Distance', 'Speed', 'Team'] as const;
export type Listing = {
  number: string;
  date: string;
  judge: string;
  scent: { level: SddaLevel; component: SddaComponent }[];
  games: (typeof games)[number][];
};
export type Sanction = { number: string; date: string; city: string };
function validDate(v: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
function tokens(value: string) {
  return value
    .split(/[,;/\n]+/)
    .map((x) => x.trim())
    .filter((x) => x && !/^(?:no|none|n\/a|[-–—])$/i.test(x));
}
export function parseListing(text: string) {
  if (text.length > 30000) throw Error('Copy only the SDDA event table.');
  const rows: Listing[] = [];
  const used = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^\s*Trial Number\b/i.test(line)) continue;
    const cells = line.split('\t').map((c) => c.trim());
    if (cells.length !== 8)
      throw Error('Copy all eight columns including blank cells, from Trial Number through Games.');
    const [number, when, judge] = cells;
    const date = when.replace(/ 00:00:00$/, '');
    if (
      !/^\d{1,10}$/.test(number) ||
      !validDate(date) ||
      !judge ||
      judge.length > 120 ||
      /^(?:TBD|TBA|pending|unknown|-)$/i.test(judge)
    )
      throw Error('Each row needs a trial number, valid YYYY-MM-DD date and assigned judge.');
    const row: Listing = { number, date, judge, scent: [], games: [] };
    const reserve = (key: string) => {
      const id = date + '|' + key;
      if (used.has(id))
        throw Error(
          'Overlapping assignments on ' + date + ' for ' + key + '. Review these rows manually.'
        );
      used.add(id);
    };
    SDDA_LEVELS.forEach((level, i) => {
      const raw = cells[3 + i];
      const parts =
        /^(yes|x|all)$/i.test(raw) && level === 'Elite' ? [...SDDA_COMPONENTS] : tokens(raw);
      for (const v of parts) {
        const component = SDDA_COMPONENTS.find(
          (c) => c.toLowerCase() === v.toLowerCase().replace(/s$/, '')
        );
        if (!component)
          throw Error('Check ' + level + ' component “' + v + '” against the premium.');
        reserve(level + ' ' + component);
        row.scent.push({ level, component });
      }
    });
    for (const v of tokens(cells[7])) {
      const game = games.find((g) => g.toLowerCase() === v.toLowerCase());
      if (!game) throw Error('Check Game “' + v + '” against the premium.');
      reserve(game);
      row.games.push(game);
    }
    if (!row.scent.length && !row.games.length)
      throw Error('No offerings recognized for trial ' + number + '.');
    rows.push(row);
  }
  if (!rows.length) throw Error('Paste the event table first.');
  return rows;
}
export function readCalendar(sheet: unknown[][]) {
  const header = sheet.findIndex((r) => r[6] === 'Trial Number' && r[7] === 'Trial Date');
  if (header < 0) throw Error('Expected the SDDA Future Trials columns in the workbook.');
  const result: Sanction[] = [];
  for (const r of sheet.slice(header + 1)) {
    const number = String(r[6] ?? '').trim();
    const date =
      typeof r[7] === 'number' && r[7] > 30000 && r[7] < 100000
        ? new Date((Math.floor(r[7]) - 25569) * 86400000).toISOString().slice(0, 10)
        : String(r[7] ?? '');
    if (/^\d+$/.test(number) && validDate(date))
      result.push({ number, date, city: String(r[8] ?? '').trim() });
  }
  if (!result.length) throw Error('No scheduled trials found in this workbook.');
  return result;
}
export function checkCalendar(rows: Listing[], calendar: Sanction[]) {
  return rows.map((row) => {
    const match = calendar.find((c) => c.number === row.number && c.date === row.date);
    if (!match)
      throw Error(
        'Trial ' +
          row.number +
          ' on ' +
          row.date +
          ' does not match Future Trials. Verify the source or date.'
      );
    return match;
  });
}
export function assignedKeys(
  rows: Listing[],
  days: { id: string; trial_date: string }[],
  format: string
) {
  return rows.flatMap((row) => {
    const day = days.find((d) => d.trial_date === row.date);
    if (!day) throw Error('No matching draft day for ' + row.date + '.');
    if ((format === 'games' && row.scent.length) || (format === 'scent' && row.games.length))
      throw Error('Draft format does not match the event. Review Scent and Games.');
    return [
      ...row.scent.map((s) => ({
        key: [day.id, s.level, s.component].join('|'),
        row,
        game: false,
        elite: s.level === 'Elite',
      })),
      ...row.games.map((g) => ({ key: day.id + '|' + g, row, game: true, elite: false })),
    ];
  });
}
export function premiumFees(text: string) {
  return [
    ...new Set(
      Array.from(text.matchAll(/\$[ \t]*(\d{1,5}(?:\.\d{1,2})?)(?![\d.]|,\d)/g), (m) =>
        Number(m[1]).toFixed(2)
      )
    ),
  ];
}

export function calendarDraft(rows: Sanction[]) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (!dates.length || dates.length > 4) throw Error('Select one to four trial dates.');
  const city = rows[0].city;
  if (!city || rows.some((r) => r.city !== city))
    throw Error('Select a single location for this draft.');
  const numbers: Record<string, string> = {};
  for (const date of dates) {
    const matches = rows.filter((r) => r.date === date);
    if (matches.length === 1) numbers[date] = matches[0].number;
  }
  return { dates, city, numbers };
}

export function matchDraftNumbers(
  rows: Sanction[],
  days: { id: string; trial_date: string; sdda_trial_number: string | null }[],
  details: Record<string, { trialDate: string; trialNumber: string }>
) {
  const { dates, numbers } = calendarDraft(rows);
  if (rows.length !== dates.length)
    throw Error(
      'Select only one default number per day. Assign additional numbers to individual offerings.'
    );
  const result: Record<string, string> = {};
  for (const date of dates) {
    const day = days.find((d) => d.trial_date === date);
    if (!day) throw Error('No draft day matches ' + date + '. No changes made.');
    const current = details[day.id];
    if (!current || current.trialDate !== date)
      throw Error('Review the unsaved date for ' + date + ' before importing.');
    if (
      [day.sdda_trial_number, current.trialNumber].some(
        (n) => n?.trim() && n.trim() !== numbers[date]
      )
    )
      throw Error('A different number is already assigned on ' + date + '. No changes made.');
    if (!current.trialNumber.trim() && !day.sdda_trial_number?.trim())
      result[day.id] = numbers[date];
  }
  return result;
}
