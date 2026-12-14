# RelocPilot Architecture

## System Overview

RelocPilot separates deterministic compliance calculation from natural-language intake and optional cloud persistence:

1. **Domain Layer (`src/lib/domain/`)**:
   - `critical-path.ts`: Validates corridor step DAGs, executes reverse topological scheduling from `targetStartDate` (excluding weekends and applying dependent multipliers), runs a forward pass from `referenceDate` when `requiredKickoffDate < referenceDate` to propose `earliestCompliantStartDate`, and checks 90-day criminal record validity plus 180-day passport buffers.
   - `tax-residency.ts`: Converts stay intervals into UTC epoch day integers, partitions historical stays by jurisdiction, performs exact calendar-day set union over `[d - 364, d]` for every day `d` in the proposed stay, evaluates `150`-day warning and `183`-day blocking thresholds, flags `PE_AUTHORITY_REVIEW` when `hasContractSigningAuthority` is active beyond 30 days in a non-entity jurisdiction, and solves for the latest safe checkout date.
   - `ics.ts`: Serializes critical relocation milestones, passport buffer alerts, criminal clearance expiries, and WFA safe return cutoffs into RFC-5545 calendars with `CRLF` line endings, `STATUS:CONFIRMED` or `STATUS:TENTATIVE` gating, proper text escaping, and 75-octet UTF-8 folding.
   - `csv.ts`: Serializes relocation cases and WFA evaluations into RFC-4180 CSV with spreadsheet formula-injection neutralization.
2. **AI Intake and Security Layer (`src/lib/ai/`, `src/lib/utils/security.ts`, `src/lib/utils/url-guard.ts`)**:
   - `client.ts`: Routes `/api/ai/parse-travel` requests to Gemini, OpenAI, or Anthropic (server env key or user-supplied BYOK key) with strict Zod output validation.
   - `fallback.ts`: Parses employee names, dates, durations, jurisdictions, cities, dependents, and contract-signing signals deterministically via regex and a curated European/UK/Moldova city lexicon when AI keys are absent, disabled, or rate-limited.
   - `rate-limit.ts`: Enforces burst (`5` requests / `2` minutes), per-IP daily (`25` / day), and global daily (`120` / day) caps via Supabase `relocpilot_rate_limits` or in-memory buckets.
   - `url-guard.ts` & `security.ts`: Share syntax validation across client settings and server dispatch, enforcing HTTPS-only outbound webhooks, blocking loopback/private/link-local/cloud-metadata IPv4 and IPv6 ranges, verifying DNS resolution before dispatch, and hashing client IPs with SHA-256.
3. **Persistence Layer (`src/lib/storage/`)**:
   - `supabase-server.ts`: Reads and writes normalized `relocpilot_workspaces`, `relocpilot_cases`, `relocpilot_wfa_requests`, `relocpilot_corridors`, `relocpilot_audit_log`, and `relocpilot_outbox` tables using a custom `x-relocpilot-server-secret` header verified by a `SECURITY DEFINER` function in `relocpilot_internal`.
   - `local-store.ts` and `store.tsx`: Provides seamless client-side persistence when Supabase is not configured, syncing mutations to `/api/workspace` when active.
