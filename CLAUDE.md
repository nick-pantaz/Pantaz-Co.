# CLAUDE.md

Context for Claude Code (or any AI agent) working in this repo. Read this before editing `index.html` or `about.html`.

## What this is

The sales catalog + About page for **Pantaz Co.**, Nick Pantazopoulos's side business building websites for local trades in Southwestern Ontario, run alongside a full-time engineering degree at Western University. Pick a trade, see sample sites and the price. Live at **pantaz.ca**, **pantaz.ca/about.html** and **pantaz.ca/terms**.

## Why this file exists

The original project source was lost once already when the drive holding a Claude session's scratchpad became inaccessible — the catalog only survived because it had also been published as a Claude Artifact and was live on Netlify, so it could be reconstructed by diffing the two. A second, earlier-stage project (`trades-site-template`, the reusable template for actually building each client's real site) had no such backup and was lost. It was **rebuilt from this catalog's demos on 2026-10-08** and now lives at `C:\Users\storm\code\trades-site-template`, backed up to the **private** GitHub repo `nick-pantaz/trades-site-template` (branch `master`, no Netlify project of its own). Read its README before working on it. Demo sites built from it for real leads are in `C:\Users\storm\code\pantaz-demos` (not in git; they contain real businesses' details and internal send-notes, so never push them to a public repo). They're published, noindexed, at `demo.pantaz.ca/<business>/` via that folder's `build.py`; its `HANDOFF.md` maps the whole setup.

**The lesson this file enforces: never let this repo be the only copy, and never treat a Claude session's scratchpad/temp directory as durable storage for anything that matters.** This repo on GitHub, linked to Netlify, is the durable source — keep it that way.

## Architecture

Two self-contained files, no build step, no package.json, no dependencies:
- `index.html` — the catalog. Inline `<style>` for the shell, inline `<script>` for logic and the `trades` data object (six entries: Cleaning, Landscaping, General Contracting, HVAC, Handyman, Car Detailing). Each demo trade renders into a Shadow DOM host so its CSS never leaks into (or is affected by) the Pantaz Co. shell around it — treat that isolation as load-bearing, not incidental.
- `about.html` — real bio content, not a template. Shares the brand shell CSS pattern but is its own file.

