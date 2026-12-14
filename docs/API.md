# RelocPilot API Reference

## `GET /api/health`

Returns runtime status and configuration flags (never exposing secret values):

- `status`: `"ok"`
- `persistence`: `"supabase"` or `"local"`
- `aiProviders`: boolean availability map for `gemini`, `openai`, `anthropic`, and `deterministic`

## `GET /api/workspace?workspaceId=default`

Loads the full workspace state (corridors, relocation cases, WFA requests, travel history, audit log, and outbox) from Supabase or returns `localMode: true` when Supabase is not configured.

## `PUT /api/workspace`

Enforces a `256 KB` payload byte limit (`413` on overflow), validates the workspace payload with Zod (`RelocPilotWorkspaceSchema`), and persists normalized rows to Supabase.

## `POST /api/ai/parse-travel`

Parses a natural-language Work-from-Anywhere or relocation request into structured fields (`intent`, `employeeName`, `jurisdictionCode`, `city`, `startDate`, `endDate`, `durationDays`, `hasDependents`, `hasContractSigningAuthority`, `corridorId`, `summary`).

- Input limit: `prompt` between `3` and `1000` characters.
- Enforces domain relevance (rejects non-mobility prompts with HTTP `400`).
- Rate-limited per hashed client IP (`5` / 2 min burst, `25` / day per IP, `120` / day global). Falls back deterministically when keys are omitted or rate limits apply.

## `POST /api/webhooks/dispatch`

Dispatches an Outbox message to an HTTPS webhook target (`RELOCPILOT_OUTBOX_WEBHOOK_URL` or validated user-provided URL) after running `assertSafeOutboundUrl` anti-SSRF checks (blocking localhost, private IPv4/IPv6 ranges, link-local, metadata endpoints, and non-HTTPS schemes).
