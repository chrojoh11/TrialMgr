import { entryDeclaration } from './entryDeclaration';
import type { SddaTrialWorkspace } from './trialRepository';
export const fields = {
  welcome: 'Welcome and event details',
  schedule: 'Check-in and judging times',
  entry: 'How to enter and where to send forms',
  season: 'Bitches in season policy',
  waiver: 'Host agreement and waiver',
};
export const extras = {
  chair: 'Trial chair and contact information',
  setup: 'Setup and volunteer arrival time',
  briefing: 'Judge briefing and first run time',
  deadlines: 'Pricing deadlines and discounts',
  waitlist: 'Waitlist and substitutions',
  moves: 'Move-up policy',
  volunteers: 'Volunteer information',
  awards: 'Awards and ribbons',
  gps: 'Street address for GPS directions',
  venue: 'Directions, landmarks and entrance',
  facility: 'Facility and search area information',
  parking: 'Parking and unloading',
  crating: 'Crating and dog relief areas',
  access: 'Accessibility',
  nearby: 'Nearby services and local amenities',
  vet: 'Veterinary clinic, phone and address',
  emergency: 'Emergency contacts and procedures',
  safety: 'Safety and site rules',
  rules: 'SDDA rules acknowledgement',
  additional: 'Additional information',
};
export function webLink(row: string) {
  if (!/^https?:\/\/\S+$/i.test(row)) return null;
  try {
    const url = new URL(row);
    if (url.username || url.password) return null;
    const label =
      url.hostname === 'www.google.com' && url.pathname === '/maps/dir/'
        ? 'Get directions in Google Maps'
        : row;
    return { href: url.href, label };
  } catch {
    return null;
  }
}
export type Notes = Partial<Record<keyof typeof fields | keyof typeof extras, string>>;
export type Section = [string, string[]];
const fee = (n: number) => '$' + (n / 100).toFixed(2);
export function premium(t: SddaTrialWorkspace, n: Notes) {
  const missing = new Set<string>();
  function required(label: string, value?: string | null) {
    if (!value?.trim() || /^(tba|tbd)$/i.test(value.trim())) missing.add(label);
    return value?.trim() || 'Pending';
  }
  const date = (value: string | null, label: string) =>
    required(
      label,
      value &&
        new Date(value).toLocaleString('en-CA', {
          timeZone: t.timezone,
          dateStyle: 'medium',
          timeStyle: 'short',
        })
    );
  const heading: Section = [
    required('Trial name', t.name),
    [
      required('Host', t.host_club),
      required('Venue', t.venue),
      [
        required('Secretary', t.secretary_name),
        required('Secretary contact', t.secretary_email || t.secretary_phone),
        t.secretary_email && t.secretary_phone,
      ]
        .filter(Boolean)
        .join('  •  '),
    ],
  ];
  const sections: Section[] = [heading];
  if (n.welcome) sections.push([fields.welcome, [n.welcome]]);
  sections.push(
    [
      'Entries • ' + t.timezone,
      [
        'Registered Participants open ' + date(t.entry_open_at, 'Opening date'),
        'General entries open ' + date(t.general_entry_open_at, 'General opening date'),
        'Entries close ' + date(t.entry_close_at, 'Closing date'),
        required(fields.entry, n.entry),
      ],
    ],
    ['Schedule', [required(fields.schedule, n.schedule)]]
  );
  const choices: Section[] = [];
  if (!t.sdda_trial_days.length) missing.add('Trial days');
  for (const day of [...t.sdda_trial_days].sort((a, b) => a.day_number - b.day_number)) {
    const rows: string[] = [];
    for (const o of [...t.sdda_trial_offerings, ...t.sdda_game_offerings].filter(
      (o) => o.trial_day_id === day.id
    )) {
      const number = required(
        day.trial_date + ' trial number',
        o.sdda_trial_number || day.sdda_trial_number
      );
      const judge = required(day.trial_date + ' judge', o.judge_name || day.judge_name);
      const item =
        'game_type' in o
          ? o.game_type +
            ' • ' +
            fee(o.entry_fee_cents) +
            (o.feo_allowed ? ' / FEO ' + fee(o.feo_fee_cents) : '')
          : [o.level, o.component, o.stream, o.feo_allowed ? '• FEO available' : '']
              .join(' ')
              .trim();
      rows.push(
        ['#' + number, item, judge, o.capacity != null ? 'Limit ' + o.capacity : '']
          .filter(Boolean)
          .join('  |  ')
      );
    }
    if (!rows.length) {
      missing.add(day.trial_date + ' offerings');
      rows.push(
        [
          '#' + (day.sdda_trial_number || 'Pending'),
          day.judge_name || 'Judge pending',
          'Offerings pending',
        ].join('  |  ')
      );
    }
    sections.push([day.trial_date, rows]);
    choices.push([day.trial_date, rows.map((r) => '[   ]  ' + r)]);
  }
  const prices = [];
  if (t.sdda_trial_offerings.some((o) => o.level !== 'Elite')) {
    prices.push('Per component ' + fee(t.scent_component_fee_cents));
    if (t.scent_three_component_fee_cents > 0)
      prices.push(
        'Three components at one level per day ' + fee(t.scent_three_component_fee_cents)
      );
  }
  if (t.sdda_trial_offerings.some((o) => o.level === 'Elite'))
    prices.push('Elite per dog ' + fee(t.elite_fee_cents));
  sections.push(
    [
      'Fees and payment (CAD)',
      [...prices, required('Payment instructions', t.payment_instructions)],
    ],
    ['Cancellations and refunds', [required('Cancellation policy', t.cancellation_policy)]],
    [fields.season, [required(fields.season, n.season)]]
  );
  if (t.additional_entry_terms) sections.push(['Entry terms', [t.additional_entry_terms]]);
  for (const key of Object.keys(extras) as (keyof typeof extras)[]) {
    const value = n[key]?.trim();
    if (key === 'gps') {
      const destination = value || t.venue?.trim();
      if (destination)
        sections.push([
          'GPS directions',
          [
            destination,
            'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination),
          ],
        ]);
    } else if (value) sections.push([extras[key], [value]]);
  }
  sections.push(['Sporting Detection Dogs Association', ['https://www.sdda.ca/']]);
  const agreement: Section = [fields.waiver, [required(fields.waiver, n.waiver)]];
  const declaration: Section = ['SDDA entry declaration', [...entryDeclaration]];
  sections.push(declaration, agreement);
  const form: Section[] = [
    heading,
    [
      'One form per dog',
      [
        required(fields.entry, n.entry),
        'Handler ___________________________________   SDDA RP # ______________',
        'Email _____________________________________   Phone __________________',
        'Address _____________________________________________________________',
        'Dog registered name __________________________   Call name ______________',
        'SDDA dog # __________________   Breed __________________   Sex __________',
        'Formal alert ___________________________   Reactivity ____________________',
      ],
    ],
    ['Select runs and circle FEO where applicable', []],
    ...choices,
    ['Payment', ['Total enclosed $ ____________________   Method _________________________']],
    declaration,
    agreement,
    ...(t.additional_entry_terms ? [['Entry terms', [t.additional_entry_terms]] as Section] : []),
    [
      'Signature',
      [
        'Handler _____________________________________   Date __________________',
        'Parent or guardian for handlers under 16 __________________   Date __________',
      ],
    ],
  ];
  for (const section of new Set([...sections, ...form])) {
    section[1] = section[1].flatMap((row) => row.split(/\r?\n/).map((line) => line.trimEnd()));
  }
  return { sections, form, missing: [...missing] };
}
