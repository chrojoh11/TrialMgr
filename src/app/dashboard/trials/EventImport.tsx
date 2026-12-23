'use client';
import { useState, useEffect } from 'react';
import {
  parseListing,
  readCalendar,
  checkCalendar,
  type Listing,
  type Sanction,
} from '@/lib/sdda/eventImport';

export default function EventImport({
  draftId,
  useCalendar,
  apply,
}: {
  draftId?: string;
  useCalendar?: (rows: Sanction[]) => string;
  apply: (rows: Listing[], matches: Sanction[], text: string) => string;
}) {
  const [text, setText] = useState('');
  const [calendar, setCalendar] = useState<Sanction[]>([]);
  const [picks, setPicks] = useState<Sanction[]>([]);
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (draftId)
      try {
        const stored = sessionStorage.getItem('sdda-listing:' + draftId);
        if (stored) {
          setText(stored);
          setOpen(true);
        }
      } catch {}
  }, [draftId]);
  async function workbook(local?: File) {
    setBusy(true);
    setError('');
    setNotice('');
    setCalendar([]);
    setPicks([]);
    setFile('');
    try {
      const response = local
        ? null
        : await fetch('/api/sdda/latest-workbook', { cache: 'no-store' });
      if (response && !response.ok)
        throw Error('Could not fetch the workbook. Choose a downloaded SDDA workbook instead.');
      const data = local ? await local.arrayBuffer() : await response!.arrayBuffer();
      if (data.byteLength > 25000000) throw Error('Choose the original SDDA trial workbook.');
      const x = await import('xlsx');
      const name = 'Processed and Future Trials';
      const sheet = x.read(data, { type: 'array', sheets: [name], sheetRows: 5000 }).Sheets[name];
      if (!sheet) throw Error('This workbook has no Processed and Future Trials sheet.');
      setCalendar(readCalendar(x.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })));
      setFile(local?.name || response?.headers.get('x-sdda-filename') || 'Official workbook');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Workbook unavailable.');
    } finally {
      setBusy(false);
    }
  }
  let rows: Listing[] = [];
  let matches: Sanction[] = [];
  let issue = '';
  if (text.trim())
    try {
      rows = parseListing(text);
      if (calendar.length) matches = checkCalendar(rows, calendar);
    } catch (e) {
      issue = (e as Error).message;
    }
  const filtered = calendar.filter((c) =>
    (c.number + ' ' + c.date + ' ' + c.city).toLowerCase().includes(query.trim().toLowerCase())
  );
  const button =
    'rounded-md border border-slate-300 bg-white px-3 py-2 font-semibold disabled:opacity-50';
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-900"
    >
      <summary className="cursor-pointer font-semibold text-base">
        Import from an SDDA event listing
      </summary>
      <div className="mt-4 space-y-3">
        <p>
          Optional cross-check against Future Trials. Only trial number, date and city are used.
        </p>
        <button type="button" className={button} disabled={busy} onClick={() => void workbook()}>
          {busy ? 'Reading workbook…' : 'Load latest SDDA workbook'}
        </button>
        <label className="block">
          Or choose an official workbook
          <input
            type="file"
            accept=".xlsx"
            disabled={busy}
            className="block max-w-full"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void workbook(f);
              e.target.value = '';
            }}
          />
        </label>
        {calendar.length > 0 && (
          <div className="rounded bg-white p-3">
            <strong>
              {file} · {calendar.length} trials
            </strong>
            <input
              type="search"
              className="my-2 w-full rounded border p-2"
              aria-label="Search future trials"
              placeholder="Search by city, number or date"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="max-h-36 overflow-auto">
              {filtered.map((c, i) => (
                <div key={i}>
                  {useCalendar && (
                    <input
                      className="mr-2"
                      type="checkbox"
                      aria-label={'Select trial ' + c.number + ' on ' + c.date}
                      checked={picks.includes(c)}
                      onChange={(e) => {
                        setPicks(e.target.checked ? [...picks, c] : picks.filter((x) => x !== c));
                        setError('');
                        setNotice('');
                      }}
                    />
                  )}
                  #{c.number} · {c.date} · {c.city}
                </div>
              ))}
              {!filtered.length && 'No matches'}
            </div>
            {useCalendar && picks.length > 0 && (
              <div className="mt-2 space-y-2">
                <p>Selected {picks.map((c) => '#' + c.number + ' · ' + c.date).join(', ')}</p>
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    try {
                      setError('');
                      setNotice(useCalendar(picks));
                    } catch (e) {
                      setNotice('');
                      setError((e as Error).message);
                    }
                  }}
                >
                  {draftId ? 'Fill blank trial numbers' : 'Use selected workbook dates'}
                </button>
                <p>
                  {draftId
                    ? 'Verify the venue and host. Select one number per matching day. Save each day separately.'
                    : 'Confirm the host and event format manually. Only days with one selected number get a suggested default.'}
                </p>
              </div>
            )}
          </div>
        )}
        <p>
          Open the{' '}
          <a
            className="underline"
            target="_blank"
            rel="noreferrer"
            href="https://www.sdda.ca/civicrm/current-events/"
          >
            SDDA calendar
          </a>{' '}
          and copy the event table, including empty cells. Check judges, fees and policies against
          the premium. Fees and policies stay manual.
        </p>
        <label className="block">
          Event table (eight tab-separated columns)
          <textarea
            rows={4}
            className="mt-1 w-full rounded border bg-white p-2"
            value={text}
            placeholder="Trial Number · Trial Date · Judge · Started · Advanced · Excellent · Elite Offered · Games"
            onChange={(e) => {
              setText(e.target.value);
              setNotice('');
              setError('');
            }}
            onPaste={(e) => {
              const html = e.clipboardData.getData('text/html');
              if (!html) return;
              const template = document.createElement('template');
              template.innerHTML = html;
              const lines = Array.from(template.content.querySelectorAll('tr'))
                .filter(
                  (r) => r.cells.length === 8 && /^\d+$/.test(r.cells[0].textContent?.trim() || '')
                )
                .map((r) =>
                  Array.from(r.cells, (c) => c.textContent?.replace(/\s+/g, ' ').trim() || '').join(
                    '\t'
                  )
                );
              if (
                lines.length &&
                lines.length ===
                  e.clipboardData
                    .getData('text/plain')
                    .split(/\r?\n/)
                    .filter((l) => /^\s*\d+\s/.test(l)).length
              ) {
                e.preventDefault();
                setText(lines.join('\n'));
                setError('');
                setNotice('');
              }
            }}
          />
        </label>
        {rows.map((r, i) => (
          <div key={i} className="rounded border bg-white p-3">
            <strong>
              #{r.number} · {r.date} · {r.judge}
            </strong>
            <p>{[...r.scent.map((s) => s.level + ' ' + s.component), ...r.games].join(', ')}</p>
            <p>
              {matches[i]
                ? 'Workbook match · ' + matches[i].city
                : calendar.length
                  ? 'Check workbook match'
                  : 'Not checked against workbook'}
            </p>
          </div>
        ))}
        {(issue || error) && (
          <p role="alert" className="text-red-800">
            {issue || error}
          </p>
        )}
        <p>
          {draftId
            ? 'Only new offerings are staged. Review before saving.'
            : 'Fill dates and format, then create the draft to review the assignments on the next screen.'}
        </p>
        <button
          type="button"
          className={button}
          disabled={busy || !!issue || !rows.length}
          onClick={() => {
            setError('');
            setNotice('');
            try {
              setNotice(apply(rows, matches, text));
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          {draftId ? 'Stage new offerings' : 'Use event dates and format'}
        </button>
        {notice && (
          <p role="status" className="font-semibold">
            {notice}
          </p>
        )}
      </div>
    </details>
  );
}
