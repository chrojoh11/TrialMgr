-- Two separately managed sanctioned trials can share a public intake link.
create table public.sdda_shared_entry_forms (
  primary_trial_id uuid primary key references public.sdda_trials(id) on delete cascade,
  secondary_trial_id uuid not null references public.sdda_trials(id) on delete cascade,
  check (primary_trial_id <> secondary_trial_id)
);

alter table public.sdda_shared_entry_forms enable row level security;
revoke all on public.sdda_shared_entry_forms from public, anon, authenticated;

create function public.sdda_configure_shared_entry_form(primary_id uuid, secondary_id uuid)
returns void language plpgsql security definer set search_path = '' as $body$
begin
  if not exists (
    select 1 from public.sdda_trials a join public.sdda_trials b on b.id = secondary_id
    where a.id = primary_id and a.id <> b.id and a.owner_id = auth.uid() and b.owner_id = auth.uid()
  ) then
    raise exception 'Only the owner of both trials may link their entry forms.';
  end if;
  insert into public.sdda_shared_entry_forms values (primary_id, secondary_id)
  on conflict (primary_trial_id) do update set secondary_trial_id = excluded.secondary_trial_id;
end;
$body$;

create function public.sdda_shared_entry_pair(primary_id uuid)
returns table(trial_id uuid, trial_number text)
language sql stable security definer set search_path = '' as $body$
  select pair.id, pair.number
  from public.sdda_shared_entry_forms f
  join public.sdda_trials a on a.id = f.primary_trial_id
  join public.sdda_trials b on b.id = f.secondary_trial_id and b.owner_id = a.owner_id
  join public.sdda_trial_days ad on ad.trial_id = a.id
  join public.sdda_trial_days bd on bd.trial_id = b.id and bd.trial_date = ad.trial_date
  cross join lateral (values (a.id, trim(ad.sdda_trial_number)), (b.id, trim(bd.sdda_trial_number))) pair(id, number)
  where f.primary_trial_id = primary_id
    and nullif(trim(ad.sdda_trial_number), '') is not null
    and nullif(trim(bd.sdda_trial_number), '') is not null
    and trim(ad.sdda_trial_number) <> trim(bd.sdda_trial_number)
    and not exists (select 1 from public.sdda_trial_days d where d.trial_id in (a.id,b.id) and d.trial_date <> ad.trial_date)
$body$;

create function public.sdda_public_shared_entry_setup(primary_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $body$
  select coalesce(jsonb_agg(jsonb_build_object(
    'trial_id', p.trial_id, 'trial_number', p.trial_number,
    'setup', public.sdda_public_trial_entry_setup(p.trial_id),
    'timing', public.sdda_public_trial_entry_timing(p.trial_id)
  ) order by (p.trial_id <> primary_id)), '[]'::jsonb)
  from public.sdda_shared_entry_pair(primary_id) p
$body$;

create function public.sdda_submit_shared_entry(primary_id uuid, submissions jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  paired_ids uuid[];
  selected_id uuid;
  item jsonb;
  outcomes jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(submissions) is distinct from 'object' then
    raise exception 'Invalid shared entry submission.';
  end if;
  select array_agg(p.trial_id order by p.trial_id) into paired_ids
  from public.sdda_shared_entry_pair(primary_id) p;
  if coalesce(cardinality(paired_ids), 0) <> 2 then
    raise exception 'The shared entry form is not available.';
  end if;
  if submissions = '{}'::jsonb or exists (
    select 1 from jsonb_object_keys(submissions) k
    where not (k = any(paired_ids::text[]))
  ) then
    raise exception 'Select runs for one or both trials on this form.';
  end if;

  -- Lock in consistent order before submitting either entry.
  perform 1 from public.sdda_trials t where t.id = any(paired_ids) order by t.id for update;
  foreach selected_id in array paired_ids loop
    item := submissions -> selected_id::text;
    if item is not null then
      outcomes := outcomes || jsonb_build_array(
        public.sdda_submit_public_entry_v6(selected_id, item)
        || jsonb_build_object('trial_id', selected_id)
      );
    end if;
  end loop;
  return outcomes;
end;
$body$;

revoke all on function public.sdda_configure_shared_entry_form(uuid,uuid) from public, anon, authenticated;
revoke all on function public.sdda_shared_entry_pair(uuid) from public, anon, authenticated;
revoke all on function public.sdda_public_shared_entry_setup(uuid) from public, anon, authenticated;
revoke all on function public.sdda_submit_shared_entry(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.sdda_configure_shared_entry_form(uuid,uuid) to authenticated;
grant execute on function public.sdda_public_shared_entry_setup(uuid) to anon, authenticated;
grant execute on function public.sdda_submit_shared_entry(uuid,jsonb) to anon, authenticated;
