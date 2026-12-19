# `relocpilot`: Architecture, Engineering and Vercel Deployment Master Plan

> Global mobility, backward critical-path work permit scheduler, and rolling 183-day tax residency compliance engine.
> Target positioning: Applied AI Engineer, Global HRTech Architect, Full-Stack Systems Engineer.
> Ecosystem synergy: Extends your HR automation ecosystem into cross-border visa timelines and remote Work-from-Anywhere (WFA) tax compliance, complementing domestic HR operations in [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot) with 0% overlap.

## 1. Executive Summary and Strategic Positioning

### 1.1 Real-World Business Problem
When remote-first or international teams relocate engineers or approve requests to work abroad for several weeks, HR and People Ops face three costly compliance traps:
1. **Unrealistic target start dates:** Recruiters promise a relocation start date without working backward through apostille lead times, police clearance validity windows (90 days), embassy biometric waits, and permit processing SLAs.
2. **Accidental 183-day tax residency breaches:** Employees combining vacation extensions, family visits, and remote "Work-from-Anywhere" stints quietly cross the 183-day rolling 365-day threshold in a foreign country, creating unexpected corporate withholding and individual tax liability.
3. **Permanent Establishment (PE) triggers and expired documents:** Sending a VP or Sales Lead with contract-signing authority to work remotely from a jurisdiction triggers corporate PE risk far earlier than 183 days, while expired passports invalidate permit renewals mid-process.

