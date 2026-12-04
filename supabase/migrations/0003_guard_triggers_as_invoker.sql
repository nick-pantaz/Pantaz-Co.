-- Fix: the guard triggers were SECURITY DEFINER, so current_user inside them
-- was the table owner and the "callers can only edit contact fields" check
-- never fired. Run them as the invoker instead; the DNC lookup moves into a
-- definer helper because callers can't read dnc_numbers.

create function public.is_dnc(p_e164 text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_e164 is not null and exists (select 1 from dnc_numbers where phone_e164 = p_e164);
$$;
revoke execute on function public.is_dnc(text) from public, anon;
grant execute on function public.is_dnc(text) to authenticated;

create or replace function public.guard_lead() returns trigger
language plpgsql security invoker set search_path = public as $$
declare allowed text[] := array['owner_name','email','hours','updated_at'];
begin
  new.phone_e164 := normalize_phone(new.phone);
  new.updated_at := now();

  if tg_op = 'INSERT' and is_dnc(new.phone_e164) then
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
       and (new.status = 'dnc' or is_dnc(new.phone_e164)) then
      raise exception 'DNC: this number is on the do-not-call list and cannot be assigned' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create or replace function public.guard_profile_update() returns trigger
language plpgsql security invoker set search_path = public as $$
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
