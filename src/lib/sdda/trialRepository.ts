import type { SupabaseClient } from '@supabase/supabase-js';
import {
  validateSddaTrialSetup,
  type SddaTrialSetupInput,
  type SddaTrialStatus,
  type SddaTrialFormat,
} from './trialSetup';
import {
  offeringKey,
  parseOfferingKey,
  type SddaLevel,
  type SddaComponent,
  type SddaStream,
} from './offerings';
import type { SddaCsvEntry } from './entryCsv';
import type { SddaRunGroup } from './domain';
import { SDDA_JUDGE_DIRECTORY_FALLBACK, type SddaJudge } from './judgeDirectory';
export type { SddaJudge } from './judgeDirectory';

export interface SddaTrialSummary {
  id: string;
  name: string;
  host_club: string;
  venue: string | null;
  status: SddaTrialStatus;
  created_at: string;
  trial_format: SddaTrialFormat;
  sdda_trial_days: Array<{ day_number: number; trial_date: string; sdda_trial_number?: string | null }>;
}

export async function listActiveSddaJudges(client: SupabaseClient): Promise<SddaJudge[]> {
  const { data, error } = await client
    .from('sdda_judges')
    .select('sdda_contact_id,display_name,source_checked_on')
    .eq('active', true)
    .order('display_name');
  if (error && /sdda_judges|schema cache|relation .* does not exist/i.test(error.message)) {
    return SDDA_JUDGE_DIRECTORY_FALLBACK;
  }
  if (error) throw new Error(`SDDA judge directory could not be loaded: ${error.message}`);
  return (data || []) as SddaJudge[];
}

export interface SddaTrialOffering {
  id: string;
  trial_day_id: string;
  level: SddaLevel;
  component: SddaComponent;
  stream: SddaStream;
  sdda_trial_number: string | null;
  judge_name: string | null;
  capacity: number | null;
  feo_allowed: boolean;
}

export const SDDA_RUNNING_ORDER_RUN_SELECT =
  'id,trial_day_id,level,component,stream,run_group,selection_status,running_position,move_up_from_run_id,move_up_from_level,move_up_approved_at,created_at,sdda_trial_days(day_number,trial_date),sdda_entries!inner(id,handler_name,dog_id,formal_alerts,reactivity,confirmation_status,sdda_dogs(call_name,registered_name,breed,sdda_registration_number))';

export const SDDA_GAME_TYPES = ['Aerial', 'Distance', 'Speed', 'Team'] as const;
export type SddaGameType = (typeof SDDA_GAME_TYPES)[number];

export interface SddaGameOffering {
  id: string;
  trial_day_id: string;
  game_type: SddaGameType;
  sdda_trial_number: string | null;
  judge_name: string | null;
  capacity: number | null;
  entry_fee_cents: number;
  feo_fee_cents: number;
  feo_allowed: boolean;
}

export interface SddaTrialWorkspace extends SddaTrialSummary {
  timezone: string;
  entry_open_at: string | null;
  general_entry_open_at: string | null;
  entry_close_at: string | null;
  scent_component_fee_cents: number;
  scent_three_component_fee_cents: number;
  elite_fee_cents: number;
  secretary_name: string | null;
  secretary_email: string | null;
  secretary_phone: string | null;
  payment_instructions: string | null;
  cancellation_policy: string | null;
  additional_entry_terms: string | null;
  volunteer_section_enabled: boolean;
  volunteer_tasks: string[];
  workbook_source_url: string | null;
  workbook_filename: string | null;
  workbook_sha256: string | null;
  workbook_storage_path: string | null;
  workbook_pinned_at: string | null;
  workbook_proofed_at: string | null;
  sdda_trial_days: Array<{
    id: string;
    day_number: number;
    trial_date: string;
    sdda_trial_number: string | null;
    judge_name: string | null;
    entries_open: boolean;
  }>;
  sdda_trial_offerings: SddaTrialOffering[];
  sdda_game_offerings: SddaGameOffering[];
}

export interface SddaRosterDog {
  id: string;
  call_name: string;
  registered_name: string | null;
  sdda_registration_number: string | null;
  registration_pending: boolean;
  breed: string | null;
}

type RunWithEntry = Record<string, unknown> & {
  sdda_entries?: Record<string, unknown> | Array<Record<string, unknown>> | null;
};

async function attachRosterDogsToRuns<T>(
  client: SupabaseClient,
  trialId: string,
  runs: T[]
): Promise<T[]> {
  if (!runs.length) return runs;
  const { data: dogs, error } = await client.rpc('sdda_trial_roster_dogs', {
    target_trial_id: trialId,
  });
  if (error) throw new Error(`Run dogs could not be loaded: ${error.message}`);
  const dogById = new Map(((dogs || []) as SddaRosterDog[]).map((dog) => [dog.id, dog]));

  return runs.map((run) => {
    const runRecord = run as RunWithEntry;
    const entries = Array.isArray(runRecord.sdda_entries)
      ? runRecord.sdda_entries
      : runRecord.sdda_entries
        ? [runRecord.sdda_entries]
        : [];
    const hydrated = entries.map((entry) => ({
      ...entry,
      sdda_dogs: dogById.get(String(entry.dog_id)) || null,
    }));
    return {
      ...runRecord,
      sdda_entries: Array.isArray(runRecord.sdda_entries) ? hydrated : hydrated[0] || null,
    } as T;
  });
}

