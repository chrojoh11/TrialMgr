'use client';
import EventImport from '../EventImport';
import {calendarDraft} from '@/lib/sdda/eventImport';

import { FormEvent, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Calendar, Plus, X } from 'lucide-react';
import { PawLoader } from '@/components/ui/pawLoader';
import MainLayout from '@/components/layout/mainLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { createSddaTrial } from '@/lib/sdda/trialRepository';
import { isSddaTrialDatePast, type SddaTrialFormat } from '@/lib/sdda/trialSetup';

export default function CreateTrialPage() {
  const router = useRouter();
  const [calendarNumbers,setCalendarNumbers]=useState<Record<string,string>>({});
  const [listing, setListing] = useState('');
  const [name, setName] = useState('');
  const [hostClub, setHostClub] = useState('');
  const [venue, setVenue] = useState('');
  const [dates, setDates] = useState(['']);
  const [trialFormat, setTrialFormat] = useState<SddaTrialFormat>('scent');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pastDateConfirmed, setPastDateConfirmed] = useState(false);
  const pastDates = useMemo(() => dates.filter((date) => isSddaTrialDatePast(date)), [dates]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pastDates.length && !pastDateConfirmed) {
      setError('Confirm that the past trial date is intentional before creating this draft.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const trialId = await createSddaTrial(getSupabaseBrowser(), { name, hostClub, venue, dates, trialFormat });
      if (Object.keys(calendarNumbers).length) {
        try { sessionStorage.setItem('sdda-numbers:'+trialId,JSON.stringify(calendarNumbers)); }
        catch { window.alert('Draft created. Enter trial numbers manually.'); }
      }
      if (listing) {
        try { sessionStorage.setItem('sdda-listing:' + trialId, listing); }
        catch { window.alert('Draft created. Paste the table again on the draft to stage assignments.'); }
      }
      router.push(`/dashboard/trials/${trialId}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create the SDDA trial.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MainLayout title="Create SDDA Trial" breadcrumbItems={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Trials', href: '/dashboard/trials' }, { label: 'Create' }]}>
      <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Create SDDA Trial</h1>
          <p className="mt-1 text-gray-600">Set up a Scent trial, Games trial, or a Combined event with one-to-four days.</p>
        </div>
        <EventImport useCalendar={rows=>{
          const {dates:next,city,numbers}=calendarDraft(rows);
          if(dates.some(Boolean)&&!window.confirm('Replace the selected dates and pending import?'))return 'Dates unchanged.';
          setDates(next);setPastDateConfirmed(false);setListing('');setCalendarNumbers(numbers);
          if(!name.trim())setName('SDDA · '+city+' · '+next[0]);
          return 'Workbook dates filled. Confirm the host, format and venue. Review default numbers after creating the draft.';
        }} apply={(rows,matches,text) => {
          const next = [...new Set(rows.map(row => row.date))].sort();
          if (next.length > 4) throw Error('A draft supports up to four trial days.');
          if (dates.some(Boolean) && dates.join() !== next.join() && !window.confirm('Replace the dates and event format in this form?')) return 'Dates unchanged.';
          const scent = rows.some(row => row.scent.length);
          const games = rows.some(row => row.games.length);
          setDates(next); setPastDateConfirmed(false);
          setTrialFormat(scent && games ? 'combined' : games ? 'games' : 'scent');
          const city = matches[0]?.city;
          if (!name.trim() && city && matches.every(m => m.city === city)) setName('SDDA · ' + city + ' · ' + next[0]);
          setCalendarNumbers({}); setListing(text);
          return 'Dates and format filled. Confirm the host and venue before creating the draft.';
        }} />
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <Card>
          <CardHeader><CardTitle>Trial details</CardTitle><CardDescription>SDDA host and venue information.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div><Label htmlFor="name">Trial name</Label><Input id="name" required minLength={3} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label htmlFor="club">Host club</Label><Input id="club" required minLength={2} maxLength={120} value={hostClub} onChange={(e) => setHostClub(e.target.value)} /></div>
            <div><Label htmlFor="venue">Venue and full address</Label><Input id="venue" required minLength={3} placeholder="Facility name, street address, city, province, postal code" value={venue} onChange={(e) => setVenue(e.target.value)} /><p className="mt-1 text-xs text-gray-500">Shown to competitors on the entry form and trial documents.</p></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Trial format</CardTitle><CardDescription>Choose what this event offers. Combined trials include both regular scent classes and SDDA Games.</CardDescription></CardHeader>
          <CardContent>
            <div role="radiogroup" aria-label="Trial format" className="grid gap-3 md:grid-cols-3">
              {([
                ['scent', 'Scent', 'Started through Elite: Container, Interior, and Exterior.'],
                ['games', 'Games', 'Aerial, Distance, Speed, and Team games.'],
                ['combined', 'Combined', 'Scent classes and Games in the same trial.'],
              ] as const).map(([value, title, description]) => (
                <Label key={value} htmlFor={`format-${value}`} className={`cursor-pointer rounded-lg border p-4 ${trialFormat === value ? 'border-sky-700 bg-sky-50 ring-1 ring-sky-700' : 'bg-white'}`}>
                  <span className="flex items-center gap-2"><input id={`format-${value}`} type="radio" name="trial-format" value={value} checked={trialFormat === value} onChange={() => setTrialFormat(value)} className="h-4 w-4 accent-sky-800" /><span className="font-semibold">{title}</span></span>
                  <span className="mt-2 block text-sm font-normal text-gray-600">{description}</span>
                </Label>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center"><Calendar className="mr-2 h-5 w-5" />Trial days</CardTitle><CardDescription>Select between one and four unique dates.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {dates.map((date, index) => (
              <div key={index} className="flex gap-2">
                <Input type="date" required value={date} onChange={(e) => { setPastDateConfirmed(false); setDates((current) => current.map((value, i) => i === index ? e.target.value : value)); }} />
                {dates.length > 1 && <Button type="button" variant="outline" size="sm" aria-label={`Remove day ${index + 1}`} onClick={() => setDates((current) => current.filter((_, i) => i !== index))}><X className="h-4 w-4" /></Button>}
              </div>
            ))}
            {dates.length < 4 && <Button type="button" variant="outline" onClick={() => setDates((current) => [...current, ''])}><Plus className="mr-2 h-4 w-4" />Add trial day</Button>}
            {pastDates.length > 0 && <div className="rounded-lg border border-amber-400 bg-amber-50 p-4 text-amber-950"><div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">The selected trial date has already passed</p><p className="mt-1 text-sm">Past date{pastDates.length === 1 ? '' : 's'}: {pastDates.join(', ')}. Check the year carefully before continuing.</p><Label className="mt-3 flex cursor-pointer items-start gap-2 font-normal"><input type="checkbox" className="mt-1 h-4 w-4" checked={pastDateConfirmed} onChange={(event) => setPastDateConfirmed(event.target.checked)} /><span>Yes, this is correct. Create an intentional historical or test draft.</span></Label></div></div></div>}
          </CardContent>
        </Card>
        <Alert><AlertDescription>Create the draft with the information you know now. On the next screen you will choose offerings and fees for each day. SDDA trial numbers and judges may be entered later and can be replaced if an assignment changes.</AlertDescription></Alert>
        <div className="flex justify-between">
          <Button type="button" variant="outline" onClick={() => router.push('/dashboard/trials')}><ArrowLeft className="mr-2 h-4 w-4" />Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? <><PawLoader className="mr-2 h-4 w-4" />Creating…</> : 'Create Draft Trial'}</Button>
        </div>
      </form>
    </MainLayout>
  );
}
