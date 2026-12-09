@AGENTS.md
@docs/START_HERE.md

# Sfrtna — durable project rules (repo-level)

Moved here on 4 Dec 2026 from `Desktop/CLAUDE.md`, which loaded for every
project on the Desktop. Only rules not already in `docs/START_HERE.md` are
listed here; START_HERE holds the owner's standing rules and the current
state, `PROJECT_HANDOVER.md` the full picture. Global engineering standards
stay in `~/.claude/CLAUDE.md`. Keep this section short and durable: no
status, no to-do.

## Core product requirement (owner, 5 Dec 2026 — permanent, top commercial priority)

Sfrtna is a genuine metasearch / price comparison, **not a directory of
booking sites** — flights, hotels, activities, transport and every service.
- Every supplier shown in comparison results has a genuine, verified live
  price and its own booking link. Never fabricate prices or availability.
- Missing prices are never replaced by a list of unpriced site buttons; a
  gap is a supply problem to fix.
- Reliable suppliers appear with or without commission; affiliate tracking
  is checked first and used whenever authorised.
- Direct integrations (airlines, hotels, booking platforms, activity
  providers) alongside authorised aggregators; never depend on intermediaries
  alone.
- Before integrating: verify commercial terms, API availability, the right
  to display the data, and feasibility.
- Keep growing legitimate coverage, result count, price accuracy and revenue;
  judge each change by customer value, trust, conversion, differentiation.

## Product and compliance

- Arabic-first (ar default, RTL; also en), Saudi/Gulf travellers, SAR by
  default. **Never books or takes payment**: no carts, passenger forms or card
  fields; every «احجز/اختر» leaves to the partner.
- **Visa (owner 9 Dec, decision F2):** show whether a visa is needed and its
  type ONLY from `src/data/visaStatus.ts` (Saudi passport; every entry has an
  official source + check date), always with «تأكّد قبل السفر». No status
  for a country or nationality not in that data («تحقّق من المصادر
  الرسمية» instead). Where to apply: official sources (IATA Travel Centre,
  Saudi MOFA, the country's own portal) and the agencies in
  `src/lib/visaProviders.ts` (Direct). Never invent a status or a visa URL.
- **No travel-insurance comparison for Saudi residents** — a licensed
  activity in Saudi Arabia. Insurance may appear only as a partner link
  without comparison, unless the owner decides otherwise after a regulatory
  review.
- Wikipedia **text** is never used. Wikimedia Commons **photos** are allowed
  only with the author + licence credit (owner decision 30 Nov;
  `src/lib/gallery.ts`).
- No personal email in code: the contact page reads `CONTACT_EMAIL` from
  `src/lib/contact.ts` and 404s without it.

## Deploy and environments

- Cloudflare Worker **`sfrtna`** (production) and **`sfrtna-staging`**
  (`wrangler.jsonc`, `release.yml`). Do not rename either: domain and
  secrets are attached to them.
- Push to `main` → `release.yml`: one build → staging → Site check + e2e →
  production only if green. **Never push to `main` or deploy without the
  owner's approval.** Work on a branch.
- `NEXT_PUBLIC_*` values are baked in at build time; a Worker secret cannot
  supply one. Public affiliate ids live as constants in code (Travelpayouts
  marker 778874 is public).
- Credentials: Claude never creates accounts, enters passwords or handles
  key values. The owner sets every Cloudflare / GitHub secret.

## Flights widget (hard-won facts)

- Travelpayouts White Label `wl_id=22604`
  (`src/components/FlightMetasearch.tsx`), mounted in `#tpwl-search` and
  `#tpwl-tickets` (keep these ids). It renders in a **shadow root** and adds
  `#tpwl-modals`: empty `children` does not mean it failed.
- Prefill code `?flightSearch=RUH1611IST23112` = ORIGIN + DDMM out + DEST +
  DDMM back (optional) + seats, set **before** the script loads; built by
  `src/lib/flightSearchCode.ts`, which returns `null` rather than guess. The
  widget was recorded (Sep 2026) to rewrite the page URL after a search, so a
  host page must not re-read its params after mount — not re-verified in the
  current code (4 Dec); check before relying on it.
- Keep the first line of `src/app/globals.css`:
  `@layer isolation, properties, theme, base, components, utilities;` — the
  widget's CSS reset in `@layer isolation` otherwise outranks every Tailwind
  utility. Expect this class of bug from any third-party script.

## Done means

Typecheck and lint as in START_HERE, **plus** every changed control tapped /
typed / submitted in Playwright on a mobile viewport, **plus** a live check
after the owner-approved deploy. Passing tsc/eslint alone is not "done".