export interface SddaRosterEntry {
  id: string;
  dog_id: string;
  handler_name: string;
  handler_email: string | null;
  handler_phone: string | null;
  handler_address: string | null;
  participant_number: string | null;
  stream: string;
  formal_alerts: string | null;
  reactivity: string | null;
  title_watch_note: string | null;
  volunteer_preferences: string[];
  reported_advanced_gold_count: number | null;
  reported_excellent_gold_count: number | null;
  reported_elite_gold_count: number | null;
  reported_gold_acknowledged: boolean;
  reported_gold_declared_at: string | null;
  entry_status: string;
  confirmation_status: string;
  confirmation_code: string;
  submitted_at: string | null;
  source: string | null;
  created_at: string;
  sdda_dogs: SddaRosterDog | null;
  sdda_runs: Array<{
    id: string;
    entry_id: string;
    trial_day_id: string;
    level: string;
    component: string;
    stream: string;
    run_group: string;
    selection_status: string;
    running_position: number | null;
    move_up_from_level: string | null;
    move_up_approved_at: string | null;
  }>;
  sdda_game_runs: Array<{
    id: string;
    entry_id: string;
    trial_day_id: string;
    offering_id: string;
    entry_type: string;
    selection_status: string;
    requested_team_partner: string | null;
    aerial_division: string | null;
    sdda_game_offerings: { id: string; game_type: string } | null;
  }>;
}

export async function listSddaTrials(client: SupabaseClient): Promise<SddaTrialSummary[]> {
  const { data, error } = await client
    .from('sdda_trials')
    .select(
      'id,name,host_club,venue,status,created_at,trial_format,sdda_trial_days(day_number,trial_date,sdda_trial_number)'
    )
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as SddaTrialSummary[];
}

export async function createSddaTrial(client: SupabaseClient, input: SddaTrialSetupInput) {
  const setup = validateSddaTrialSetup(input);
  const request = {
    trial_name: setup.name,
    trial_host_club: setup.hostClub,
    trial_venue: setup.venue || '',
    trial_dates: setup.dates,
  };
  const { data, error } = await client.rpc('sdda_create_trial', {
    ...request,
    requested_trial_format: setup.trialFormat,
  });
  if (
    error &&
    setup.trialFormat === 'scent' &&
    /function|schema cache|requested_trial_format/i.test(error.message)
  ) {
    const legacy = await client.rpc('sdda_create_trial', request);
    if (legacy.error || !legacy.data) {
      throw new Error(legacy.error?.message || 'Unable to create the SDDA trial.');
    }
    return legacy.data as string;
  }
  if (
    error &&
    setup.trialFormat !== 'scent' &&
    /function|schema cache|requested_trial_format/i.test(error.message)
  ) {
    throw new Error(
      'Games support is ready in the application, but SDDA database migration 0018 must be applied before creating a Games or Combined trial.'
    );
  }
  if (error || !data) throw new Error(error?.message || 'Unable to create the SDDA trial.');
  return data as string;
}

export async function copySddaTrial(
  client: SupabaseClient,
  sourceTrialId: string,
  name: string,
  dates: string[]
) {
  const { data, error } = await client.rpc('sdda_copy_trial', {
    source_trial_id: sourceTrialId,
    requested_name: name,
    requested_dates: dates,
  });
  if (error || !data) throw new Error(error?.message || 'Unable to copy the SDDA trial.');
  return data as string;
}

export async function deleteSddaDraftTrial(client: SupabaseClient, trialId: string) {
  const { error } = await client.rpc('sdda_delete_draft_trial', {
    target_trial_id: trialId,
  });
  if (error) throw new Error(error.message);
}

export async function setSddaTrialEntryStatus(
  client: SupabaseClient,
  trialId: string,
  status: 'entries_open' | 'entries_closed'
) {
  const { data: before, error: readError } = await client
    .from('sdda_trials')
    .select('status')
    .eq('id', trialId)
    .single();
  if (readError) throw new Error(readError.message);
  const { error } = await client.from('sdda_trials').update({ status }).eq('id', trialId);
  if (error) throw new Error(error.message);
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user)
    throw new Error(authError?.message || 'Signed-in user required.');
  const { error: auditError } = await client.from('sdda_audit_records').insert({
    trial_id: trialId,
    actor_id: authData.user.id,
    action: status === 'entries_open' ? 'trial.entries_opened' : 'trial.entries_closed',
    entity_type: 'sdda_trial',
    entity_id: trialId,
    before_state: { status: before.status },
    after_state: { status },
  });
  if (auditError)
    throw new Error(`Entry status changed, but audit recording failed: ${auditError.message}`);
}

