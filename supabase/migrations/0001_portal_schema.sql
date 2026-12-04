-- Pantaz Co caller portal: schema, permissions (RLS) and call logic.
-- Applied to the Supabase project "pantaz-portal". Contains no lead data:
-- real leads are loaded straight into the database, never committed here
-- (this repo is published as-is by Netlify).

-- ─────────────────────────────────────────────────────────── tables

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text,
  role        text not null default 'caller' check (role in ('admin','caller')),
  daily_goal  int  not null default 40 check (daily_goal >= 0),
  share_rule  jsonb,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.plans (
  id            serial primary key,
  name          text not null unique,
  setup_cents   int  not null check (setup_cents >= 0),
  monthly_cents int  not null check (monthly_cents >= 0),
  description   text,
  active        boolean not null default true,
  sort          int not null default 0
);

create table public.leads (
  id                  uuid primary key default gen_random_uuid(),
  business_name       text not null,
  owner_name          text,
  phone               text,
  phone_e164          text,
  email               text,
  trade               text,
  town                text,
  address             text,
  hours               text,
  timezone            text not null default 'America/Toronto',
  website_url         text,
  website_status      text check (website_status in ('none','broken','outdated','maintenance','wrong_content','ok')),
  google_rating       numeric(2,1),
  review_count        int,
  listing_url         text,
  pitch_hook          text,
  recommended_plan_id int references public.plans(id),
  recommended_reason  text,
  demo_url            text,
  email_sent_at       timestamptz,
  email_subject       text,
  status              text not null default 'new' check (status in
                        ('new','in_progress','callback','interested','meeting','sold',
                         'not_interested','cold','wrong_number','dnc')),
  assigned_to         uuid references public.profiles(id) on delete set null,
  next_call_at        timestamptz,
  last_called_at      timestamptz,
  meeting_at          timestamptz,
  reoffer_after       timestamptz,
  attempts            int not null default 0,
  source              text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index leads_assigned_idx on public.leads (assigned_to, status, next_call_at);
create index leads_phone_idx    on public.leads (phone_e164);

create table public.call_logs (
  id                    uuid primary key default gen_random_uuid(),
  lead_id               uuid not null references public.leads(id) on delete cascade,
  caller_id             uuid not null references public.profiles(id),
  started_at            timestamptz not null default now(),
  ended_at              timestamptz,
  -- null while the call is in progress (Call tapped, outcome not logged yet).
  -- Analytics count only rows with an outcome.
  outcome               text check (outcome in ('no_answer','voicemail','gatekeeper','wrong_number',
                          'not_interested','callback','interested','meeting','sold','dnc')),
  not_interested_reason text check (not_interested_reason in
                          ('has_site','doesnt_need','too_expensive','bad_timing','hung_up','other')),
  callback_at           timestamptz,
  notes                 text,
  created_at            timestamptz not null default now()
);
create index call_logs_lead_idx   on public.call_logs (lead_id, started_at desc);
create index call_logs_caller_idx on public.call_logs (caller_id, started_at desc);

create table public.sales (
  id             uuid primary key default gen_random_uuid(),
  lead_id        uuid not null references public.leads(id),
  caller_id      uuid not null references public.profiles(id),
  plan_id        int  not null references public.plans(id),
  setup_cents    int  not null check (setup_cents >= 0),
  monthly_cents  int  not null check (monthly_cents >= 0),
  payment_method text not null check (payment_method in ('stripe','etransfer')),
  status         text not null default 'pending' check (status in ('pending','paid','cancelled')),
  signed_at      timestamptz not null default now(),
  cancelled_at   timestamptz
);

-- Permanent. Never deleted automatically (keep >= 3 years).
create table public.dnc_numbers (
  phone_e164    text primary key,
  business_name text,
  reason        text,
  added_by      uuid references public.profiles(id),
  added_at      timestamptz not null default now()
);

create table public.scripts (
  id     serial primary key,
  kind   text not null check (kind in ('opener','objection')),
  title  text not null,
  body   text not null,
  sort   int  not null default 0,
  active boolean not null default true
);

create table public.settings (
  key   text primary key,
  value jsonb not null
);

-- ─────────────────────────────────────────────────────────── helpers

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and active);
$$;

create function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active);
$$;

