'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import MainLayout from '@/components/layout/mainLayout';
import { Button } from '@/components/ui/button';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { getSddaTrialWorkspace, type SddaTrialWorkspace } from '@/lib/sdda/trialRepository';
import { extras, fields, premium, linkedPremium, webLink, type Notes } from '@/lib/sdda/premium';

export default function Page() {
  const { trialId } = useParams<{ trialId: string }>();
  const shared = useSearchParams().get('shared') === '1';
  const [state, set] = useState<{ trial: SddaTrialWorkspace; other?: SddaTrialWorkspace; url?: string; key: string } | null>(null);
  const [error, fail] = useState('');
  const [linkedPrimary, setLinkedPrimary] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const client = getSupabaseBrowser();
    setLinkedPrimary(null);
    if (!shared) void client.rpc('sdda_managed_shared_entry_primary', { target_id: trialId })
      .then(({ data }) => { if (active && typeof data === 'string') setLinkedPrimary(data); });
    const pair = shared ? client.rpc('sdda_public_shared_entry_setup', { primary_id: trialId }) : Promise.resolve({ data: null, error: null });
    Promise.all([getSddaTrialWorkspace(client, trialId), client.auth.getUser(), pair])
      .then(async ([trial, { data }, linked]) => {
        if (linked.error) throw linked.error;
        const second = (linked.data as Array<{ trial_id: string }> | null)?.find((part) => part.trial_id !== trialId);
        if (shared && !second) throw Error('Link two same-day trials with different SDDA numbers before preparing a shared premium.');
        const other = second ? await getSddaTrialWorkspace(client, second.trial_id) : undefined;
        const url = other ? window.location.origin + '/sdda-entry/' + trialId + '?shared=1' : undefined;
        if (!data.user) throw Error('Please sign in again.');
        if (active) set({ trial, other, url, key: 'sdda:premium:1:' + data.user.id + ':' + trialId + (other ? ':' + other.id : '') });
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [trialId, shared]);
  return (
    <MainLayout title="Premium List">
      <div className="mx-auto max-w-6xl space-y-5 p-4">
        <Link className="text-sm underline" href={'/dashboard/trials/' + trialId}>
          ← Trial setup
        </Link>
        {!shared && <section aria-label="Same-day linked trials" className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <h2 className="font-semibold">Running two SDDA trials on the same day?</h2>
          {linkedPrimary ? <>
            <p className="text-sm">This trial is linked. Use the shared documents to list both trial numbers and give competitors one online entry link.</p>
            <Button asChild><Link href={'/dashboard/trials/' + linkedPrimary + '/premium?shared=1'}>Open shared premium and paper form</Link></Button>
          </> : <p className="text-sm">Link your trials in Trial setup first, then return here for the combined documents.</p>}
          <details open={!linkedPrimary} className="rounded-lg border border-blue-200 bg-white p-3">
            <summary className="cursor-pointer font-semibold">How to link two trials</summary>
            <p className="mt-2 text-sm">Both trials must have the same single date, different SDDA trial numbers, and the same owner. A shared form currently supports two trials.</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              <li><strong>If the second trial doesn’t exist:</strong> Open the first trial’s <strong>Trial setup → Trial operations → Duplicate as linked trial</strong>. Enter the new SDDA trial number, then choose <strong>Create linked draft</strong>. TrialDesk links the two automatically.</li>
              <li><strong>If both trials already exist:</strong> In the first trial, go to <strong>Trial setup → Trial operations → Link a second same-day trial</strong>. Enter the other <strong>SDDA trial number</strong> and choose <strong>Search trials</strong>. Check the matching trial’s name and date, select it if there is more than one match, then choose <strong>Link trials</strong>.</li>
              <li>From either trial, open <strong>Trial operations → Linked same-day trials → Shared premium and paper form</strong>. Use the shared online link shown there for both trials.</li>
            </ol>
          </details>
        </section>}
        {state?.trial.id === trialId ? (
          <Editor key={state.key} storage={state.key} trial={state.trial} other={state.other} url={state.url} />
        ) : (
          error || 'Loading premium…'
        )}
      </div>
    </MainLayout>
  );
}
function Editor({ trial, other, url, storage }: { trial: SddaTrialWorkspace; other?: SddaTrialWorkspace; url?: string; storage: string }) {
  const [initial] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) || '{}') || {};
    } catch {
      return { error: 'Unable to load this browser’s draft.' };
    }
  });
  const [notes, edit] = useState<Notes>(initial.notes || {});
  const [saved, save] = useState(initial.ready || '');
  const [message, status] = useState(initial.error || '');
  const [paper, toggle] = useState(false);
  const data = other && url ? linkedPremium(trial, other, notes, url) : premium(trial, notes);
  const snapshot = JSON.stringify(data);
  const ready = !data.missing.length && saved === snapshot;
  function persist(mark: boolean) {
    try {
      const stamp = mark ? snapshot : '';
      localStorage.setItem(storage, JSON.stringify({ notes, ready: stamp }));
      save(stamp);
      status(mark ? 'Saved for review.' : 'Draft saved in this browser.');
    } catch {
      status('Could not save. Check browser storage.');
    }
  }
  async function download(form: boolean) {
    try {
      const { premiumPdf } = await import('@/lib/sdda/premiumPdf');
      const bytes = await premiumPdf(data, form, ready);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
      a.download =
        [
          'SDDA',
          trial.sdda_trial_days[0]?.trial_date,
          form ? 'Entry' : 'Premium',
          ready ? 'Review' : 'Draft',
        ].join('-') + '.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      status('PDF failed. ' + (e instanceof Error ? e.message : 'Check the entered text.'));
    }
  }
  return (
    <>
      <h1 className="mt-4 font-serif text-3xl">Premium List · {trial.name}{other ? ' / ' + other.name : ''}</h1>
      {other && url && <section aria-label="How to use the shared forms" className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
        <h2 className="font-semibold">One premium and entry form for both trial numbers</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Complete the host details below. Matching details and fees appear once; offerings and judges are listed under each trial number.</li>
          <li>Use <strong>Premium preview</strong> and <strong>Paper entry form</strong> to review both documents. Then download both together or the paper form by itself.</li>
          <li>Use the <strong>shared online entry form</strong> for competitors entering either or both trials. Downloading the documents does not publish them or open entries.</li>
        </ol>
        <a className="inline-block text-sm font-semibold underline" href={url} target="_blank" rel="noreferrer">Open shared online entry form ↗</a>
      </section>}
      <p className="text-sm">
        Save judges, fees, dates and policies in trial setup before opening this page. Premium notes
        and review status are saved only in this browser for your account.
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="text-lg font-semibold">Host details</h2>
          <p className="text-sm">
            Put each web link on its own line, starting with https://. The SDDA declaration is
            included automatically. Add the club’s own waiver separately.
          </p>
          {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
            <label key={k} className="block text-sm font-medium">
              {fields[k]}
              {k === 'welcome' ? ' (optional)' : ''}
              <textarea
                className="mt-1 block w-full rounded-md border p-2 font-normal"
                rows={k === 'waiver' ? 5 : 2}
                value={notes[k] || ''}
                onChange={(e) => {
                  edit({ ...notes, [k]: e.target.value });
                  status('Unsaved changes');
                }}
              />
            </label>
          ))}
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer font-semibold">
              Directions, local amenities and more (optional)
            </summary>
            <p className="mt-2 text-sm">
              GPS directions use the venue unless you give a more precise address. Check the map
              before sharing.
            </p>
            {(Object.keys(extras) as (keyof typeof extras)[]).map((k) => (
              <label key={k} className="mt-3 block text-sm font-medium">
                {extras[k]}
                <textarea
                  rows={k === 'nearby' ? 4 : 2}
                  className="mt-1 block w-full rounded-md border p-2 font-normal"
                  placeholder={
                    k === 'nearby'
                      ? 'Pet-friendly hotels, restaurants, fuel, groceries and pet supplies. Add each link on a separate line.'
                      : k === 'gps'
                        ? trial.venue || ''
                        : undefined
                  }
                  value={notes[k] || ''}
                  onChange={(e) => {
                    edit({ ...notes, [k]: e.target.value });
                    status('Unsaved changes');
                  }}
                />
              </label>
            ))}
          </details>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => persist(false)}>
              Save Draft
            </Button>
            <Button disabled={!!data.missing.length} onClick={() => persist(true)}>
              Mark ready for review
            </Button>
          </div>
          <p role="status" className="text-sm font-semibold">
            {message}
          </p>
          {data.missing.length > 0 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm">
              Complete before review — {data.missing.join(', ')}.
            </p>
          )}
          <p className="text-sm">
            Review all fees and wording before submission. This does not publish the premium or open
            entries. Wait for SDDA approval and Registered Participant notification before opening
            entries. Allow three days after SDDA notifies Registered Participants before public
            distribution.{' '}
            <a className="underline" href="https://www.sdda.ca/front-page/hosting-a-trial/">
              Hosting guidance
            </a>
          </p>
        </section>
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download(false)}>Download Premium PDF + form</Button>
            <Button variant="outline" onClick={() => download(true)}>
              Download form only
            </Button>
          </div>
          <div className="flex gap-2">
            {['Premium preview', 'Paper entry form'].map((v, i) => (
              <Button
                key={v}
                variant={paper === !!i ? 'default' : 'outline'}
                onClick={() => toggle(!!i)}
              >
                {v}
              </Button>
            ))}
          </div>
          <article className="overflow-hidden rounded-xl border bg-white shadow-sm">
            <div className="bg-[#203e54] px-6 py-4 text-sm font-semibold tracking-wide text-white">
              SDDA / {paper ? 'Paper entry form' : 'Premium list'} ·{' '}
              {ready ? 'Ready for review' : 'Draft'}
            </div>
            <div className="space-y-5 p-6 [overflow-wrap:anywhere]">
              {(paper ? data.form : data.sections).map(([h, rows], i) => (
                <section key={i}>
                  <h3 className="mb-1 font-semibold text-teal-800">{h}</h3>
                  {rows.map((r, j) => {
                    const link = webLink(r);
                    return (
                      <p key={j} className="whitespace-pre-wrap py-1 text-sm">
                        {link ? (
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-800 underline"
                          >
                            {link.label}
                          </a>
                        ) : (
                          r
                        )}
                      </p>
                    );
                  })}
                </section>
              ))}
            </div>
          </article>
        </section>
      </div>
    </>
  );
}
