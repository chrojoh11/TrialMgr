export const openingChecks = [
  ['approval_received', 'Sanction approval received'],
  ['premium_approved', 'Premium list approved'],
  ['rp_notified', 'Registered participants notified'],
] as const;

export function outstanding(items: { checklist: string; item_key: string; completed: boolean }[]) {
  return openingChecks
    .filter(
      ([key]) => !items.some((i) => i.checklist === 'sanction' && i.item_key === key && i.completed)
    )
    .map(([, label]) => label);
}

export function applicationDue(days: { trial_date: string }[]) {
  const first = days
    .map((d) => d.trial_date)
    .filter(Boolean)
    .sort()[0];
  if (!first) return null;
  const date = new Date(first + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() - 60);
  return date.toISOString().slice(0, 10);
}

export function scheduleBalance(start: string, finish: string) {
  const minutes = (t: string) =>
    /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN;
  const span = minutes(finish) - minutes(start);
  return span > 0 ? 480 - span : null;
}

export function minimumRefund(fee: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(fee)) return null;
  return Math.ceil(Math.round(Number(fee) * 100) / 2) / 100;
}

export function rotationWarnings(current: string[], previous: string[][]) {
  const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  if (previous.length !== 2) return [];
  return [
    ...new Set(
      current.filter(
        (name) =>
          normalize(name) &&
          previous.every((event) => event.some((judge) => normalize(judge) === normalize(name)))
      )
    ),
  ];
}
type Assignment = { trial_day_id: string; judge_name: string | null };
export interface PreviousTrial {
  id: string;
  host_club: string;
  status: string;
  sdda_trial_days: { id: string; trial_date: string; judge_name: string | null }[];
  sdda_trial_offerings: Assignment[];
  sdda_game_offerings: Assignment[];
}
export function priorEvents(current: PreviousTrial, trials: PreviousTrial[]) {
  const club = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
  const first = current.sdda_trial_days.map((d) => d.trial_date).sort()[0];
  if (!first || !club(current.host_club)) return [];
  const dates = new Map<string, Set<string>>();
  for (const t of trials) {
    if (
      t.id === current.id ||
      t.status !== 'completed' ||
      club(t.host_club) !== club(current.host_club)
    )
      continue;
    for (const day of t.sdda_trial_days) {
      if (!day.trial_date || day.trial_date >= first) continue;
      const names = dates.get(day.trial_date) ?? new Set<string>();
      const assigned = [...t.sdda_trial_offerings, ...t.sdda_game_offerings].filter(
        (o) => o.trial_day_id === day.id
      );
      for (const a of assigned.length ? assigned : [day]) {
        const name = a.judge_name?.trim() || day.judge_name?.trim();
        if (name) names.add(name);
      }
      dates.set(day.trial_date, names);
    }
  }
  const events: { start: string; end: string; names: string[] }[] = [];
  for (const date of [...dates.keys()].sort().reverse()) {
    const last = events[events.length - 1];
    if (!last || Date.parse(last.start) - Date.parse(date) > 86400000) {
      events.push({ start: date, end: date, names: [] });
    }
    const event = events[events.length - 1];
    event.start = date;
    event.names = [...new Set([...event.names, ...dates.get(date)!])];
  }
  return events.filter((e) => Date.parse(first) - Date.parse(e.end) > 86400000).slice(0, 2);
}

type Receipt = { submitted_at?: string | null; created_at?: string | null };
export function receiptTime(entry: Receipt) {
  const value = Date.parse(entry.submitted_at || entry.created_at || '');
  return Number.isFinite(value) ? value : Infinity;
}
export function earlierWaiting(
  items: { entry: Receipt; selectionId: string }[],
  selectionId: string
) {
  const target = items.find((i) => i.selectionId === selectionId);
  if (!target || !Number.isFinite(receiptTime(target.entry))) return 0;
  return items.filter((i) => receiptTime(i.entry) < receiptTime(target.entry)).length;
}
