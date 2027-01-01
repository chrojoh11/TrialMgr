import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { linkedPremium, premium } from './premium';
import { premiumPdf } from './premiumPdf';
import type { SddaTrialWorkspace } from './trialRepository';
const trial = {
  name: 'Sample',
  host_club: 'Sample Club',
  secretary_name: 'Renée',
  secretary_email: 'test@example.org',
  venue: 'Hall',
  timezone: 'America/Edmonton',
  entry_open_at: '2027-01-01T20:00Z',
  general_entry_open_at: '2027-01-05T20:00Z',
  entry_close_at: '2027-02-01T20:00Z',
  payment_instructions: 'Cheque',
  cancellation_policy: 'Contact secretary',
  sdda_trial_days: [
    {
      id: 'a',
      day_number: 1,
      trial_date: '2027-03-13',
      sdda_trial_number: '3405',
      judge_name: 'Default',
    },
  ],
  sdda_trial_offerings: [],
  sdda_game_offerings: [
    {
      trial_day_id: 'a',
      game_type: 'Team',
      judge_name: 'Override',
      entry_fee_cents: 1500,
      feo_allowed: true,
      feo_fee_cents: 500,
    },
  ],
} as unknown as SddaTrialWorkspace;
const notes = { schedule: '9 am', entry: 'Mail', season: 'Contact host', waiver: 'Sample terms' };
test('linked premium and paper form list shared prices once and keep each trial judge', () => {
  const second = {
    ...trial, name: 'Sample second trial',
    sdda_trial_days: [{ ...trial.sdda_trial_days[0], id: 'b', sdda_trial_number: '3406' }],
    sdda_game_offerings: [{ ...trial.sdda_game_offerings[0], trial_day_id: 'b', judge_name: 'Second judge' }],
  };
  const url = 'https://example.org/entry?shared=1';
  const result = linkedPremium(trial, second, notes, url);
  for (const document of [result.sections, result.form]) {
    const body = JSON.stringify(document);
    assert.equal(body.split('$15.00').length - 1, 1);
    assert.equal(body.split('Cheque').length - 1, 1);
    assert.equal(body.split(url).length - 1, 1);
    assert.match(body, /#3405[^\]]*Override/);
    assert.match(body, /#3406[^\]]*Second judge/);
  }
  second.sdda_game_offerings[0].entry_fee_cents = 2200;
  for (const document of Object.values(linkedPremium(trial, second, notes, url)).slice(0, 2)) {
    assert.match(JSON.stringify(document), /#3405.*Team.*\$15\.00/);
    assert.match(JSON.stringify(document), /#3406.*Team.*\$22\.00/);
  }
});
test('premium resolves per-run assignments and Games pricing', () => {
  const result = premium(trial, notes);
  assert.deepEqual(result.missing, []);
  assert.match(JSON.stringify(result.form), /3405.*Team.*\$15.00.*FEO \$5.00.*Override/);
  assert.ok(premium({ ...trial, name: 'TBA' }, {}).missing.includes('Trial name'));
  assert.ok(premium(trial, {}).missing.includes('Host agreement and waiver'));
});
test('PDF includes a separate printable form and paginates long notes', async () => {
  const result = premium(trial, { ...notes, welcome: 'Long text '.repeat(900) });
  const count = async (form: boolean) =>
    (await PDFDocument.load(await premiumPdf(result, form, false))).getPageCount();
  const paper = await count(true);
  assert.ok(paper >= 1);
  assert.ok((await count(false)) >= paper + 2);
});
test('directions, nearby services and safe PDF annotations', async () => {
  const result = premium(trial, {
    ...notes,
    gps: '22 Main & Lake',
    nearby: 'Hotel\nhttps://example.org/stay',
    vet: 'Clinic',
    parking: 'Use north gate',
    additional: 'javascript:alert(1)',
  });
  const rows = result.sections.flatMap((s) => s[1]);
  assert.ok(
    rows.includes('https://www.google.com/maps/dir/?api=1&destination=22%20Main%20%26%20Lake')
  );
  assert.ok(rows.includes('Use north gate'));
  assert.ok(rows.includes('Clinic'));
  assert.ok(result.form.flatMap((s) => s[1]).some((r) => r.includes('under 16')));
  const doc = await PDFDocument.load(await premiumPdf(result, false, true));
  const links = doc.getPages().flatMap(
    (p) =>
      p.node
        .Annots()
        ?.asArray()
        .map((a) => String(doc.context.lookup(a))) || []
  );
  assert.equal(links.length, 3);
  assert.ok(links.some((l) => l.includes('example.org/stay')));
  assert.ok(links.some((l) => l.includes('google.com/maps')));
});
test('SDDA declaration and host terms appear in both documents', () => {
  const data = premium({ ...trial, additional_entry_terms: 'Site terms' }, notes);
  for (const doc of [data.sections, data.form]) {
    const rows = doc.flatMap((section) => section[1]);
    assert.ok(rows.includes('Site terms'));
    assert.ok(rows.some((r) => r.includes('indemnify and hold harmless the SDDA')));
    assert.ok(!rows.some((r) => /c-wags/i.test(r)));
  }
});
