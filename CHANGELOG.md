# Changelog

Durable record of major decisions and milestones. Kept in the repo so it survives independently of any one chat session or Artifact.


## One-plan pricing on pantaz.ca, following the site audit (2026-12-19)

Followed `claude/pantaz-site-audit.md` (in the claude.ai project) and Nick's decisions from the same day.

- **Catalog section 01 rewritten.** The two founding tier cards ($1,200 → $200 Standard, $2,000 → $500 Showcase), the "optional upkeep" blocks and the Founding Client Program banner are gone. Section 01 now has one plan card: $500 setup + $125/mo, 6-month minimum, first payment $625, with hosting, domain and 2 small edits a month. Next to it is a plain-words fine-print card: minimum term, refund before launch, 2-month early-cancel fee, ownership, no GST/HST. Both cards link to /terms. Under the price: "If you were quoted a different price in writing, that quote applies."
- **Showcase dropped.** Old section 03 ("Do you actually need Showcase?") was removed and the preview's tier toggle replaced with a static "Sample site" tag. Sections renumbered 01–05. The premium rendering code is kept, unused.
- **Section 04 → new 03, "Keeping it running afterward":** what the $125/mo covers, and how the term works. The "skip it entirely", "no long-term contract" and "If you'd rather just own it" copy is gone.
- **Extra edits are $45 small / $150 large everywhere**; every "$15–45" was removed. The $0-down plan stays calls-only (not on the site). No pay button yet: it waits for live Stripe Link 1, and no test link goes on the site.
- **Claims:** "not a template" / "won't look like anyone else's" → "starts from a layout tested on trades sites, then built out with your services, photos and colours". "I build and run every site myself" → "run by me … you deal with me directly" (on both pages, ahead of Nick's brother doing launches). "Live within a few days of our first chat" → "Usually live within a week of getting your photos".
- **Samples:** four of the six `.com` sample domains were registered, real businesses' sites, so all six now use the reserved `.example` TLD. The HVAC sample's US-only "EPA certified" became "TSSA licensed". The open-in-new-tab sample page got a "Sample site · made-up business" badge, and the footer says the businesses, domains, reviews and ratings are made up.
- **About page:** the founding section (10 spots / $1,500 savings / $200 / $500) was replaced with a Pricing section (the same plan, the written-quote line and a /terms link). "Built by hand, not a template mill" and the "no outsourcing / the person who'll build your site" lines were reworded.
- Meta descriptions on both pages updated (no more "compare Standard vs. Showcase"). /terms is linked in both footers. CLAUDE.md's business rules were rewritten for the one-plan pricing.

## Terms page at pantaz.ca/terms (2026-12-19)

- **Added `terms.html`**, served at `/terms`. It is a placeholder until a lawyer-checked client agreement exists. Plans: Standard $500 setup + $125/mo (6-month minimum) and No money down $0 + $150/mo (12-month minimum). Full refund if a client cancels before launch, none after. Cancelling after launch but inside the minimum term costs 2 months' fee, or the months left if fewer (Nick confirmed this on 2026-12-19). The minimum term starts on the day of the first payment. A written quote overrides the page.
- These plans match the caller portal's Standard plan, **not** the catalog's one-time $1,200/$2,000 build + $100/mo retainer pricing. These are the new-lead prices decided on 2026-12-15. The page isn't linked from the catalog yet. Next, it gets saved as the terms URL in Stripe's public details, so the new payment links can require a terms checkbox.
- CLAUDE.md: added the 2026-12-15 pricing decision, a section on the terms page, the "never push to main without Nick's go" rule, and the current Stripe payment-link status.

## Umami analytics on pantaz.ca and vanrooyscrap.ca (2026-12-06)

- **Added Umami Cloud analytics** to the `<head>` of `index.html` and `about.html`. Umami is cookieless, so no cookie banner is needed for it. The free Hobby plan allows one website, so pantaz.ca and Gary's vanrooyscrap.ca share one Umami website (ID `63d07338-…`). Use Filter → Hostname in the Umami dashboard to see one site at a time.
- `data-domains` limits counting to pantaz.ca and vanrooyscrap.ca (with and without www), so Netlify previews and localhost don't count.
- Left off the private call tracker (`/c-han35w45/`) and off the demos on demo.pantaz.ca for now.
- Don't send Gary a share link to this Umami website: it would show pantaz.ca's stats too. Separate per-client dashboards need Umami Pro.

## Call tracker (2026-12)

- **Added a private call tracker** at an unlisted path (`/c-han35w45/`). It has a passcode lock, is hidden from search engines, and syncs between phone and laptop through a Netlify Function and Netlify Blobs. It replaces a claude.ai artifact version that couldn't be added to a phone home screen.
- `netlify.toml`'s ignore rule now also counts changes under `netlify/` and to `package.json`, so function changes deploy.

## Founding retainer raised to $60/mo (2026-11-10)

- The founding-client retainer is now **$60/mo for the first 6 months**, then $100/mo (was $40/mo). Changed on the catalog's price cards, founding-offer section and FAQ list, and in README/CLAUDE.md, so the site matches the Stripe checkout and the outreach emails.
- Demo sites on demo.pantaz.ca now carry a "Claim this site" bar linking to Stripe payment links: $200 for Standard demos, $500 for Showcase.

## Lead demos live at demo.pantaz.ca (2026-11-05)

- **16 demo sites for real leads are live** at `demo.pantaz.ca/<business>/`, built from `trades-site-template` with demo mode on. Each got a polish pass and at least one design element unique to that business. The source stays in `C:\Users\storm\code\pantaz-demos`, which is deliberately not in git (real business details and private send-notes).
- Hosting: Netlify project `pantaz-demos`, custom domain `demo.pantaz.ca` (CNAME at CanSpace → `pantaz-demos.netlify.app`). The domain was briefly blocked because `www.demo.pantaz.ca` had been added as an alias on `pantaz-catalog` by mistake; it was removed, leaving `www.pantaz.ca` as that project's only alias.
- Every page is noindex (meta tag, `X-Robots-Tag` header, robots.txt disallow-all). The bare `demo.pantaz.ca/` redirects to pantaz.ca. Internal notes never leave the PC (`build.py` copies public files only).
- An unlisted, noindexed directory page for Nick to switch between demos is generated by `build.py`; its address and per-demo status (`demos.json`) are in that folder, not here, because this repo is public.

## trades-site-template rebuilt and backed up (2026-10-30)

- **The template is no longer lost.** It was rebuilt on 2026-10-08 from this catalog's demos (config-driven static site, Standard/Showcase tiers, six example configs, a lead-brief → config converter, demo mode with disclaimers) but had existed only as a local git repo with no remote — the same single-copy risk that lost the original. On 2026-10-30 it was pushed to the **private** GitHub repo `nick-pantaz/trades-site-template` (`master`). It was kept private because it's the working toolkit the business sells. A health check the same day passed: all six examples and all five lead demos pass `scripts/check-config.mjs`.
- On this PC, Python is `py`, not `python` (the template README's commands say `python`). Node is available.
- The five lead demos in `C:\Users\storm\code\pantaz-demos` are still unpublished and not in git; `demo.pantaz.ca` DNS and the `pantaz-demos` Netlify domain were never set up.

## Favicon (2026-10-30)

- **Added a favicon** — the site had none, so tabs showed the browser's blank-page icon and every visit logged a `/favicon.ico` 404. The icon is the stepped-bar mark (same geometry as `.brand-mark`) in navy on a paper tile, so it stays visible on dark browser tabs. Three files at the repo root: `favicon.svg` (modern browsers), `favicon.ico` (16/32/48, older browsers and anything that requests `/favicon.ico` directly), and `apple-touch-icon.png` (180px, iPhone home-screen saves). Linked from the `<head>` of both pages. To change the design, edit `favicon.svg` and regenerate the other two to match.

## Retainer edits capped for everyone; founding counter made static (2026-10-07)

- **Dropped the founding clients' "unlimited small edits forever" signing bonus.** Every retainer client now gets 2 free small edits a month, with extras at $15–45 each. Founding clients keep only their discounted rate: $40/mo for the first 6 months, then $100/mo. Nick's reason: "unlimited forever" at $40/month could lose money on a demanding client. Updated section 04 and both price cards' `.retainer-split` blocks — founding and post-founding now differ only in price, so they were merged into one retainer line (founding / no-retainer). No other dollar figure changed.
- **Replaced the "0 / 10 spots filled" badge with static text, "Limited to 10 founding clients."** on the catalog's founding banner, and the matching "0 of 10 founding spots taken" line on the About page. Removed the clay pill styling (`.founding-progress` → plain mono `.founding-limit`); no JS referenced it.
- Docs: README/CLAUDE.md pricing sections updated to match, and the remaining prose references to the "Premium" tier now say Showcase (internal key still `premium`).
- Follow-up polish from a local browser test: the retainer label now reads "Retainer · $40/mo founding rate, then $100/mo" so it doesn't imply everyone pays $40; each `.retainer-split` heading now sits closer to its own text than to the item above; the founding paragraph on both pages opens "I'm opening a small number of spots…" so it no longer repeats the "Limited to 10" line or mixes "ten"/"10"; more space under the founding banner and between its heading row and paragraph on phones; price ranges standardised on "$15–45" in the docs to match the site.

## Pre-call copy pass: outcome-first hero, Showcase rename, retainer split (2026-09-18)

Prompted by a critique of the site read from a skeptical tradesperson's point of view, the night before the first round of cold calls. The finding: the design is fine, the *offer* was harder to follow than it needed to be, and the site sold the website as a product rather than the business outcome. Five priority changes were taken; ~24 other suggestions were deliberately deferred rather than redesigning the night before calls.

- **Fixed a live contradiction in the retainer terms.** The price cards said "2 free small edits a month — need more? $15–$45 per extra edit" while section 04 said founding clients who take the retainer get "unlimited small edits, forever." With the badge at 0/10, every visitor is a founding client, so both blocks described the same person and disagreed. Replaced the single run-on bullet in each card with an explicit three-state `.retainer-split` block: founding ($40/mo → $100/mo, unlimited small edits forever), post-founding ($100/mo, 2 edits, $15–$45 extra), and no-retainer ($45/$150, hosting becomes the client's own). **No dollar figure changed** — this was a presentation fix, not a pricing revision.
- **Renamed the Premium tier to Showcase** (visitor-facing strings only). Internal keys — `tier === "premium"`, `isPremium`, `cardPremium`, `.fit-premium`, `.why-premium` — were deliberately left alone. Added a `TIER_LABEL` display map because `barTag.textContent = state.tier.toUpperCase()` *generated* the preview-bar badge from the internal key, so the badge would have kept reading "PREMIUM" with no such string anywhere near it to grep for. `buildStandaloneDoc`'s `<title>` reuses the same map.
- **Hero rewritten from product to outcome** — "This is what your site could look like" → "A website that makes your business look as good as your work," with a subhead that leads on what Nick handles rather than how the page works.
- **Added an unnumbered "Why a website at all" section** between the hero and the blue box: the referral → look-you-up → find-your-site → call chain, aimed at trades whose work already comes from word of mouth. Placed unnumbered specifically so the existing 01–06 numbering didn't have to shift. Built by reusing `.timeline-list` / `.timeline-num` rather than new icons, which avoids the `svg()` sizing gotcha entirely.
- **"Building out my portfolio" reframed as the Founding Client Program** on both pages — the same honest fact (no prior clients) recast as the *reason* for the discount rather than a declaration of inexperience. The About page's credentials trio changed from `1st` / `100%` / `$1,500` to `10` / `1:1` / `$1,500`; "100% of my attention" was dropped because it isn't literally true alongside a full-time degree and sets an expectation that can't be held.
- **Two honesty fixes:** "Live in about two days from our first chat" → "within a few days" (breathing room on the first real build), and "the technical setup — search visibility" → "the basics search engines look for," since a website doesn't earn a ranking and shouldn't imply one.
- Service area stayed **Southwestern Ontario** — the critique assumed London-only, but the six demos are set in Brantford/Woodstock/Paris/Tillsonburg and would have contradicted it. The brand is **Pantaz Co.**, not "Pantaz & Co." as the critique wrote throughout.
- Deferred on purpose: section reorder, blue-box and fit-list rewrites, "template mill" wording, CTA rewrite, and demo job photos.

## About page, sixth trade, retainer restructure, mobile fixes (2026-09)

- **Added `about.html`** — Nick's real bio ("From Alberta to Western — and finally starting it": Western University engineering student, from Alberta, moved for school), an honest credentials section (reframed from raw 0/0/0 stats — which read as a red flag — to "1st portfolio build / 100% of my attention / $1,500 max founding savings"), both tiers' founding pricing shown side by side, and a contact CTA. Linked to/from the catalog via a `Catalog` ↔ `About` top-nav link on both pages.
- **Added Car Detailing as a sixth demo trade** (Prestige Auto Detailing) — targeting this vertical for Instagram DM outreach.
- **Swapped the picker order**: tier selection now comes before trade selection (01/02 swapped). Added a new numbered section 04, "Want to keep it up and use my website?" — a dedicated retainer explainer styled like the existing "Do you need Premium?" decision-helper, pushing "Why this works" and "Who's building this" to 05/06.
- **Founding offer revised twice**: first changed from "first 5 clients, retainer required" to "first 10 clients, no retainer required" (to grow the client base faster before selling the retainer harder); then a discounted founding retainer was reintroduced — $40/mo for the founding client's first 6 months (then $100/mo) — as an optional add-on, not a requirement.
- **Per-edit / retainer pricing clarified after a couple of false starts**: settled structure is $100/mo retainer (2 free small edits/month, hosting, support included) → $15–$45 for extra edits beyond that; **or** no retainer at all → $45 small edit / $150 large edit, hosting becomes the client's own responsibility (this "hosting requires the retainer" detail wasn't disclosed clearly anywhere before and now is). Founding clients who take the retainer additionally get unlimited small edits *forever* as a signing bonus, not just during their discounted 6 months.
- **Founding pricing surfaced directly on the pricing cards** (struck-through regular price next to the founding price) instead of only in a paragraph below — was "too much reading to find the number."
- **Added a real headshot** (`headshot.png`) to both the About page and the catalog's "Who's building this" section, replacing the placeholder circle. Added the phone number and email to the catalog page's contact section and footer (previously only on About).
- **Clarified the founder's phone number, (825) 438-3626, is real** — not a leftover placeholder. It has an Alberta area code because Nick is from Alberta and kept the number after moving to Ontario for school; this matches his bio and doesn't need to change.
- **Removed aerial/drone photography language sitewide** (Premium tier bullet, a highlights card, the footer disclaimer, a demo placeholder, and several gallery captions) — commercial drone work needs authorization that was never confirmed, and none of these lines should promise more than "a website."
- **Fixed all five demo trades' placeholder phone numbers**, which used invalid NANP exchange codes starting with 0 (e.g. 019, 042) — moved to the `555-01XX` range reserved for fictional numbers.
- **Removed a leaked internal placeholder-note** that had accidentally shipped as live, visitor-facing text on the About page ("...swap it for a real one before this page goes live") — caught during a full site audit; a lesson to not leave TODO-style notes in rendered copy.
- **A referral program was drafted (a "$100 you / $100 them" structure) then explicitly removed** the same session — terms weren't finalized. Not currently on the site; treat re-adding it as a fresh decision requiring real terms, not a restore.
- **Two real mobile bugs found from user-supplied screenshots and fixed**: (1) the live-preview's browser-bar (domain + tier toggle + "Open in new tab") overflowed off-screen on narrow viewports instead of wrapping — added `flex-wrap` and made the wrapped row stretch full-width instead of clustering left with dead space on the right; (2) two icons (`.phone-pill`, `.mobile-call-bar`) rendered "massive" because the shared `svg()` helper never sets width/height on the raw tag and these two spots were missing their own sizing rule (see CLAUDE.md's icon-sizing note).
- **Widened prose text sitewide to match full-width card sections** — several paragraphs had ch-based reading-width caps that looked increasingly inconsistent (narrower than neighboring cards) after the About page's shell was widened from 780px to 1080px earlier. Most were simply uncapped; the About page's "My Story" section instead got a two-column treatment (heading in a narrow left column, paragraphs in the wider right column) so line length stays comfortable without looking narrower than the page around it.
- Netlify credits confirmed to cost 15 per deploy **regardless of file type** — the `netlify.toml` ignore-build rule only helps for genuinely docs-only commits (no `*.html` touched); any HTML change still costs a deploy, so batching real changes together still matters.
- `trades-site-template` status as of this update: possibly recoverable — it may still exist on Nick's Calgary PC, which was powered off. Not confirmed lost permanently; check with Nick before assuming.

## Recovery & infrastructure (2026-09)

- **Made the preview-bar tier badge clickable** — toggles Standard/Premium in sync with the pricing cards, no scroll required.
- **Linked GitHub repo to Netlify for continuous deployment** — pushes to `main` now auto-deploy to pantaz.ca. Previously deploys were manual (CLI upload).
- **Pushed recovered source to GitHub** (`nick-pantaz/Pantaz-Co.`) — first durable, version-controlled copy of this project.
- **Rebuilt the catalog from scratch** after the original source (in a Claude session's scratchpad) became unreachable when its drive was lost. Reconstructed by diffing the Claude Artifact copy (still "Curbly"-branded) against the live pantaz.ca DOM — only branding strings (title, meta tags, header wordmark) had drifted; everything else verified render- and behavior-identical to production.
- **`trades-site-template`** (the separate reusable template for building each client's real site) was lost in the same drive failure and, unlike the catalog, was never deployed publicly — not reconstructable. Treated as gone unless a backup surfaces.
- Corrected contact email to `Nick@Pantaz.ca` (previously `Nick@Pantaz.com`, which didn't match the live `.ca` domain).
- Clarified that stock photography is an accepted fix for the placeholder job photos on demo trades, not just a fallback.

## Launch (earlier)

- Connected the `pantaz.ca` domain (A record + www CNAME) — confirmed live with valid SSL.
- Rebranded the whole catalog from **"Curbly"** to **"Pantaz Co."** — same visual system, name only.
- Deployed to Netlify. Hit a snag: the whole Netlify account had visitor SSO required on all sites, traced to a setting cached on the individual site that didn't sync from the account-level toggle — fixed directly.
- Full review pass: rewrote the founding offer as a named discount with a 6-month minimum term, added a credibility section (name, city, photo placeholder, timeline, call-to-action), localized demo content to real Southwestern Ontario towns and 519/226 numbers, fixed a mobile scroll trap and a quirks-mode bug.

## Build (earliest)

- Discovered the real brand ("Curbly") via a linked Design Canvas and reskinned the catalog's outer shell to match — navy/clay/cream, Source Sans 3 + IBM Plex Mono, stepped-bar logo.
- Built **The Site Catalog**, an interactive single-link pitch tool: pick a trade, compare tiers, see live pricing. First version used placeholder "blueprint" styling and fictional towns.
- Built **trades-site-template**: a reusable Standard/Premium static template for cleaning, reskinned into landscaping, general contracting, HVAC, and handyman by editing one config file. *(Lost — see above.)*