Section order on the catalog is intentional and numbered in the UI (01 price → 02 trade → preview → 03 what the monthly covers → 04 why-this-works → 05 who's-behind-this). Price before trade was a deliberate choice; Showcase's old section 03 was removed on 2026-12-19. Don't reorder without being asked.

**Icon sizing gotcha:** the shared `svg(name)` helper outputs a bare `<svg viewBox="0 0 24 24">` with no `width`/`height` — every icon usage needs its own CSS rule to size it (e.g. `.service-icon svg { width: 20px; height: 20px; }`), or the browser falls back to its default ~300×150px replaced-element size and it renders massive. This has bitten two icons already (`.phone-pill svg`, `.mobile-call-bar svg`). When adding any new `${svg(...)}` usage, add a matching sized selector in the same commit.

## Brand system — do not deviate without being asked

- Navy `#2A487C` carries brand identity. Clay `#C2542A` is spent on exactly **one** ask per screen (a button, a phone number, "book now") — never more than one accent element visible at a time.
- Fonts: Source Sans 3 (display/body), IBM Plex Mono (labels, prices, status, links).
- Radius 10px, borders 1px, consistently. Shell max-width 1080px on both pages.
- Logo mark is two stepped bars (short solid + tall outlined). Never rotate, resize independently, or use one bar alone.
- Each of the six demo trades keeps its own distinct branding (colors, business name, town) — those are hypothetical *client* sites, separate from the Pantaz Co. shell. Don't blend the two palettes.
- Prose paragraphs generally run full-width now, matching card/box widths on the same page (Nick's explicit preference, after ch-based reading-width caps looked inconsistent next to full-width sections). The one deliberate exception: About page's "My Story" section uses a two-column layout (kicker+heading in a narrow left column, paragraphs in the wider right column) specifically to keep body text at a comfortable line length *without* looking narrower than neighboring full-width cards — that's the pattern to reach for if a similar "text looks too narrow/wide" complaint comes up elsewhere, not a blanket ch-cap.
- Aerial/drone photography language was deliberately scrubbed sitewide — commercial drone authorization was never confirmed. Don't reintroduce "aerial," "drone," etc. without that being resolved first.

Full brand source: https://claude.ai/code/artifact/5050bcb2-b0df-4327-a186-32d782f5ae30

## Business rules encoded in the copy — treat as data, verify against the live site before changing (this has been revised several times already)

Current pricing (decided 2026-12-15, on the site since 2026-12-19, following the audit in the claude.ai project's `claude/pantaz-site-audit.md`):

- **One plan on the site: $500 setup + $125/mo, 6-month minimum** (first payment $625). It includes hosting, the client's domain and 2 small edits a month.
- **Extra or larger edits: $45 small, $150 large**, quoted before any work starts. The old "$15–45" range is gone; don't reintroduce it.
- **$0 setup + $150/mo, 12-month minimum** is a fallback for calls only, offered when a lead can't pay setup. It's on `/terms` but deliberately **not** on the catalog or About page.
- **Showcase was dropped on 2026-12-19** (one price is easier to sell). The samples always render the `"standard"` look. The `premium` code paths in `buildDemoCSS`/`buildDemoHTML`/`wireDemo`, `TIER_LABEL` and the `.fit-premium`/`.why-premium` CSS hooks are kept, unused, in case motion comes back as an add-on. The $1,000 + $200/mo premium tier is on hold.
- **No founding program and no build-only option on the site anymore.** But prices already quoted are honoured with no end date: the founding $200 / $500 Stripe links on demo "Claim this site" bars, Gary's $40/mo, and his referrals at $0 + $60/mo. Don't turn those off or edit them. Under the price, the site says "If you were quoted a different price in writing, that quote applies."
- Until Pantaz Co. registers for GST/HST, the site says none is charged. Never write "plus HST".
- A "Get started" pay button using live Stripe Link 1 ($500 + $125/mo) is planned. **Never put a Stripe test link on the live site**; add the button only once the live link exists.
- Copy claims to keep accurate: sites "start from a layout tested on trades sites, then get built out with your services, photos and colours". Don't write "not a template" or "won't look like anyone else's", because demos come from the template plus a site.json. "Run by me / you deal with me directly" is fine, but don't write "I build every site myself" (Nick's brother will do launches and edits). Never promise a launch date beyond "usually live within a week of getting your photos".
- Samples: domains use the reserved `.example` TLD (four of the old `.com` names were real businesses' sites). The preview bar and the open-in-new-tab page carry a "Sample site" label. The HVAC sample cites TSSA, not the US-only EPA certification.
- No referral program exists currently — one was drafted, then explicitly pulled because terms weren't finalized. If asked to add one, treat it as a fresh decision (ask for the actual terms), not a restore of something removed.

**If a request implies changing any of the above, treat it as a real business decision worth a quick confirmation rather than a copy edit** — this project's pricing terms have been revised multiple times, usually because an earlier version turned out to be unclear or inconsistent once written out. Reread the current live copy before assuming you know the terms; this file can lag the site by a commit or two.

## Terms page (`terms.html`, served at `/terms`)

Placeholder client terms, published 2026-12-19, until a lawyer-checked client agreement exists. The page contains rules Nick confirmed: a full refund if a client cancels before launch and none after; a flat early-cancel fee of 2 months' fee (or the months left, if fewer); and the minimum term starts on the day of the first payment. A written quote overrides the page. Stripe's terms checkbox on the new payment links points here, so treat any wording change as a business decision, and update "Last updated" when the text changes. It's linked from the catalog's price section and footer, and from the About page's pricing section and footer. The pricing summaries on those pages must stay consistent with it.

## Private call tracker

`c-han35w45/index.html` is Nick's private cold-call tracker (tap Booked / No booking per call). It's **unlisted**: never link to it from `index.html` or `about.html`, never add it to a sitemap or robots.txt, and keep its `noindex` headers. Its API is `netlify/functions/calls.mjs` (path `/api/calls`), storing calls in Netlify Blobs (store `call-tracker`, key `calls`). Every request needs the passcode from the `CALLS_PASSCODE` env var, set in the Netlify UI for `pantaz-catalog` and never committed. `package.json` exists only so Netlify installs `@netlify/blobs` for that function. The site itself still has no build step.

## Analytics

Both pages load Umami Cloud (cookieless) from a `<script>` just before `</head>`. The same Umami website ID is also on Gary's vanrooyscrap.ca, because the free plan allows one website; the dashboard is split with a hostname filter. Keep `data-domains` in step on both sites if a domain is added. Never add the script to `c-han35w45/`. Any new page should carry the same tag.

## Deployment

GitHub `main` → Netlify (`pantaz-catalog` project, linked for continuous deployment) → pantaz.ca. No build command; publish directory is repo root.

**Never push to `main` (which deploys) without Nick saying go in the conversation.**

**Every deploy costs 15 Netlify credits, regardless of change size.** `netlify.toml`'s `ignore` rule skips a deploy when a commit touches no `*.html` file (so docs-only commits are free) — but any edit to an `.html` file (`index.html`, `about.html`, `terms.html`), however small, still costs one. Batch edits into a single commit/push; don't push-fix-push-fix on typos. When testing, use a local static server (a simple PowerShell `HttpListener` loop has worked fine in this environment — no Node/Python required) and verify visually (including at mobile width, e.g. 375px) before pushing.

## Known-real vs. known-placeholder content

**Real, live, do not treat as placeholder:** the headshot (`headshot.png`), the phone number (825) 438-3626 (Nick's actual personal number — Alberta area code because he's from Alberta, not a leftover placeholder), the email `Nick@Pantaz.ca`, the "My Story" bio content on the About page.

**Still placeholder / open:** job photos on the demo trades (gray boxes — stock photography is an accepted permanent fix, not just a stopgap). Payment collection uses Stripe payment links rather than code on the site. The live founding links ($200 Standard, $500 Showcase, since 2026-11-10) are on demo "Claim this site" bars. Links for the new $500 + $125/mo and $0 + $150/mo plans exist only in a Stripe sandbox so far: Link 1 passed a test checkout on 2026-12-19, and Link 2 hasn't been tested yet.

## Full context

This file covers repo-local conventions only. For the complete project history predating this repo, and a decisions log: https://claude.ai/code/artifact/2339e765-8d40-4dd4-9186-2e129d3eb2f3 (may lag — `CHANGELOG.md` in this repo is more current for anything recent).
