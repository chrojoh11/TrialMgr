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

export function linkedPremium(first: SddaTrialWorkspace, second: SddaTrialWorkspace, notes: Notes, url: string) {
  const a = premium(first, notes);
  const b = premium(second, notes);
  const label = (t: SddaTrialWorkspace) => 'SDDA #' + t.sdda_trial_days[0]?.sdda_trial_number;
  const labels = [label(first), label(second)];
  const heading: Section = [first.host_club + ' — ' + labels.join(' and '), [first.venue || '', first.sdda_trial_days[0]?.trial_date || '']];
  const online: Section = ['Shared online entry form', [url]];
  const start: Section[] = [heading, online];
  const sections: Section[] = [...start];
  const form: Section[] = [...start, a.form[1], a.form[2]];
  form[form.length - 1] = ['Select runs and circle FEO where applicable', [
    'Use one form per dog for either or both trials. Check the runs you want under each SDDA trial number. Do not submit a second entry online if you are sending this paper form.',
  ]];
  const same = (left: Section, right: Section) => JSON.stringify(left) === JSON.stringify(right);
  const isOfferings = (part: SddaTrialWorkspace, h: string) =>
    part.sdda_trial_days.some((day) => day.trial_date === h);
  const paperPolicy = (h: string) =>
    ['Fees and payment (CAD)', 'Cancellations and refunds', 'Entry terms'].includes(h);
  const gamePrices = (t: SddaTrialWorkspace) => Object.fromEntries(t.sdda_game_offerings.map((g) => [
    g.game_type, [g.entry_fee_cents, g.feo_allowed ? g.feo_fee_cents : null],
  ]));
  const pricesA = gamePrices(first);
  const pricesB = gamePrices(second);
  const sharedGames = Object.keys(pricesA).filter((game) =>
    JSON.stringify(pricesA[game]) === JSON.stringify(pricesB[game]));
  if (sharedGames.length) {
    const byPrice = new Map<string, string[]>();
    for (const game of sharedGames.sort()) {
      const [regular, feo] = pricesA[game];
      const price = fee(regular ?? 0) + (feo != null ? ' / FEO ' + fee(feo) : '');
      byPrice.set(price, [...(byPrice.get(price) || []), game]);
    }
    const sharedFees: Section = ['Shared Games fees (CAD)', [...byPrice].map(([price, games]) =>
      games.join(', ') + ': ' + price)];
    sections.push(sharedFees);
    form.splice(start.length, 0, sharedFees);
  }
  const offeringRows = (rows: string[]) => rows.map((row) => {
    const values = row.split('  |  ');
    if (values.length >= 3 && sharedGames.some((game) => values[1].startsWith(game + ' • '))) {
      const [game] = values[1].split(' • ');
      values[1] = game + (pricesA[game][1] != null ? ' • FEO available' : '');
    }
    return values.join('  |  ');
  });
  for (const [i, part] of [a, b].entries()) {
    const trialLabel = labels[i];
    const trial = i === 0 ? first : second;
    const other = i === 0 ? b : a;
    for (const section of part.sections.filter(([h]) => h !== 'SDDA entry declaration' && h !== fields.waiver)) {
      const [h, rows] = section;
      if (isOfferings(trial, h)) {
        const offers = offeringRows(rows);
        sections.push([trialLabel + ' · Offerings and judges', offers]);
        form.push([trialLabel + ' · Select runs', offers.map((row) => '[   ]  ' + row)]);
        continue;
      }
      if (section === part.sections[0]) {
        const sharedContact = same(['', rows], ['', other.sections[0][1]]);
        if (sharedContact && i === 1) continue;
        const contact: Section = [sharedContact ? 'Host and secretary' : trialLabel + ' · Host and secretary', rows.slice(2)];
        sections.push(contact);
        form.splice(start.length, 0, contact);
        continue;
      }
      const sharedDetails = other.sections.some((candidate) => same(section, candidate));
      if (sharedDetails && i === 1) continue;
      const item: Section = [sharedDetails ? h : trialLabel + ' · ' + h, rows];
      sections.push(item);
      if (paperPolicy(h) || h.startsWith('Entries •')) form.splice(start.length, 0, item);
    }
  }
  const common = a.form.filter(([h]) => ['Payment', 'SDDA entry declaration', fields.waiver, 'Signature'].includes(h));
  form.push(...common);
  sections.push(...a.sections.filter(([h]) => h === 'SDDA entry declaration' || h === fields.waiver));
  return { sections, form, missing: [...new Set([...a.missing.map((m) => labels[0] + ': ' + m), ...b.missing.map((m) => labels[1] + ': ' + m)])] };
}