-- '(519) 555-0100' -> '+15195550100'. Null if it isn't a NANP number.
create function public.normalize_phone(p text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(d) = 10 then return '+1' || d; end if;
  if length(d) = 11 and left(d, 1) = '1' then return '+' || d; end if;
  return null;
end $$;

-- Adds n weekdays, keeping the time of day (Ontario calendar).
create function public.add_business_days(ts timestamptz, n int) returns timestamptz
language plpgsql stable as $$
declare
  local_ts timestamp := ts at time zone 'America/Toronto';
  added int := 0;
begin
  while added < n loop
    local_ts := local_ts + interval '1 day';
    if extract(isodow from local_ts) < 6 then added := added + 1; end if;
  end loop;
  return local_ts at time zone 'America/Toronto';
end $$;

create function public.setting_int(k text, fallback int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from settings where key = k), fallback);
$$;

-- ─────────────────────────────────────────────────────────── triggers

-- New auth user -> profile. Role is always 'caller' unless this is the
-- bootstrap admin email and no admin exists yet. Never trust user metadata
-- for the role.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  boot text := (select value #>> '{}' from settings where key = 'bootstrap_admin_email');
  make_admin boolean := boot is not null
    and lower(new.email) = lower(boot)
    and not exists (select 1 from profiles where role = 'admin');
begin
  insert into profiles (id, full_name, email, role)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
          new.email,
          case when make_admin then 'admin' else 'caller' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Callers may only change their own role-free fields; admins anything.
create function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_user = 'authenticated' and not is_admin() then
    if new.role is distinct from old.role or new.daily_goal is distinct from old.daily_goal
       or new.share_rule is distinct from old.share_rule or new.active is distinct from old.active
       or new.email is distinct from old.email then
      raise exception 'Only an admin can change that' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Deactivating a caller returns their open leads to the unassigned pool.
create function public.release_leads_on_deactivate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.active and not new.active then
    update leads set assigned_to = null
     where assigned_to = new.id
       and status in ('new','in_progress','callback','interested','meeting');
  end if;
  return new;
end $$;
create trigger profiles_release after update of active on public.profiles
  for each row execute function public.release_leads_on_deactivate();

-- Leads: normalize phone, refuse do-not-call numbers on insert/assignment,
-- and stop callers from editing anything but contact details.
create function public.guard_lead() returns trigger
language plpgsql security definer set search_path = public as $$
declare allowed text[] := array['owner_name','email','hours','updated_at'];
begin
  new.phone_e164 := normalize_phone(new.phone);
  new.updated_at := now();

  if tg_op = 'INSERT' and new.phone_e164 is not null
     and exists (select 1 from dnc_numbers where phone_e164 = new.phone_e164) then
    raise exception 'DNC: % is on the do-not-call list', new.phone using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' then
    -- current_user is 'authenticated' for direct API writes, and the
    -- function owner inside security-definer functions such as log_call.
    if current_user = 'authenticated' and not is_admin() then
      if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
        raise exception 'Callers can only edit the contact name, email and hours' using errcode = '42501';
      end if;
    end if;
    if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to
       and (new.status = 'dnc' or exists (select 1 from dnc_numbers where phone_e164 = new.phone_e164)) then
      raise exception 'DNC: this number is on the do-not-call list and cannot be assigned' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger leads_guard before insert or update on public.leads
  for each row execute function public.guard_lead();

-- ─────────────────────────────────────────────────────────── RLS

alter table public.profiles    enable row level security;
alter table public.plans       enable row level security;
alter table public.leads       enable row level security;
alter table public.call_logs   enable row level security;
alter table public.sales       enable row level security;
alter table public.dnc_numbers enable row level security;
alter table public.scripts     enable row level security;
alter table public.settings    enable row level security;

create policy profiles_read  on public.profiles for select to authenticated
  using (id = auth.uid() or is_admin());
create policy profiles_admin on public.profiles for all to authenticated
  using (is_admin()) with check (is_admin());
create policy profiles_self  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy plans_read  on public.plans for select to authenticated
  using ((active and is_active_user()) or is_admin());
create policy plans_admin on public.plans for all to authenticated
  using (is_admin()) with check (is_admin());

create policy scripts_read  on public.scripts for select to authenticated
  using ((active and is_active_user()) or is_admin());
create policy scripts_admin on public.scripts for all to authenticated
  using (is_admin()) with check (is_admin());

create policy settings_read  on public.settings for select to authenticated
  using (is_active_user() and key <> 'bootstrap_admin_email');
create policy settings_admin on public.settings for all to authenticated
  using (is_admin()) with check (is_admin());

-- Callers: only leads assigned to them. Column limits are in guard_lead().
create policy leads_caller_read on public.leads for select to authenticated
  using (assigned_to = auth.uid() and is_active_user());
create policy leads_caller_update on public.leads for update to authenticated
  using (assigned_to = auth.uid() and is_active_user())
  with check (assigned_to = auth.uid());
create policy leads_admin on public.leads for all to authenticated
  using (is_admin()) with check (is_admin());

-- Call logs and sales are written only through log_call()/start_call().
-- Callers read their own, plus past attempts on leads now assigned to them.
create policy call_logs_read on public.call_logs for select to authenticated
  using (is_admin() or caller_id = auth.uid()
         or exists (select 1 from leads l where l.id = lead_id and l.assigned_to = auth.uid()));
create policy call_logs_admin on public.call_logs for all to authenticated
  using (is_admin()) with check (is_admin());

create policy sales_read  on public.sales for select to authenticated
  using (caller_id = auth.uid() or is_admin());
create policy sales_admin on public.sales for all to authenticated
  using (is_admin()) with check (is_admin());

create policy dnc_admin on public.dnc_numbers for all to authenticated
  using (is_admin()) with check (is_admin());

-- Nothing for anonymous visitors.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.is_admin(), public.is_active_user() to authenticated;

-- ─────────────────────────────────────────────────────────── call RPCs

-- Tapping CALL: opens a call log with a start time. Returns its id.
create function public.start_call(p_lead_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not is_active_user() then raise exception 'Not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from leads where id = p_lead_id and (assigned_to = auth.uid() or is_admin())) then
    raise exception 'Not your lead' using errcode = '42501';
  end if;
  insert into call_logs (lead_id, caller_id) values (p_lead_id, auth.uid()) returning id into v_id;
  return v_id;
end $$;

-- Logging an outcome: one transaction updates the call log, the lead's
-- status / attempts / next_call_at, and any sale or DNC entry.
create function public.log_call(
  p_lead_id               uuid,
  p_outcome               text,
  p_notes                 text        default null,
  p_not_interested_reason text        default null,
  p_callback_at           timestamptz default null,
  p_contact               text        default null,
  p_plan_id               int         default null,
  p_setup_cents           int         default null,
  p_monthly_cents         int         default null,
  p_payment_method        text        default null,
  p_do_not_reoffer        boolean     default false,
  p_call_id               uuid        default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_lead    leads%rowtype;
  v_call    uuid;
  v_misses  int;
  v_status  text;
  v_next    timestamptz;
  v_meeting timestamptz;
  v_reoffer timestamptz;
  v_sale    uuid;
begin
  if v_uid is null or not is_active_user() then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into v_lead from leads where id = p_lead_id for update;
  if not found then raise exception 'Lead not found'; end if;
  if v_lead.assigned_to is distinct from v_uid and not is_admin() then
    raise exception 'Not your lead' using errcode = '42501';
  end if;

  -- Required fields per outcome.
  if p_outcome = 'not_interested' and p_not_interested_reason is null then
    raise exception 'Pick a reason';
  elsif p_outcome in ('callback','meeting') and p_callback_at is null then
    raise exception 'Pick a date and time';
  elsif p_outcome = 'interested' and coalesce(trim(p_contact), '') = '' then
    raise exception 'Confirm their email or phone number';
  elsif p_outcome = 'sold' and (p_plan_id is null or p_setup_cents is null
        or p_monthly_cents is null or p_payment_method is null) then
    raise exception 'Plan, amounts and payment method are required';
  end if;

  -- Reuse the open log from tapping CALL, if any; otherwise make one.
  select id into v_call from call_logs
   where caller_id = v_uid and lead_id = p_lead_id and outcome is null
     and (id = p_call_id or (p_call_id is null and started_at > now() - interval '3 hours'))
   order by started_at desc limit 1;
  if v_call is null then
    insert into call_logs (lead_id, caller_id) values (p_lead_id, v_uid) returning id into v_call;
  end if;

  update call_logs set
    outcome = p_outcome, ended_at = now(), notes = nullif(trim(p_notes), ''),
    not_interested_reason = case when p_outcome = 'not_interested' then p_not_interested_reason end,
    callback_at = p_callback_at
  where id = v_call;

  v_meeting := v_lead.meeting_at;
  v_reoffer := v_lead.reoffer_after;

  case p_outcome
    when 'no_answer', 'voicemail' then
      select count(*) into v_misses from call_logs
       where lead_id = p_lead_id and outcome in ('no_answer','voicemail');
      if v_misses >= setting_int('max_no_answers', 4) then
        v_status := 'cold'; v_next := null;
      else
        v_status := 'in_progress';
        v_next := add_business_days(now(), setting_int('retry_business_days', 2));
      end if;
    when 'gatekeeper' then
      v_status := case when p_callback_at is not null then 'callback' else 'in_progress' end;
      v_next := coalesce(p_callback_at, add_business_days(now(), 1));
    when 'wrong_number' then
      v_status := 'wrong_number'; v_next := null;
    when 'not_interested' then
      v_status := 'not_interested'; v_next := null;
      v_reoffer := case when p_do_not_reoffer then null
                        else now() + make_interval(months => setting_int('reoffer_months', 6)) end;
    when 'callback' then
      v_status := 'callback'; v_next := p_callback_at;
    when 'interested' then
      v_status := 'interested';
      v_next := now() + make_interval(days => setting_int('interested_followup_days', 2));
    when 'meeting' then
      v_status := 'meeting'; v_next := null; v_meeting := p_callback_at;
    when 'sold' then
      v_status := 'sold'; v_next := null;
      insert into sales (lead_id, caller_id, plan_id, setup_cents, monthly_cents, payment_method)
      values (p_lead_id, v_uid, p_plan_id, p_setup_cents, p_monthly_cents, p_payment_method)
      returning id into v_sale;
    when 'dnc' then
      v_status := 'dnc'; v_next := null;
      if v_lead.phone_e164 is not null then
        insert into dnc_numbers (phone_e164, business_name, reason, added_by)
        values (v_lead.phone_e164, v_lead.business_name, 'Asked not to be called', v_uid)
        on conflict (phone_e164) do nothing;
      end if;
    else
      raise exception 'Unknown outcome %', p_outcome;
  end case;

  update leads set
    status = v_status, next_call_at = v_next, meeting_at = v_meeting, reoffer_after = v_reoffer,
    attempts = attempts + 1, last_called_at = now(),
    email = case when p_outcome = 'interested' and p_contact like '%@%' then trim(p_contact) else email end
  where id = p_lead_id;

  return jsonb_build_object('call_id', v_call, 'status', v_status, 'next_call_at', v_next, 'sale_id', v_sale);
end $$;

-- Lead history with caller names (callers can't read other profiles).
create function public.lead_history(p_lead_id uuid)
returns table (id uuid, started_at timestamptz, outcome text, not_interested_reason text,
               callback_at timestamptz, notes text, caller_name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.started_at, c.outcome, c.not_interested_reason, c.callback_at, c.notes, p.full_name
    from call_logs c join profiles p on p.id = c.caller_id
   where c.lead_id = p_lead_id and c.outcome is not null
     and exists (select 1 from leads l where l.id = p_lead_id
                  and (l.assigned_to = auth.uid() or is_admin()))
   order by c.started_at desc;
$$;

-- Best hour to call a trade: highest pickup rate with >= 20 dials of data
-- (local Ontario time). Null when there isn't enough data yet.
create function public.best_hour_for_trade(p_trade text) returns int
language sql stable security definer set search_path = public as $$
  select h from (
    select extract(hour from c.started_at at time zone 'America/Toronto')::int as h,
           count(*) as dials,
           count(*) filter (where c.outcome not in ('no_answer','voicemail','wrong_number')) as pickups
      from call_logs c join leads l on l.id = c.lead_id
     where c.outcome is not null and lower(l.trade) = lower(p_trade)
     group by 1
  ) t
  where dials >= 20 and is_active_user()
  order by pickups::numeric / dials desc, dials desc
  limit 1;
$$;

grant execute on function public.start_call(uuid),
  public.log_call(uuid, text, text, text, timestamptz, text, int, int, int, text, boolean, uuid),
  public.lead_history(uuid), public.best_hour_for_trade(text) to authenticated;
