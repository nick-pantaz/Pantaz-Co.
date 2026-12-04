-- Seed plans, scripts and settings. Everything here is editable later by
-- the admin (Admin → Plans & scripts); nothing is hard-coded in the front end.

insert into public.plans (name, setup_cents, monthly_cents, description, active, sort) values
  ('Founding', 10000,  6000, 'Founding client rate, first 10 clients.', true,  1),
  ('Standard', 50000, 12500, 'Clean, fast site for the trade with hosting, support and small edits.', true, 2),
  ('Growth',   90000, 19900, 'Adds a quote form and more pages for high-ticket trades.', true, 3),
  ('Premium', 150000, 25000, 'Full custom build.', false, 4);

insert into public.scripts (kind, title, body, sort) values
  ('opener', 'Opener',
   'Hi, is this {owner_name}? It''s {caller_name} from Pantaz Co. We build websites for local trades around London. I emailed you on {email_sent_date} with a site I put together for {business_name}. Did you get a chance to look at it? I can text you the link right now: {demo_url}',
   0),
  ('objection', 'Don''t need one',
   'Totally fair. Can I ask how new customers find you right now? Most people Google a business before they call, and right now they don''t find much for {business_name}.',
   1),
  ('objection', 'Too expensive',
   'I hear you. It covers the build, hosting, support and small edits every month, and there''s no contract, so you can stop any time. Want me to text you the demo so you can see what you''d be getting?',
   2),
  ('objection', 'Send me an email',
   'Happy to. Is {email} still the best address? I''ll also text you the demo right now so you have it on your phone: {demo_url}',
   3),
  ('objection', 'Already have a guy',
   'Good to hear. When was the site last updated? If it''s been a while, the demo shows what a refresh could look like. No pressure either way.',
   4),
  ('objection', 'Busy',
   'No problem, I''ll be quick another time. When''s a better time to reach you, later today or tomorrow morning?',
   5);

insert into public.settings (key, value) values
  ('retry_business_days',      '2'),
  ('max_no_answers',           '4'),
  ('reoffer_months',           '6'),
  ('interested_followup_days', '2'),
  ('dnc_retention_years',      '3'),
  ('calling_hours', '{"timezone":"America/Toronto",
                      "weekday":{"start":"09:00","end":"21:30"},
                      "weekend":{"start":"10:00","end":"18:00"}}'),
  ('best_time_fallback', '"9–11 am or 3–5 pm"'),
  ('recommendation', '{
     "founding_mode": true,
     "founding_plan": "Founding",
     "founding_reason": "Founding rate while we sign our first 10 clients.",
     "growth_plan": "Growth",
     "growth_min_reviews": 50,
     "high_ticket_trades": ["hvac","heating","cooling","renovation","roofing","excavat","hardscape"],
     "growth_reason": "50+ reviews or high-ticket jobs: the Growth package''s quote form pays for itself.",
     "standard_plan": "Standard",
     "standard_reason": "Everything a local trade needs to be found and called."
   }');
