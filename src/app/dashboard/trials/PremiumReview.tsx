'use client';
import { useState } from 'react';
import { premiumFees } from '@/lib/sdda/eventImport';

type Fee = 'componentFee' | 'threeComponentFee' | 'eliteFee';
type Policy = 'paymentInstructions' | 'cancellationPolicy' | 'additionalEntryTerms';
export default function PremiumReview({
  mode,
  apply,
}: {
  mode: 'fees' | 'terms';
  apply: (key: Fee | Policy, value: string) => void;
}) {
  const [source, setSource] = useState('');
  const [section, setSection] = useState('');
  const [note, setNote] = useState('');
  const amounts = premiumFees(source);
  const labels: Record<Fee | Policy, string> = {
    componentFee: 'Single component',
    threeComponentFee: 'Three components',
    eliteFee: 'Elite',
    paymentInstructions: 'Payment instructions',
    cancellationPolicy: 'Cancellation policy',
    additionalEntryTerms: 'Additional entry terms',
  };
  const keys: (Fee | Policy)[] =
    mode === 'fees'
      ? ['componentFee', 'threeComponentFee', 'eliteFee']
      : ['paymentInstructions', 'cancellationPolicy', 'additionalEntryTerms'];
  const [field, setField] = useState(keys[0]);
  return (
    <details className="rounded-lg border bg-slate-50 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {mode === 'fees' ? 'Review premium fees' : 'Review premium policies'}
      </summary>
      <p className="my-2">
        Paste the relevant paragraph from the approved premium. Check the full wording and
        destination before filling a blank field. Save this section before moving on.
      </p>
      <textarea
        aria-label="Premium excerpt"
        rows={4}
        className="w-full rounded border p-2"
        value={source}
        onChange={(e) => {
          setSource(e.target.value);
          setSection('');
          setNote('');
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Destination field"
          className="rounded border p-2"
          value={field}
          onChange={(e) => {
            setField(e.target.value as Fee | Policy);
            setNote('');
          }}
        >
          {keys.map((k) => (
            <option key={k} value={k}>
              {labels[k]}
            </option>
          ))}
        </select>
        {mode === 'fees' && (
          <select
            className="rounded border p-2"
            aria-label="Premium amount"
            value={section}
            onChange={(e) => setSection(e.target.value)}
          >
            <option value="">Choose a dollar amount</option>
            {amounts.map((v) => (
              <option value={v} key={v}>
                ${v}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="rounded bg-slate-800 px-3 py-2 text-white disabled:opacity-50"
          disabled={mode === 'fees' ? !section : !source.trim()}
          onClick={() => {
            try {
              apply(field, mode === 'fees' ? section : source.trim());
              setNote(labels[field] + ' filled. Review and save below.');
            } catch (e) {
              setNote((e as Error).message);
            }
          }}
        >
          Fill blank field
        </button>
      </div>
      <p role="status">{note}</p>
    </details>
  );
}
