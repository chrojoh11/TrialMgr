-- Supabase CLI draft: 20270101031358_duplicate_as_linked_trial.
begin;

create or replace function public.sdda_public_shared_entry_setup(primary_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $body$
  select coalesce(jsonb_agg(jsonb_build_object(
    'trial_id', p.trial_id, 'trial_number', p.trial_number,
    'setup', case when t.status = 'entries_open'
      and (t.entry_open_at is null or now() >= t.entry_open_at)
      and (t.entry_close_at is null or now() <= t.entry_close_at)
      then public.sdda_public_trial_entry_setup(p.trial_id) else null end,
    'timing', public.sdda_public_trial_entry_timing(p.trial_id)
  ) order by (p.trial_id <> primary_id)), '[]'::jsonb)
  from public.sdda_shared_entry_pair(primary_id) p
  join public.sdda_trials t on t.id = p.trial_id
$body$;

-- The link table is private; an owner can only check whether their own trial is linked.
create or replace function public.sdda_owned_trial_has_shared_link(target_id uuid)
returns boolean language sql stable security definer set search_path = '' as $body$
  select exists (
    select 1 from public.sdda_shared_entry_forms f join public.sdda_trials t on t.id=target_id
    where t.owner_id=auth.uid() and target_id in (f.primary_trial_id,f.secondary_trial_id)
  )
$body$;
revoke all on function public.sdda_owned_trial_has_shared_link(uuid) from public, anon, authenticated;
grant execute on function public.sdda_owned_trial_has_shared_link(uuid) to authenticated;

create or replace function public.sdda_managed_shared_entry_primary(target_id uuid)
returns uuid language sql stable security definer set search_path = '' as $body$
  select f.primary_trial_id
  from public.sdda_shared_entry_forms f
  where target_id in (f.primary_trial_id,f.secondary_trial_id)
    and public.sdda_can_manage_trial(target_id)
  order by (f.primary_trial_id = target_id) desc
  limit 1
$body$;
revoke all on function public.sdda_managed_shared_entry_primary(uuid) from public, anon, authenticated;
grant execute on function public.sdda_managed_shared_entry_primary(uuid) to authenticated;

create or replace function public.sdda_duplicate_linked_trial(
  source_id uuid, requested_name text, requested_number text, requested_judge text default null
) returns uuid
language plpgsql security definer set search_path = '' as $body$
declare
  src public.sdda_trials%rowtype;
  day public.sdda_trial_days%rowtype;
  new_id uuid;
  new_number text := trim(requested_number);
  judge_override text := nullif(trim(requested_judge), '');
begin
  select * into src from public.sdda_trials where id=source_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Only the trial owner can create its linked duplicate.'; end if;
  if (select count(*) from public.sdda_trial_days where trial_id=source_id) <> 1 then
    raise exception 'A linked duplicate requires a single-day source trial.';
  end if;
  select * into strict day from public.sdda_trial_days where trial_id=source_id;
  if nullif(trim(day.sdda_trial_number), '') is null or new_number is null
     or new_number !~ '^[0-9]{1,10}$' or new_number=trim(day.sdda_trial_number) then
    raise exception 'Set the source trial number and choose a different SDDA number for the copy.';
  end if;
  if public.sdda_owned_trial_has_shared_link(source_id) then
    raise exception 'This trial already has a linked entry form.';
  end if;
  new_id := public.sdda_copy_trial(source_id, requested_name, jsonb_build_array(day.trial_date));
  update public.sdda_trials set
    entry_open_at=src.entry_open_at, general_entry_open_at=src.general_entry_open_at,
    entry_close_at=src.entry_close_at, additional_entry_terms=src.additional_entry_terms,
    volunteer_section_enabled=src.volunteer_section_enabled, volunteer_tasks=src.volunteer_tasks
    where id=new_id;
  update public.sdda_trial_days set sdda_trial_number=new_number,
    judge_name=coalesce(judge_override,day.judge_name) where trial_id=new_id;
  update public.sdda_trial_offerings target set sdda_trial_number=new_number,
    judge_name=coalesce(judge_override, original.judge_name)
    from public.sdda_trial_offerings original
    where target.trial_id=new_id and original.trial_id=source_id
      and (target.level,target.component,target.stream)=(original.level,original.component,original.stream);
  update public.sdda_game_offerings target set sdda_trial_number=new_number,
    judge_name=coalesce(judge_override,original.judge_name)
    from public.sdda_game_offerings original
    where target.trial_id=new_id and original.trial_id=source_id and target.game_type=original.game_type;
  perform public.sdda_configure_shared_entry_form(source_id,new_id);
  return new_id;
end;
$body$;

revoke all on function public.sdda_duplicate_linked_trial(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.sdda_duplicate_linked_trial(uuid,text,text,text) to authenticated;
commit;
