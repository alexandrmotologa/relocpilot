<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="RelocPilot Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">RelocPilot</h1>

<p align="center">
  Cross-border relocation critical-path scheduler, rolling 183-day tax residency calculator, and RFC-5545 deadline calendar generator.
</p>

<p align="center">
  <a href="https://relocpilot.vercel.app"><strong>Live Demo</strong></a> &bull;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &bull;
  <a href="docs/COMPLIANCE_RULES.md">Compliance Rules</a> &bull;
  <a href="docs/API.md">API Reference</a> &bull;
  <a href="docs/supabase_schema.sql">SQL Schema</a> &bull;
  <a href="LICENSE">MIT License</a>
</p>

<p align="center">
  <img src="docs/images/relocpilot_demo.gif?raw=true" alt="RelocPilot Live End-to-End Walkthrough" width="840" />
</p>

## Overview

RelocPilot helps People Ops, Global Mobility, and Legal teams plan cross-border employee relocations and evaluate international Work-from-Anywhere (WFA) requests before a missed apostille deadline or an unexpected 183-day tax residency breach happens.

It combines three deterministic engines with an optional natural-language travel parser and human-in-the-loop sign-off gates:

1. **Global Mobility Command Center (`/`)**: Opens with a critical-path corridor countdown strip in business days (`bd`) and radial 183-day residency meters across active jurisdictions, paired with live KPI counts, an automation versus human governance matrix, and an audit trail with SSRF-safe webhook dispatch.
2. **Relocation Case Builder and Critical-Path Timeline (`/cases`)**: Computes reverse topological milestone schedules from a target start date across six EU, Moldova, Netherlands, and UK visa corridors, flags infeasible kickoff dates and expiring passports or 90-day police clearances, supports milestone sign-offs plus HR and Legal gates, and exports RFC-5545 `.ics` deadline calendars (`STATUS:CONFIRMED` or `STATUS:TENTATIVE`) alongside printable A4 compliance briefs.
3. **Work-from-Anywhere and 183-Day Tax Calculator (`/wfa-tracker`)**: Parses natural-language travel requests or custom date ranges, runs exact calendar-day set union over trailing 365-day windows, renders a daily rolling presence trajectory chart with `150d` and `183d` thresholds, detects Permanent Establishment (PE) contract-signing exposure above 30 days, computes the maximum safe return date when blocked, and gates Tax or Legal approval.
4. **Visa Corridors and Compliance Export (`/corridors`)**: Inspects and tunes corridor SLA business days, restores per-corridor defaults, and exports company-wide mobility records as RFC-4180 CSV with spreadsheet formula neutralization.

## Screenshots

| Command Center (`1440x900`) | Critical-Path Case Builder (`1440x900`) |
|---|---|
| ![Command Center](docs/images/command-center-desktop.png?raw=true) | ![Case Builder](docs/images/cases-critical-path.png?raw=true) |

| 183-Day WFA Tax Radar (`1440x900`) | Corridors & Mobile View (`375x812`) |
|---|---|
| ![WFA Tax Radar](docs/images/wfa-183-day-radar.png?raw=true) | ![Mobile Command Center](docs/images/mobile-command-center.png?raw=true) |

## Ecosystem Positioning (0% Overlap)

RelocPilot owns cross-border visa critical paths and international remote tax residency with zero overlap against adjacent HR, Finance, and Geo tools:

- [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot): handles single-country Moldova employee onboarding, domestic leave overlap, and exit financial liquidation.
- [hirescore](https://github.com/alexandrmotologa/hirescore): handles weighted CV rubric scoring with verbatim quotes and interview slot scheduling.
- [shiftpilot](https://github.com/alexandrmotologa/shiftpilot): handles 24/7 shift scheduling, 11-hour daily rest rules, and overtime replacement ranking.
- [payrollguard](https://github.com/alexandrmotologa/payrollguard): handles monthly pre-close payroll ledger reconciliation, duplicate IBAN detection, and SHA-256 release manifests.
- [offerbench](https://github.com/alexandrmotologa/offerbench): handles compensation band calibration, pay compression checks, and gross-to-net candidate offer simulation.
- [expensepilot](https://github.com/alexandrmotologa/expensepilot): handles employee travel claim audits, per-diem caps, and duplicate receipt detection.
- [geogate](https://github.com/alexandrmotologa/geogate): handles low-latency local IP geolocation and edge geofencing using MaxMind MMDB radix tries.
- `relocpilot`: computes backward visa permit critical paths across international corridors, tracks rolling 365-day tax residency presence and PE risk, and generates RFC-5545 milestone calendars behind HR and Legal approval gates.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5.8
- **Styling:** Tailwind CSS v4 (Nordic Atlas palette: `#F0FDFA`, `#0F766E`, `#C2410C`, `Outfit`, `Plus Jakarta Sans`, `IBM Plex Mono`)
- **Validation & AI:** Zod schemas, Gemini / OpenAI / Anthropic server or session BYOK parsing with deterministic regex and country-lexicon fallback
- **Persistence:** Optional Supabase Postgres (`relocpilot_*` tables with Row Level Security and server secret gate) plus browser `localStorage` fallback
- **Testing & Quality:** Vitest unit and API route tests (`25/25`), TypeScript `tsc --noEmit`, ESLint, AccessLumens WCAG 2.1 AA (`100/100`), and 6-viewport Playwright verification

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
