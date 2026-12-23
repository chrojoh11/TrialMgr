'use client';
import { useState, useEffect } from 'react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { priorEvents } from '@/lib/sdda/hostReview';
import {
  applicationDue,
  minimumRefund,
  outstanding,
  rotationWarnings,
  scheduleBalance,
} from '@/lib/sdda/hostReview';
import type { SddaTrialWorkspace, SddaChecklistItem } from '@/lib/sdda/trialRepository';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const field = 'mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-slate-900';
function JudgeDay({ label }: { label: string }) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const balance = scheduleBalance(start, end);
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
      <legend className="px-1 font-semibold">{label}</legend>
      <label>
        Start
        <input
          className={field}
          type="time"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        Finish
        <input className={field} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
      </label>
      <output className={balance !== null && balance < 0 ? 'font-bold text-red-800' : ''}>
        {balance === null
          ? start && end
            ? 'Finish must be later on the same day.'
            : 'Enter both times.'
          : balance < 0
            ? Math.abs(balance) + ' min over the eight-hour limit'
            : balance + ' min remaining'}
      </output>
    </fieldset>
  );
}

export default function HostReview({
  trial,
  items,
}: {
  trial: SddaTrialWorkspace;
  items: SddaChecklistItem[];
}) {
  const [fee, setFee] = useState('');
  const [events, setEvents] = useState<ReturnType<typeof priorEvents>>([]);
  const [message, setMessage] = useState('Looking up completed events…');
  const [edits, setEdits] = useState<Record<number, string>>({});
  useEffect(() => {
    let active = true;
    async function lookup() {
      try {
        const { data, error } = await getSupabaseBrowser()
          .from('sdda_trials')
          .select(
            'id,host_club,status,sdda_trial_days(id,trial_date,judge_name),sdda_trial_offerings(trial_day_id,judge_name),sdda_game_offerings(trial_day_id,judge_name)'
          )
          .eq('status', 'completed')
          .ilike(
            'host_club',
            trial.host_club.trim().replace(/[\%_]/g, (c) => '\\' + c)
          );
        if (error) throw error;
        if (active) {
          const found = priorEvents(trial, data || []);
          setEvents(found);
          setMessage(
            'Found ' +
              found.length +
              ' of 2 prior events in accessible completed trials with this club name. Verify against your records and correct any missing events.'
          );
        }
      } catch {
        if (active) setMessage('Could not load judge history. Enter both events manually.');
      }
    }
    void lookup();
    return () => {
      active = false;
    };
  }, [trial]);
  const history = [0, 1].map((i) => edits[i] ?? events[i]?.names.join('; ') ?? '');
  const refund = minimumRefund(fee);
  const due = applicationDue(trial.sdda_trial_days);
  const missing = outstanding(items);
  const days = trial.sdda_trial_days.map((day) => {
    const offerings = [...trial.sdda_trial_offerings, ...trial.sdda_game_offerings].filter(
      (o) => o.trial_day_id === day.id
    );
    const names = [
      ...new Set(
        (offerings.length ? offerings : [day]).map(
          (o) => o.judge_name?.trim() || day.judge_name?.trim() || ''
        )
      ),
    ];
    return { day, names };
  });
  const judges = [...new Set(days.flatMap((d) => d.names).filter(Boolean))];
  const warnings = rotationWarnings(
    judges,
    history.map((h) => h.split(';'))
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Host readiness</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p>
          <strong>Application due {due || 'when dates are set'}</strong> · 60 days before the first
          trial day.
        </p>
        <p className={missing.length ? 'rounded bg-amber-50 p-3 text-amber-950' : ''}>
          {missing.length
            ? 'Before opening entries, complete the checklist below — ' + missing.join(', ')
            : 'All three entry opening checks are complete.'}
        </p>
        <p>
          Wait three days after Registered Participant notification before public distribution. Keep
          waitlist decisions independent of component count.
        </p>
        <p className="text-slate-600">
          The calculators below are temporary. Record completed checks in the checklist before
          leaving this page.
        </p>
        <details>
          <summary className="cursor-pointer font-semibold">
            Judge rotation and daily schedules
          </summary>
          <div className="mt-3 space-y-3">
            <p>
              Assigned judges — {judges.join(', ') || 'None yet'}. Enter matching names separated by
              semicolons. Count consecutive trial days as one event.
            </p>
            <p role="status">{message}</p>
            {history.map((value, index) => (
              <label className="block" key={index}>
                {index ? 'Second most recent event' : 'Most recent event'} for {trial.host_club}{' '}
                {events[index] &&
                  (events[index].start === events[index].end
                    ? events[index].start
                    : events[index].start + ' to ' + events[index].end)}
                <input
                  className={field}
                  value={value}
                  onChange={(e) => setEdits({ ...edits, [index]: e.target.value })}
                />
              </label>
            ))}
            <p aria-live="polite" className="font-semibold">
              {warnings.length
                ? 'Choose a different judge after two consecutive events — ' + warnings.join(', ')
                : history.every((h) => h.trim()) && judges.length
                  ? 'No matching names across all three events. Verify spelling and assignments.'
                  : 'Review the two prior events for repeat judges.'}
            </p>
            <p>
              Include lunch and breaks in each judge’s full day. Confirm qualifications for
              Excellent and Elite with the{' '}
              <a
                className="underline"
                href="https://www.sdda.ca/sporting-detection-dogs-association-judges/"
              >
                SDDA judge directory (sign-in required)
              </a>
              .
            </p>
            {days.map(({ day, names }) =>
              names.map((name) =>
                name ? (
                  <JudgeDay key={day.id + name} label={day.trial_date + ' · ' + name} />
                ) : (
                  <p key={day.id}>{day.trial_date} — Judge assignment missing.</p>
                )
              )
            )}
          </div>
        </details>
        <details>
          <summary className="cursor-pointer font-semibold">Bitch in season withdrawal</summary>
          <p className="my-2">
            Use only if the premium excludes bitches in season, the dog is withdrawn for coming into
            season and a veterinary note with contact details is provided. Apply any higher refund
            due under the premium.
          </p>
          <label>
            Applicable entry fee (CAD)
            <input
              className={field}
              inputMode="decimal"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </label>
          <output>
            {refund === null
              ? 'Enter a dollar amount with up to two decimals.'
              : 'Minimum refund $' + refund.toFixed(2) + ' (50%). No payment has been issued.'}
          </output>
        </details>
        <a className="block underline" href="https://www.sdda.ca/front-page/rules-rulebook/">
          SDDA master rulebook · July 2026, pages 4, 21 and 25
        </a>
      </CardContent>
    </Card>
  );
}