export async function setSddaTrialDayEntriesOpen(
  client: SupabaseClient,
  trialDayId: string,
  open: boolean
) {
  const { error } = await client.rpc('sdda_set_trial_day_entries_open', {
    target_trial_day_id: trialDayId,
    requested_open: open,
  });
  if (error) throw new Error(error.message);
}

export interface SddaTrialTeamMember {
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: 'owner' | 'secretary' | 'assistant' | 'viewer';
  is_owner: boolean;
}

export async function listSddaTrialTeam(client: SupabaseClient, trialId: string) {
  const { data, error } = await client.rpc('sdda_list_trial_team', { target_trial_id: trialId });
  if (error) throw new Error(error.message);
  return (data || []) as SddaTrialTeamMember[];
}

export async function addSddaTrialTeamMember(
  client: SupabaseClient,
  trialId: string,
  email: string,
  role: 'secretary' | 'assistant' | 'viewer'
) {
  const { error } = await client.rpc('sdda_add_trial_team_member', {
    target_trial_id: trialId,
    member_email: email,
    requested_role: role,
  });
  if (error) throw new Error(error.message);
}

export async function removeSddaTrialTeamMember(
  client: SupabaseClient,
  trialId: string,
  userId: string
) {
  const { error } = await client.rpc('sdda_remove_trial_team_member', {
    target_trial_id: trialId,
    member_user_id: userId,
  });
  if (error) throw new Error(error.message);
}

export async function getSddaTrialWorkspace(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_trials')
    .select(
      'id,name,host_club,venue,timezone,entry_open_at,general_entry_open_at,entry_close_at,status,created_at,trial_format,scent_component_fee_cents,scent_three_component_fee_cents,elite_fee_cents,secretary_name,secretary_email,secretary_phone,payment_instructions,cancellation_policy,additional_entry_terms,volunteer_section_enabled,volunteer_tasks,workbook_source_url,workbook_filename,workbook_sha256,workbook_storage_path,workbook_pinned_at,workbook_proofed_at,sdda_trial_days(id,day_number,trial_date,sdda_trial_number,judge_name,entries_open),sdda_trial_offerings(id,trial_day_id,level,component,stream,sdda_trial_number,judge_name,capacity,feo_allowed),sdda_game_offerings(id,trial_day_id,game_type,sdda_trial_number,judge_name,capacity,entry_fee_cents,feo_fee_cents,feo_allowed)'
    )
    .eq('id', trialId)
    .single();
  if (error || !data) throw new Error(error?.message || 'SDDA trial not found.');
  return data as SddaTrialWorkspace;
}

export async function saveSddaTrialPricing(
  client: SupabaseClient,
  trialId: string,
  pricing: { componentFeeCents: number; threeComponentFeeCents: number; eliteFeeCents: number }
) {
  const { error } = await client.rpc('sdda_set_trial_pricing', {
    target_trial_id: trialId,
    requested_component_fee_cents: pricing.componentFeeCents,
    requested_three_component_fee_cents: pricing.threeComponentFeeCents,
    requested_elite_fee_cents: pricing.eliteFeeCents,
  });
  if (error) throw new Error(error.message);
}

export async function saveSddaTrialDayDetails(
  client: SupabaseClient,
  trialDayId: string,
  details: { trialDate: string; trialNumber: string; judgeName: string }
) {
  const { error } = await client.rpc('sdda_update_trial_day_schedule', {
    target_trial_day_id: trialDayId,
    requested_trial_date: details.trialDate,
    requested_trial_number: details.trialNumber,
    requested_judge_name: details.judgeName,
  });
  if (error) throw new Error(error.message);
}

export async function replaceSddaTrialDaySchedule(
  client: SupabaseClient,
  trialId: string,
  dates: string[]
) {
  const { error } = await client.rpc('sdda_replace_trial_day_schedule', {
    target_trial_id: trialId,
    requested_days: dates,
  });
  if (error) throw new Error(error.message);
}

export async function saveSddaTrialPublicDetails(
  client: SupabaseClient,
  trialId: string,
  details: {
    secretaryName: string;
    secretaryEmail: string;
    secretaryPhone: string;
    paymentInstructions: string;
    cancellationPolicy: string;
    additionalEntryTerms: string;
  }
) {
  const { error } = await client.rpc('sdda_update_trial_public_details', {
    target_trial_id: trialId,
    requested_secretary_name: details.secretaryName,
    requested_secretary_email: details.secretaryEmail,
    requested_secretary_phone: details.secretaryPhone,
    requested_payment_instructions: details.paymentInstructions,
    requested_cancellation_policy: details.cancellationPolicy,
  });
  if (error) throw new Error(error.message);

  const { error: termsError } = await client.rpc('sdda_update_trial_additional_entry_terms', {
    target_trial_id: trialId,
    requested_additional_entry_terms: details.additionalEntryTerms,
  });
  if (termsError) throw new Error(termsError.message);
}