### 1.2 Ecosystem Positioning (0% Overlap)
Across adjacent HR, Finance, and Geo tools, RelocPilot has zero functional duplication:
- [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot): Handles single-country Moldova employee onboarding, local public-holiday leave overlap, and exit financial liquidation.
- [hirescore](https://github.com/alexandrmotologa/hirescore): Handles CV rubric scoring with quote citations and interview slot scheduling.
- [shiftpilot](https://github.com/alexandrmotologa/shiftpilot): Handles local shift scheduling, 11-hour daily rest compliance, and overtime cost ranking.
- [payrollguard](https://github.com/alexandrmotologa/payrollguard): Handles monthly pre-close payroll ledger reconciliation, duplicate IBAN detection, and SHA-256 release manifests.
- [offerbench](https://github.com/alexandrmotologa/offerbench): Handles compensation band calibration, pay compression analysis, and gross-to-net candidate offer modeling.
- [expensepilot](https://github.com/alexandrmotologa/expensepilot): Handles employee travel claim audits, per-diem caps, and duplicate receipt detection.
- [geogate](https://github.com/alexandrmotologa/geogate): Handles low-latency IP geolocation and edge geofencing via local MMDB radix tries.
- `relocpilot` (this project): Automates **cross-border relocation critical-path planning and international remote tax compliance**. It computes deterministic backward milestone schedules from target start dates across multiple visa corridors, tracks rolling 365-day jurisdiction presence (`183-day` rule + PE authority risk), watches document validity countdowns, parses embassy/WFA requests in natural language, and exports `.ics` deadline calendars + A4 Relocation Compliance Packs upon HR/Legal approval.

### 1.3 Portfolio, GitHub and LinkedIn Positioning
- GitHub metadata coupling (12 topics across 4 dimensions):
  - Primary Domain: `global-mobility`, `hr-tech`, `tax-compliance`, `visa-automation`
  - Protocols / Formats: `ics-calendar`, `json-schema`, `csv-export`
  - Engineering Patterns: `critical-path-scheduling`, `human-in-the-loop`, `deterministic-rules`
  - Stack / Category: `nextjs`, `typescript`, `supabase`
- 90-second demo hook: Create a relocation case from Chisinau to Berlin (`EU Blue Card`, with spouse dependent and target start date), watch `relocpilot` immediately detect **`TIMELINE_INFEASIBLE`** (`-19 days` shortfall on apostille + embassy SLA) and propose the earliest valid start date, then evaluate a natural-language Work-from-Anywhere request showing a live **rolling 365-day counter hitting `172/183` days** and blocking an over-threshold stay before HR/Legal signs off.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|        Intake Layer (Relocation Cases + Natural-Language WFA)         |
|   Corridor Rules, Dependents, Passport Expiry  +  Travel History      |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|         Critical-Path Scheduler & Rolling 183-Day Tax Engine          |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Backward Milestone Planner  |---->| Rolling 365-Day Residency & |  |
|  | - Apostille, Police Check,  |     | PE Risk Evaluator           |  |
|  |   Embassy, Permit SLAs      |     | - Exact day-set union math  |  |
|  | - Earliest feasible start   |     | - 150d Warn / 183d Block    |  |
|  | - Document expiry countdown |     | - Signing-authority PE check|  |
|  +-----------------------------+     +-----------------------------+  |
|                                                    |                  |
|                                                    v                  |
|  +-----------------------------------------------------------------+  |
|  |           Dual AI Travel/Visa Request Parser & .ICS Gen         |  |
|  |  - Gemini Server / BYOK + deterministic date/country NLP rules  |  |
|  |  - RFC-5545 milestone calendar invite generator                 |  |
|  +-----------------------------------------------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  HR / Legal Sign-Off & Pack |
|  - Isolated relocpilot_*      |         |  - Approve / Adjust Date    |
|    tables + RLS policies      |         |  - A4 Mobility Brief (.md)  |
|  - Rate Limits & Audit Log    |         |  - RFC-5545 .ICS + CSV      |
+-------------------------------+         +-----------------------------+
```

## 3. Mathematical, Algorithmic and Domain Rules

### 3.1 Backward Critical-Path Visa Scheduler
For each supported mobility corridor $K$ (e.g., `DE_BLUE_CARD`, `DE_CHANCENKARTE`, `RO_HIGH_SKILLED`, `MD_IT_PARK_PERMIT`, `NL_HSM_SPONSOR`, `UK_SKILLED_WORKER`):
- Stores ordered dependency graph of steps (`stepId`, `leadBusinessDays`, `dependsOn`, `validForDays`, `requiresDependentMultiplier`):
  - Example critical chain: `Apostille & Sworn Translation` -> `Criminal Record Check (valid 90d)` -> `Embassy Visa Appointment` -> `Work Permit Decision` -> `Entry & Local Tax Registration`.
- Given requested `targetStartDate`, runs topological reverse-pass (`latestFinish - leadBusinessDays` excluding weekends) to determine `requiredKickoffDate`:
  - **Feasibility Invariant:** If `requiredKickoffDate < today`, verdict is **`TIMELINE_INFEASIBLE`**, returning `shortfallBusinessDays` and `earliestCompliantStartDate` computed via forward topological pass from `today`.
- **Validity Expiry Guard:** Flags **`DOCUMENT_EXPIRY_RISK`** if `criminalCheckDate + 90 days < embassyAppointmentDate` or if `passportExpiryDate < estimatedPermitEndDate + 180 days`.

### 3.2 Rolling 365-Day Tax Residency & Permanent Establishment (PE) Math
Let $S = \{[a_1, b_1], \dots, [a_m, b_m]\}$ be an employee's historical and proposed stays in jurisdiction $J$. For any date $d$ inside a proposed WFA window, total presence over the trailing 365-day rolling window $[d - 364, d]$ uses exact calendar-day set union (so overlapping entries never double-count):
$$\text{PresenceDays}_{365}(d) = \left|\bigcup_{i=1}^{m} \bigl([a_i, b_i] \cap [d - 364, d]\bigr)\right|$$
$$\text{PeakRollingDays} = \max_{d \in \text{ProposedStay}} \text{PresenceDays}_{365}(d)$$
- `PeakRollingDays < 150`: **`COMPLIANT`** (unless `hasContractSigningAuthority && proposedDays > 30` in a non-entity jurisdiction -> **`PE_AUTHORITY_REVIEW`**).
- `150 <= PeakRollingDays < 183`: **`APPROACHING_THRESHOLD`** (warnings + remaining safe-harbor day budget).
- `PeakRollingDays >= 183`: **`BLOCKED_TAX_RESIDENCY`**, computing automatically the **maximum compliant checkout date** before hitting day 183.

### 3.3 RFC-5545 Milestone Calendar Export
Upon HR/Legal sign-off, compiles critical visa deadlines (`Apostille Cutoff`, `Embassy Submission`, `Passport Renewal Alert`, `90-Day Clearance Expiry`) into a valid RFC-5545 `.ics` bundle (`CRLF`, 75-octet folding, UTC timestamps).

### 3.4 Security and Validation Guardrails
- Natural-language WFA/relocation prompt capped at `1,000` characters; strict ISO date (`YYYY-MM-DD`) and passport validity checks.
- Per-IP rate limiting via Supabase (`relocpilot_rate_limits`: 5 AI parses per 2 minutes, 25/day per hashed IP, 120/day global cap) with instant deterministic regex/country-lexicon parser fallback.
- Anti-SSRF guard on outbound Slack `#global-mobility` / Webhook notifications.

### 3.5 Edge Cases and Deterministic Invariants
- **Weekend and DAG Scheduling Boundaries:** Backward and forward milestone walks skip Saturdays and Sundays. If `leadBusinessDays` is `0`, start and finish resolve to the same business day. A topological sort validates the step dependency graph and rejects cyclic corridor definitions.
- **Dependent Multiplier Handling:** When `hasDependents` is true, corridor steps flagged with `requiresDependentMultiplier` scale their `leadBusinessDays` by `Math.ceil(leadBusinessDays * dependentMultiplier)` so family apostille and biometric queues are reflected in the reverse pass.
- **Same-Day and Past Target Dates:** If `targetStartDate <= referenceDate` or `requiredKickoffDate < referenceDate`, the scheduler marks the case `TIMELINE_INFEASIBLE` and computes `shortfallBusinessDays` plus `earliestCompliantStartDate` from `referenceDate`.
- **Overlapping and Multi-Jurisdiction Stays:** Historical stays are partitioned by `jurisdictionCode` before computing the 365-day rolling union, preventing days spent in Germany from inflating a Portugal threshold check. Overlapping stays in the same jurisdiction are merged via calendar-day set union so days are counted once.
- **Zero Safe-Harbor Edge Case:** If prior stays alone place day 1 of a proposed stay at or above 183 rolling days, `maxSafeReturnDate` returns `null` with a clear explanation that zero safe-harbor days remain until prior stays age out of the 365-day window.
- **Concurrent PE and Threshold Risk:** When an employee holds contract-signing authority in a jurisdiction without a corporate entity and proposes more than 30 days, PE review is flagged independently even if rolling presence remains under 150 days.
- **RFC-5545 Folding and Escaping:** Long event summaries or descriptions exceeding 75 UTF-8 octets fold with `\r\n ` without breaking multi-byte UTF-8 sequences, and reserved characters (`\`, `;`, `,`, newlines) are escaped per RFC 5545.
- **Prompt Domain and Rate-Limit Fallback:** Prompts outside mobility, travel, visa, or relocation scope are rejected cleanly with guidance. When server AI keys are absent or rate limits are reached, the deterministic date and country-lexicon parser returns structured results without failing the intake flow.

## 4. Core Workflows, Human Gates and UI Routes

1. `/` (**Global Mobility Command Center**):
   - Live KPI cards: Active Relocation Cases, Timeline Infeasibility Alerts, Pending WFA Tax Checks, Expiring Documents (<90d).
   - Autopilot vs. Human Responsibility Matrix contrasting automated critical-path math and 183-day rolling calculations against mandatory HR/Legal permit filing and tax-exception sign-offs.
   - Audit Trail & Outbox (`#global-mobility`, candidate checklist email preview, SSRF-safe Webhook POST).
2. `/cases` (**Relocation Case Builder & Critical-Path Timeline**):
   - Create or inspect active cross-border relocation cases (corridor, nationality, dependents toggle, passport expiry, target start date).
   - Visual reverse-scheduled milestone timeline highlighting bottleneck steps, earliest feasible start date recalculation button, and interactive human sign-offs per government milestone.
   - Export A4 Printable Relocation Compliance Brief (`.txt` / `.md` / Print A4) + `.ics` deadline bundle.
3. `/wfa-tracker` (**Work-From-Anywhere & 183-Day Tax Calculator**):
   - Natural-language request box (`"Need 28 remote days in Lisbon Oct 5 to Nov 1"` or custom date picker) + toggle for executive/contract-signing PE sensitivity.
   - Visual 365-day rolling presence bar showing exact prior stays + proposed stay + auto-calculated **Max Safe Return Date** if blocked.
   - Human Gate: Tax/Legal Counsel Approve with Conditions or Reject Request.
4. `/corridors` (**Visa Corridors, Country SLAs & Compliance Export**):
   - Inspect/customize country SLA lead days, 183-day warning buffers, and export company-wide mobility compliance logs as RFC-4180 CSV.

## 5. UX, Visual Design Identity, Accessibility and Persistence

### 5.1 Differentiated Visual Identity & Layout Architecture (Anti-Template Rule)
To stand apart visually across the portfolio (never sharing a generic KPI-plus-table template):
- **Design Genre & Palette:** *Nordic Atlas & Mobility Radar* on soft mist canvas (`#F0FDFA` / `#FFFFFF`) with Deep Ocean Teal (`#0F766E`), Terracotta Deadline Alert (`#C2410C`), and Charcoal Slate (`#1E293B`).
- **Typography Pairing:** `Outfit` geometric headings paired with `Plus Jakarta Sans` UI copy and `IBM Plex Mono` (`tabular-nums`) for ISO dates and rolling 183-day presence tallies.
- **Distinct Home (`/`) Architecture:** Opens with a **Critical-Path Corridor Countdown Strip + 183-Day Residency Radial Meters** across active jurisdictions, emphasizing backward deadline feasibility before listing individual cases.

### 5.2 Accessibility, UI Standards & Persistence
- **Product UI:** Clean English-only SaaS interface (`EN`), `tabular-nums` on all day counts, rolling totals, and dates, `white-space: nowrap; flex-shrink: 0` on all buttons, corridor pills, and status badges.
- **Responsive & WCAG 2.1 AA:** Verified across `320px` to `1920px` with zero horizontal overflow (dedicated mobile card timelines replacing wide Gantt bars below `768px`); Escape/backdrop close on modals; visible focus rings.
- **Supabase Persistence:** Isolated `relocpilot_*` tables in Supabase Postgres with RLS + per-session workspace state and `localStorage` fallback.

## 6. Directory Structure

```text
relocpilot/
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Global Mobility Command Center
│   │   ├── cases/page.tsx                   # Relocation Critical-Path & .ICS Builder
│   │   ├── wfa-tracker/page.tsx             # Rolling 183-Day Tax Residency Evaluator
│   │   ├── corridors/page.tsx               # Visa Corridor SLAs, Policies & CSV Export
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           └── parse-travel/route.ts    # Natural-language WFA & visa note parser
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal
│   │   └── shared/                          # HitlBadge, ActionLoader, RollingGauge, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts
│       ├── domain/                          # critical-path.ts, tax-residency.ts, ics.ts
│       ├── data/seed.ts                     # Realistic EU/MD/UK corridors & travel histories
│       ├── storage/                         # types.ts, supabase-server.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── COMPLIANCE_RULES.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/                                   # Vitest critical-path, set-union 183d & ICS tests
├── .env.example
├── LICENSE
├── package.json
├── README.md
└── MASTER_PLAN.md
```

## 7. Implementation and Verification Roadmap

1. **Phase 1: Critical-Path Scheduler, Rolling 183-Day Set Math & ICS (`src/lib/domain/`, `tests/`)**
   - Implement exact reverse/forward topological corridor scheduler, exact calendar-day set-union 365-day presence evaluator, PE authority check, and RFC-5545 `.ics` generator with full Vitest coverage.
2. **Phase 2: Natural-Language Travel Parser, Security & Persistence (`src/lib/ai/`, `src/lib/storage/`, `src/app/api/`)**
   - Implement `/api/ai/parse-travel` with Zod validation and deterministic date/country parser fallback, anti-SSRF webhooks, and isolated `relocpilot_*` Supabase schema.
3. **Phase 3: UI Pages, Responsive Timelines & Exports (`src/app/`, `src/components/`)**
   - Build all 4 pages with `ActionLoader`, toast notices, mobile-friendly timeline views, A4 compliance brief, `.ics` bundle download, and CSV export.
4. **Phase 4: Audit, Accessibility, Media & Deployment**
   - Pass `vitest run`, `tsc --noEmit`, `eslint .`, `next build`, Playwright 6-viewport audit, `accesslumens` (`0` Critical/Serious), and live Vercel deploy.
