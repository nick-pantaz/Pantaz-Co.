-- Advisor fixes: nothing callable by anonymous visitors, internal helpers and
-- trigger functions not callable over the API, fixed search_path everywhere.

alter function public.normalize_phone(text) set search_path = public;
alter function public.add_business_days(timestamptz, int) set search_path = public;

revoke execute on all functions in schema public from anon, public;
alter default privileges in schema public revoke execute on functions from anon, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

revoke execute on function public.handle_new_user(), public.release_leads_on_deactivate(),
  public.guard_lead(), public.guard_profile_update(), public.setting_int(text, int)
  from authenticated;
