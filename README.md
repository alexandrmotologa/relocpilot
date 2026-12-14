<h1 align="center">RelocPilot</h1>

<p align="center">
  Cross-border relocation critical-path scheduler, rolling 183-day tax residency calculator, and RFC-5545 deadline calendar generator.
</p>

<p align="center">
  <a href="docs/ARCHITECTURE.md">Architecture</a> &bull;
  <a href="docs/COMPLIANCE_RULES.md">Compliance Rules</a> &bull;
  <a href="docs/API.md">API Reference</a> &bull;
  <a href="docs/supabase_schema.sql">SQL Schema</a> &bull;
  <a href="LICENSE">MIT License</a>
</p>

## Overview

RelocPilot helps People Ops, Global Mobility, and Legal teams plan cross-border employee relocations and evaluate international Work-from-Anywhere (WFA) requests before a missed apostille deadline or an unexpected 183-day tax residency breach happens.

It combines three deterministic engines with an optional natural-language travel parser and human-in-the-loop sign-off gates:

1. **Global Mobility Command Center (`/`)**: Opens with a critical-path corridor countdown strip and radial 183-day residency meters across active jurisdictions, paired with live KPI counts, an automation versus human responsibility matrix, and an audit trail with outbox dispatch.
2. **Relocation Case Builder and Critical-Path Timeline (`/cases`)**: Computes reverse topological milestone schedules from a target start date across EU, Moldova, Netherlands, and UK visa corridors, flags infeasible kickoff dates and expiring passports or 90-day police clearances, supports milestone sign-offs, and exports RFC-5545 `.ics` deadline calendars plus printable A4 compliance briefs.
3. **Work-from-Anywhere and 183-Day Tax Calculator (`/wfa-tracker`)**: Parses natural-language travel requests or custom date ranges, runs exact calendar-day set union over trailing 365-day windows, detects Permanent Establishment (PE) contract-signing exposure above 30 days, calculates the maximum compliant return date when a stay reaches day 183, and gates tax or legal approval.
4. **Visa Corridors and Compliance Export (`/corridors`)**: Inspects and tunes corridor SLA business days, dependent multipliers, and residency warning buffers, and exports company-wide mobility records as RFC-4180 CSV.

## Ecosystem Positioning (0% Overlap)

Across the 247 repositories in `B:\workgit`, RelocPilot owns cross-border visa critical paths and international remote tax residency with zero overlap against adjacent HR, Finance, and Geo tools:

- `hr-autopilot`: handles single-country Moldova employee onboarding, domestic leave overlap, and exit financial liquidation.
- `hirescore`: handles weighted CV rubric scoring with verbatim quotes and interview slot scheduling.
- `shiftpilot`: handles 24/7 shift scheduling, 11-hour daily rest rules, and overtime replacement ranking.
- `payrollguard`: handles monthly pre-close payroll ledger reconciliation, duplicate IBAN detection, and SHA-256 release manifests.
- `offerbench`: handles compensation band calibration, pay compression checks, and gross-to-net candidate offer simulation.
- `expensepilot`: handles employee travel claim audits, per-diem caps, and duplicate receipt detection.
- `geogate`: handles low-latency local IP geolocation and edge geofencing using MaxMind MMDB radix tries.
- `relocpilot`: computes backward visa permit critical paths across international corridors, tracks rolling 365-day tax residency presence and PE risk, and generates RFC-5545 milestone calendars behind HR and Legal approval gates.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5.8
- **Styling:** Tailwind CSS v4 (Nordic Atlas & Mobility Radar palette: `#F0FDFA`, `#0F766E`, `#C2410C`, `Outfit`, `Plus Jakarta Sans`, `IBM Plex Mono`)
- **Validation & AI:** Zod schemas, Gemini / OpenAI / Anthropic server or BYOK parsing with deterministic regex and country-lexicon fallback
- **Persistence:** Optional Supabase Postgres (`relocpilot_*` tables with Row Level Security and server secret gate) plus browser `localStorage` fallback
- **Testing:** Vitest unit and route tests, TypeScript `tsc --noEmit`, ESLint, and Playwright responsive/accessibility verification

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Without external API keys or database credentials, the app runs locally using `localStorage` and the deterministic travel parser.

## Verification Commands

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

## License

MIT. See [LICENSE](LICENSE).