export async function saveSddaTrialEntrySchedule(
  client: SupabaseClient,
  trialId: string,
  generalOpenAt: string,
  closeAt: string,
  timeZone: string
) {
  const { error } = await client.rpc('sdda_set_entry_schedule', {
    target_trial_id: trialId,
    requested_general_open_local: generalOpenAt,
    requested_close_local: closeAt,
    requested_timezone: timeZone,
  });
  if (error) throw new Error(error.message);
}

export async function saveSddaTrialVolunteerOptions(
  client: SupabaseClient,
  trialId: string,
  enabled: boolean,
  tasks: string[]
) {
  const { error } = await client.rpc('sdda_update_trial_volunteer_options', {
    target_trial_id: trialId,
    requested_enabled: enabled,
    requested_tasks: tasks,
  });
  if (error) throw new Error(error.message);
}

export function gameOfferingKey(trialDayId: string, gameType: SddaGameType) {
  return `${trialDayId}|${gameType}`;
}

export async function saveSddaGameOfferings(
  client: SupabaseClient,
  trialId: string,
  current: SddaGameOffering[],
  selectedKeys: Set<string>,
  configuration: Record<
    string,
    Pick<
      SddaGameOffering,
      | 'sdda_trial_number'
      | 'judge_name'
      | 'capacity'
      | 'entry_fee_cents'
      | 'feo_fee_cents'
      | 'feo_allowed'
    >
  >
) {
  const currentKeys = new Map(
    current.map((offering) => [
      gameOfferingKey(offering.trial_day_id, offering.game_type),
      offering,
    ])
  );
  const removeIds = [...currentKeys]
    .filter(([key]) => !selectedKeys.has(key))
    .map(([, offering]) => offering.id);
  const selected = [...selectedKeys].map((key) => {
    const separator = key.indexOf('|');
    return {
      trial_id: trialId,
      trial_day_id: key.slice(0, separator),
      game_type: key.slice(separator + 1) as SddaGameType,
      sdda_trial_number: configuration[key]?.sdda_trial_number?.trim() || null,
      judge_name: configuration[key]?.judge_name || null,
      capacity: configuration[key]?.capacity || null,
      entry_fee_cents: configuration[key]?.entry_fee_cents || 0,
      feo_fee_cents: configuration[key]?.feo_fee_cents || 0,
      feo_allowed: configuration[key]?.feo_allowed || false,
      updated_at: new Date().toISOString(),
    };
  });
  if (removeIds.length) {
    const { error } = await client
      .from('sdda_game_offerings')
      .delete()
      .eq('trial_id', trialId)
      .in('id', removeIds);
    if (error) throw new Error(error.message);
  }
  if (selected.length) {
    const { error } = await client
      .from('sdda_game_offerings')
      .upsert(selected, { onConflict: 'trial_day_id,game_type' });
    if (error) throw new Error(error.message);
  }
}

export async function saveSddaTrialOfferings(
  client: SupabaseClient,
  trialId: string,
  current: SddaTrialOffering[],
  selectedKeys: Set<string>,
  configuration?: Record<
    string,
    {
      sdda_trial_number: string | null;
      judge_name: string | null;
      capacity: number | null;
      feo_allowed: boolean;
    }
  >
) {
  const currentKeys = new Map(
    current.map((offering) => [
      offeringKey({
        trialDayId: offering.trial_day_id,
        level: offering.level,
        component: offering.component,
        stream: offering.stream,
      }),
      offering,
    ])
  );
  const removeIds = [...currentKeys]
    .filter(([key]) => !selectedKeys.has(key))
    .map(([, value]) => value.id);
  const additions = [...selectedKeys].filter((key) => !currentKeys.has(key)).map(parseOfferingKey);

  if (removeIds.length) {
    const { error } = await client
      .from('sdda_trial_offerings')
      .delete()
      .eq('trial_id', trialId)
      .in('id', removeIds);
    if (error) throw new Error(error.message);
  }
  const rows = configuration
    ? [...selectedKeys].map(parseOfferingKey).filter((item) => {
        const key = offeringKey(item);
        const existing = currentKeys.get(key);
        const configured = configuration[`${item.trialDayId}|${item.level}|${item.component}`];
        const judgeName = configured?.judge_name || null;
        const trialNumber = configured?.sdda_trial_number?.trim() || null;
        const capacity = configured?.capacity || null;
        const feoAllowed = configured?.feo_allowed || false;
        return (
          !existing ||
          (existing.sdda_trial_number || null) !== trialNumber ||
          (existing.judge_name || null) !== judgeName ||
          existing.capacity !== capacity ||
          Boolean(existing.feo_allowed) !== feoAllowed
        );
      })
    : additions;
  if (rows.length) {
    const values = rows.map((item) => ({
      trial_id: trialId,
      trial_day_id: item.trialDayId,
      level: item.level,
      component: item.component,
      stream: item.stream,
      ...(configuration
        ? {
            sdda_trial_number:
              configuration[
                `${item.trialDayId}|${item.level}|${item.component}`
              ]?.sdda_trial_number?.trim() || null,
            judge_name:
              configuration[`${item.trialDayId}|${item.level}|${item.component}`]?.judge_name ||
              null,
            capacity:
              configuration[`${item.trialDayId}|${item.level}|${item.component}`]?.capacity || null,
            feo_allowed:
              configuration[`${item.trialDayId}|${item.level}|${item.component}`]?.feo_allowed ||
              false,
          }
        : {}),
    }));
    const request = configuration
      ? client
          .from('sdda_trial_offerings')
          .upsert(values, { onConflict: 'trial_day_id,level,component,stream' })
      : client.from('sdda_trial_offerings').insert(values);
    const { error } = await request;
    if (error) throw new Error(error.message);
  }
}

export async function listSddaEntries(
  client: SupabaseClient,
  trialId: string
): Promise<SddaRosterEntry[]> {
  const { data: entries, error } = await client
    .from('sdda_entries')
    .select(
      'id,dog_id,handler_name,handler_email,handler_phone,handler_address,participant_number,stream,formal_alerts,reactivity,title_watch_note,volunteer_preferences,reported_advanced_gold_count,reported_excellent_gold_count,reported_elite_gold_count,reported_gold_acknowledged,reported_gold_declared_at,entry_status,confirmation_status,confirmation_code,submitted_at,source,created_at'
    )
    .eq('trial_id', trialId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  if (!entries?.length) return [];

  const dogIds = [...new Set(entries.map((entry) => entry.dog_id))];
  const entryIds = entries.map((entry) => entry.id);
  const [
    { data: dogs, error: dogsError },
    { data: runs, error: runsError },
    { data: gameRuns, error: gamesError },
  ] = await Promise.all([
    client.rpc('sdda_trial_roster_dogs', { target_trial_id: trialId }),
    client
      .from('sdda_runs')
      .select(
        'id,entry_id,trial_day_id,level,component,stream,run_group,selection_status,running_position,move_up_from_level,move_up_approved_at'
      )
      .in('entry_id', entryIds),
    client
      .from('sdda_game_runs')
      .select(
        'id,entry_id,trial_day_id,offering_id,entry_type,selection_status,requested_team_partner,aerial_division'
      )
      .in('entry_id', entryIds),
  ]);
  if (dogsError) throw new Error(`Entry dogs could not be loaded: ${dogsError.message}`);
  if (runsError)
    throw new Error(`Entry Scent selections could not be loaded: ${runsError.message}`);
  if (gamesError)
    throw new Error(`Entry Games selections could not be loaded: ${gamesError.message}`);

  const offeringIds = [...new Set((gameRuns || []).map((run) => run.offering_id))];
  const { data: gameOfferings, error: offeringsError } = offeringIds.length
    ? await client.from('sdda_game_offerings').select('id,game_type').in('id', offeringIds)
    : { data: [], error: null };
  if (offeringsError)
    throw new Error(`Entry Games could not be identified: ${offeringsError.message}`);

  const rosterDogs = (dogs || []) as SddaRosterDog[];
  const dogById = new Map(
    rosterDogs.filter((dog) => dogIds.includes(dog.id)).map((dog) => [dog.id, dog])
  );
  const gameOfferingById = new Map(
    (gameOfferings || []).map((offering) => [offering.id, offering])
  );
  const runsByEntry = new Map<string, typeof runs>();
  const gamesByEntry = new Map<
    string,
    Array<
      NonNullable<typeof gameRuns>[number] & {
        sdda_game_offerings: NonNullable<typeof gameOfferings>[number] | null;
      }
    >
  >();
  for (const run of runs || [])
    runsByEntry.set(run.entry_id, [...(runsByEntry.get(run.entry_id) || []), run]);
  for (const run of gameRuns || [])
    gamesByEntry.set(run.entry_id, [
      ...(gamesByEntry.get(run.entry_id) || []),
      { ...run, sdda_game_offerings: gameOfferingById.get(run.offering_id) || null },
    ]);

  return entries.map((entry) => ({
    ...entry,
    sdda_dogs: dogById.get(entry.dog_id) || null,
    sdda_runs: runsByEntry.get(entry.id) || [],
    sdda_game_runs: gamesByEntry.get(entry.id) || [],
  })) as SddaRosterEntry[];
}

export async function listSddaEntryFinancials(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_financial_transactions')
    .select('entry_id,transaction_type,amount_cents')
    .eq('trial_id', trialId)
    .not('entry_id', 'is', null);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function setSddaEntryConfirmationStatus(
  client: SupabaseClient,
  entryId: string,
  status: 'received' | 'accepted' | 'waitlisted' | 'rejected'
) {
  const { error } = await client.rpc('sdda_set_entry_confirmation_status', {
    target_entry_id: entryId,
    requested_status: status,
  });
  if (error) throw new Error(error.message);
}

export async function promoteSddaWaitlistedSelection(
  client: SupabaseClient,
  kind: 'scent' | 'game',
  selectionId: string,
  increaseCapacity = false
) {
  const { error } = await client.rpc('sdda_promote_waitlisted_selection', {
    target_kind: kind,
    target_selection_id: selectionId,
    increase_capacity: increaseCapacity,
  });
  if (error) throw new Error(error.message);
}

export async function setSddaSelectionDayOfStatus(
  client: SupabaseClient,
  kind: 'scent' | 'game',
  selectionId: string,
  action: 'withdraw' | 'restore',
  reason: string
) {
  const { error } = await client.rpc('sdda_set_selection_day_of_status', {
    target_kind: kind,
    target_selection_id: selectionId,
    requested_action: action,
    requested_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function importSddaCsvEntries(
  client: SupabaseClient,
  trial: SddaTrialWorkspace,
  entries: SddaCsvEntry[]
) {
  const results = { imported: 0, errors: [] as string[] };
  for (const entry of entries) {
    const day = trial.sdda_trial_days.find((candidate) => candidate.day_number === entry.trialDay);
    if (!day) {
      results.errors.push(`Row ${entry.rowNumber}: trial day ${entry.trialDay} does not exist.`);
      continue;
    }
    const { data: importedEntryId, error } = await client.rpc('sdda_import_entry', {
      target_trial_id: trial.id,
      target_trial_day_id: day.id,
      dog_call_name: entry.dogCallName,
      dog_registered_name: entry.dogRegisteredName,
      dog_registration_number: entry.registrationNumber,
      dog_registration_pending: entry.registrationPending,
      dog_breed: entry.breed,
      entry_handler_name: entry.handlerName,
      entry_handler_email: entry.handlerEmail,
      entry_handler_phone: entry.handlerPhone,
      entry_stream: entry.stream,
      entry_level: entry.level,
      entry_components: entry.components,
      import_source: 'google_form',
      import_source_row: String(entry.rowNumber),
      entry_formal_alerts: entry.formalAlerts,
    });
    if (error) {
      results.errors.push(`Row ${entry.rowNumber}: ${error.message}`);
      continue;
    }
    const { error: reactivityError } = await client
      .from('sdda_entries')
      .update({ reactivity: entry.reactivity })
      .eq('id', importedEntryId);
    if (reactivityError) results.errors.push(`Row ${entry.rowNumber}: ${reactivityError.message}`);
    else results.imported++;
  }
  return results;
}

export async function listSddaRunningOrderRuns(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_runs')
    .select(SDDA_RUNNING_ORDER_RUN_SELECT)
    .eq('trial_id', trialId)
    .eq('sdda_entries.confirmation_status', 'accepted')
    .order('created_at');
  if (error) throw new Error(error.message);
  return attachRosterDogsToRuns(client, trialId, data || []);
}

export async function listSddaGameRuns(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_game_runs')
    .select(
      'id,trial_day_id,offering_id,entry_type,run_group,aerial_division,selection_status,running_position,requested_team_partner,created_at,sdda_game_offerings(game_type,judge_name),sdda_entries!inner(id,handler_name,dog_id,reactivity,confirmation_status,sdda_dogs(call_name,registered_name,breed,sdda_registration_number))'
    )
    .eq('trial_id', trialId)
    .eq('selection_status', 'accepted')
    .eq('sdda_entries.confirmation_status', 'accepted')
    .order('created_at');
  if (error) throw new Error(error.message);
  return attachRosterDogsToRuns(client, trialId, data || []);
}

export async function setSddaGameRunGroup(
  client: SupabaseClient,
  runId: string,
  runGroup: SddaRunGroup
) {
  const { error } = await client
    .from('sdda_game_runs')
    .update({ run_group: runGroup })
    .eq('id', runId);
  if (error) throw new Error(error.message);
}

export async function listSddaScoringRuns(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_runs')
    .select(
      'id,trial_day_id,level,component,stream,run_group,selection_status,running_position,sdda_trial_days(day_number,trial_date),sdda_scores(id,result,score,time_seconds,faults,judge_notes,recorded_at,amended_at,recorded_by,sdda_profiles!sdda_scores_recorded_by_fkey(display_name,email)),sdda_entries!inner(id,handler_name,dog_id,confirmation_status,sdda_dogs(call_name,registered_name,sdda_registration_number))'
    )
    .eq('trial_id', trialId)
    .eq('selection_status', 'accepted')
    .eq('sdda_entries.confirmation_status', 'accepted')
    .order('created_at');
  if (error) throw new Error(error.message);
  return attachRosterDogsToRuns(client, trialId, data || []);
}

export async function listSddaGameScoringRuns(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_game_runs')
    .select(
      'id,trial_day_id,offering_id,entry_type,aerial_division,selection_status,running_position,sdda_game_offerings(game_type,judge_name),sdda_game_scores(id,result,time_seconds,judge_notes,recorded_at,amended_at,recorded_by,sdda_profiles!sdda_game_scores_recorded_by_fkey(display_name,email)),sdda_entries!inner(id,handler_name,dog_id,confirmation_status,sdda_dogs(call_name,registered_name,sdda_registration_number)),sdda_trial_days(day_number,trial_date)'
    )
    .eq('trial_id', trialId)
    .eq('selection_status', 'accepted')
    .eq('sdda_entries.confirmation_status', 'accepted')
    .order('created_at');
  if (error) throw new Error(error.message);
  return attachRosterDogsToRuns(client, trialId, data || []);
}

export async function recordSddaScentScore(
  client: SupabaseClient,
  input: {
    runId: string;
    result: string;
    score: number | null;
    timeSeconds: number | null;
    faults: number;
    notes: string;
  }
) {
  const { error } = await client.rpc('sdda_record_scent_score', {
    target_run_id: input.runId,
    requested_result: input.result,
    requested_score: input.score,
    requested_time_seconds: input.timeSeconds,
    requested_faults: input.faults,
    requested_notes: input.notes,
  });
  if (error) throw new Error(error.message);
}

export async function clearSddaScentScore(client: SupabaseClient, runId: string) {
  const { error } = await client.rpc('sdda_clear_scent_score', { target_run_id: runId });
  if (error) throw new Error(error.message);
}

export async function recordSddaGameScore(
  client: SupabaseClient,
  input: { runId: string; result: string; timeSeconds: number | null; notes: string }
) {
  const { error } = await client.rpc('sdda_record_game_score', {
    target_game_run_id: input.runId,
    requested_result: input.result,
    requested_time_seconds: input.timeSeconds,
    requested_notes: input.notes,
  });
  if (error) throw new Error(error.message);
}

export async function clearSddaGameScore(client: SupabaseClient, runId: string) {
  const { error } = await client.rpc('sdda_clear_game_score', { target_game_run_id: runId });
  if (error) throw new Error(error.message);
}

export async function saveSddaScoreClass(
  client: SupabaseClient,
  input: {
    trialId: string;
    scentChanges: Array<Record<string, unknown>>;
    gameChanges: Array<Record<string, unknown>>;
    amendmentReason?: string;
  }
) {
  const { data, error } = await client.rpc('sdda_save_score_class', {
    target_trial_id: input.trialId,
    scent_changes: input.scentChanges,
    game_changes: input.gameChanges,
    amendment_reason: input.amendmentReason?.trim() || null,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function setSddaTrialCompletion(
  client: SupabaseClient,
  trialId: string,
  complete: boolean
) {
  const { error } = await client.rpc('sdda_set_trial_completion', {
    target_trial_id: trialId,
    complete,
  });
  if (error) throw new Error(error.message);
}

export interface SddaChecklistItem {
  trial_id: string;
  checklist: 'sanction' | 'closeout';
  item_key: string;
  completed: boolean;
  notes: string | null;
  completed_at: string | null;
  completed_by: string | null;
  updated_at: string;
}

export async function listSddaChecklistItems(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_trial_checklist_items')
    .select('*')
    .eq('trial_id', trialId);
  if (error) throw new Error(error.message);
  return (data || []) as SddaChecklistItem[];
}

export async function setSddaChecklistItem(
  client: SupabaseClient,
  input: {
    trialId: string;
    checklist: 'sanction' | 'closeout';
    itemKey: string;
    completed: boolean;
    notes?: string;
  }
) {
  const { error } = await client.rpc('sdda_set_checklist_item', {
    target_trial_id: input.trialId,
    target_checklist: input.checklist,
    target_item_key: input.itemKey,
    requested_completed: input.completed,
    requested_notes: input.notes?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function pinSddaWorkbook(
  client: SupabaseClient,
  input: {
    trialId: string;
    sourceUrl: string;
    filename: string;
    sha256: string;
    proofed: boolean;
  }
) {
  const { error } = await client.rpc('sdda_pin_workbook', {
    target_trial_id: input.trialId,
    requested_source_url: input.sourceUrl,
    requested_filename: input.filename,
    requested_sha256: input.sha256,
    mark_proofed: input.proofed,
  });
  if (error) throw new Error(error.message);
}

export async function pinUploadedSddaWorkbook(
  client: SupabaseClient,
  input: { trialId: string; filename: string; sha256: string; storagePath: string }
) {
  const { error } = await client.rpc('sdda_pin_uploaded_workbook', {
    target_trial_id: input.trialId,
    requested_filename: input.filename,
    requested_sha256: input.sha256,
    requested_storage_path: input.storagePath,
  });
  if (error) throw new Error(error.message);
}

export async function buildSddaTrialBackup(client: SupabaseClient, trialId: string) {
  const tables = [
    'sdda_trials',
    'sdda_trial_days',
    'sdda_trial_members',
    'sdda_trial_offerings',
    'sdda_game_offerings',
    'sdda_dogs',
    'sdda_entries',
    'sdda_runs',
    'sdda_game_runs',
    'sdda_scores',
    'sdda_game_scores',
    'sdda_financial_transactions',
    'sdda_audit_records',
    'sdda_trial_checklist_items',
  ] as const;
  const records = await Promise.all(
    tables.map(async (table) => {
      let query = client.from(table).select('*');
      if (table === 'sdda_trials') query = query.eq('id', trialId);
      else if (table === 'sdda_dogs') {
        const dogIds =
          (await client.from('sdda_entries').select('dog_id').eq('trial_id', trialId)).data?.map(
            (row) => row.dog_id
          ) || [];
        return [
          table,
          dogIds.length ? (await client.from(table).select('*').in('id', dogIds)).data || [] : [],
        ] as const;
      } else if (table === 'sdda_scores') {
        const runIds =
          (await client.from('sdda_runs').select('id').eq('trial_id', trialId)).data?.map(
            (row) => row.id
          ) || [];
        return [
          table,
          runIds.length
            ? (await client.from(table).select('*').in('run_id', runIds)).data || []
            : [],
        ] as const;
      } else if (table === 'sdda_game_scores') {
        const runIds =
          (await client.from('sdda_game_runs').select('id').eq('trial_id', trialId)).data?.map(
            (row) => row.id
          ) || [];
        return [
          table,
          runIds.length
            ? (await client.from(table).select('*').in('game_run_id', runIds)).data || []
            : [],
        ] as const;
      } else query = query.eq('trial_id', trialId);
      const { data, error } = await query;
      if (error) throw new Error(`Backup failed for ${table}: ${error.message}`);
      return [table, data || []] as const;
    })
  );
  return {
    format: 'SDDA-TrialDesk-backup',
    version: 1,
    exported_at: new Date().toISOString(),
    trial_id: trialId,
    records: Object.fromEntries(records),
  };
}

export async function listSddaOfficialWorkbookRuns(client: SupabaseClient, trialId: string) {
  const { data, error } = await client
    .from('sdda_runs')
    .select(
      'id,trial_day_id,level,component,stream,run_group,selection_status,feo,sdda_scores(result,score,time_seconds),sdda_entries!inner(id,dog_id,entry_status,confirmation_status,sdda_dogs(call_name,registered_name,breed,sdda_registration_number))'
    )
    .eq('trial_id', trialId)
    .eq('selection_status', 'accepted')
    .eq('sdda_entries.confirmation_status', 'accepted')
    .order('created_at');
  if (error) throw new Error(error.message);
  return attachRosterDogsToRuns(client, trialId, data || []);
}

export async function saveSddaRunningOrder(
  client: SupabaseClient,
  input: {
    trialId: string;
    trialDayId: string;
    level: SddaLevel;
    component: SddaComponent;
    runIds: string[];
  }
) {
  const { error } = await client.rpc('sdda_save_running_order', {
    target_trial_id: input.trialId,
    target_trial_day_id: input.trialDayId,
    target_level: input.level,
    target_component: input.component,
    ordered_run_ids: input.runIds,
  });
  if (error) throw new Error(error.message);
}

export async function saveSddaGameRunningOrder(
  client: SupabaseClient,
  input: { trialId: string; offeringId: string; runIds: string[] }
) {
  const { error } = await client.rpc('sdda_save_game_running_order', {
    target_trial_id: input.trialId,
    target_offering_id: input.offeringId,
    ordered_run_ids: input.runIds,
  });
  if (error) throw new Error(error.message);
}

export async function setSddaRunMoveUp(client: SupabaseClient, runId: string, approve: boolean) {
  const { error } = await client.rpc('sdda_set_run_move_up', {
    target_run_id: runId,
    approve_move_up: approve,
    qualification_confirmed: approve,
    host_approved: approve,
  });
  if (error) throw new Error(error.message);
}

export async function setSddaRunGroup(
  client: SupabaseClient,
  runId: string,
  runGroup: SddaRunGroup
) {
  const { data: before, error: readError } = await client
    .from('sdda_runs')
    .select('trial_id,run_group')
    .eq('id', runId)
    .single();
  if (readError) throw new Error(readError.message);
  if (before.run_group === runGroup) return;
  const { error: updateError } = await client
    .from('sdda_runs')
    .update({ run_group: runGroup })
    .eq('id', runId);
  if (updateError) throw new Error(updateError.message);
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user)
    throw new Error(userError?.message || 'Signed-in user required.');
  const { error: auditError } = await client.from('sdda_audit_records').insert({
    trial_id: before.trial_id,
    actor_id: userData.user.id,
    action: 'run.group_changed',
    entity_type: 'sdda_run',
    entity_id: runId,
    before_state: { run_group: before.run_group },
    after_state: { run_group: runGroup },
  });
  if (auditError)
    throw new Error(`Run group changed, but audit recording failed: ${auditError.message}`);
}
