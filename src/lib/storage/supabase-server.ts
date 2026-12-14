import { createSeedWorkspace } from "../data/seed";
import {
  AuditEvent,
  HistoricalStay,
  OutboxMessage,
  RelocPilotWorkspace,
  RelocPilotWorkspaceSchema,
  RelocationCase,
  VisaCorridor,
  WfaRequest,
  WorkspaceSettings,
} from "./types";

export interface SupabaseServerConfig {
  url: string;
  apiKey: string;
  serverSecret: string;
}

export function getSupabaseConfig(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.RELOCPILOT_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw ?? "default").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return clean || "default";
}

export async function sbFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase server configuration is not available.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.apiKey);
  headers.set("Authorization", `Bearer ${cfg.apiKey}`);
  headers.set("x-relocpilot-server-secret", cfg.serverSecret);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase REST ${res.status}: ${errText.slice(0, 200)}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

interface WorkspaceRow {
  id: string;
  version: number;
  active_case_id: string;
  active_wfa_id: string;
  settings: WorkspaceSettings;
  corridors: VisaCorridor[];
  stays: HistoricalStay[];
}

interface CaseRow {
  workspace_id: string;
  id: string;
  employee_name: string;
  role_title: string;
  corridor_id: string;
  origin_country: string;
  destination_country: string;
  nationality: string;
  has_dependents: boolean;
  passport_expiry_date: string;
  target_start_date: string;
  criminal_check_issued_date: string | null;
  milestone_signoffs: RelocationCase["milestoneSignoffs"];
  hr_signoff: RelocationCase["hrSignoff"];
  legal_signoff: RelocationCase["legalSignoff"];
  notes: string;
  created_at: string;
  updated_at: string;
}

interface WfaRow {
  workspace_id: string;
  id: string;
  employee_id: string;
  employee_name: string;
  role_title: string;
  jurisdiction_code: string;
  city: string;
  start_date: string;
  end_date: string;
  has_contract_signing_authority: boolean;
  company_has_local_entity: boolean;
  raw_prompt: string;
  parser_source: WfaRequest["parserSource"];
  decision: WfaRequest["decision"];
  created_at: string;
  updated_at: string;
}

interface AuditRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target_id: string | null;
  detail: string;
  sort_order: number;
}

interface OutboxRow {
  workspace_id: string;
  id: string;
  channel: OutboxMessage["channel"];
  recipient: string;
  subject: string;
  body: string;
  status: OutboxMessage["status"];
  created_at: string;
  dispatched_at: string | null;
}

export async function loadWorkspaceFromSupabase(
  workspaceId: string
): Promise<RelocPilotWorkspace> {
  const id = sanitizeWorkspaceId(workspaceId);
  const wsRows = await sbFetch<WorkspaceRow[]>(
    `relocpilot_workspaces?id=eq.${encodeURIComponent(id)}&select=id,version,active_case_id,active_wfa_id,settings,corridors,stays`
  );

  if (wsRows.length === 0) {
    const seed = createSeedWorkspace();
    await saveWorkspaceToSupabase(id, seed);
    return seed;
  }

  const ws = wsRows[0];
  const [caseRows, wfaRows, auditRows, outboxRows] = await Promise.all([
    sbFetch<CaseRow[]>(
      `relocpilot_cases?workspace_id=eq.${encodeURIComponent(id)}&order=created_at.asc&select=*`
    ),
    sbFetch<WfaRow[]>(
      `relocpilot_wfa_requests?workspace_id=eq.${encodeURIComponent(id)}&order=created_at.asc&select=*`
    ),
    sbFetch<AuditRow[]>(
      `relocpilot_audit_log?workspace_id=eq.${encodeURIComponent(id)}&order=sort_order.asc&select=*`
    ),
    sbFetch<OutboxRow[]>(
      `relocpilot_outbox?workspace_id=eq.${encodeURIComponent(id)}&order=created_at.desc&select=*`
    ),
  ]);

  const cases: RelocationCase[] = caseRows.map((r) => ({
    id: r.id,
    employeeName: r.employee_name,
    roleTitle: r.role_title,
    corridorId: r.corridor_id,
    originCountry: r.origin_country,
    destinationCountry: r.destination_country,
    nationality: r.nationality,
    hasDependents: r.has_dependents,
    passportExpiryDate: r.passport_expiry_date,
    targetStartDate: r.target_start_date,
    criminalCheckIssuedDate: r.criminal_check_issued_date,
    milestoneSignoffs: r.milestone_signoffs ?? {},
    hrSignoff: r.hr_signoff ?? null,
    legalSignoff: r.legal_signoff ?? null,
    notes: r.notes ?? "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const wfaRequests: WfaRequest[] = wfaRows.map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    employeeName: r.employee_name,
    roleTitle: r.role_title,
    jurisdictionCode: r.jurisdiction_code,
    city: r.city,
    startDate: r.start_date,
    endDate: r.end_date,
    hasContractSigningAuthority: r.has_contract_signing_authority,
    companyHasLocalEntity: r.company_has_local_entity,
    rawPrompt: r.raw_prompt ?? "",
    parserSource: r.parser_source ?? "manual",
    decision: r.decision ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const auditLog: AuditEvent[] = auditRows.map((r) => ({
    id: r.id,
    timestamp: r.timestamp,
    actor: r.actor,
    action: r.action,
    targetId: r.target_id,
    detail: r.detail,
  }));

  const outbox: OutboxMessage[] = outboxRows.map((r) => ({
    id: r.id,
    channel: r.channel,
    recipient: r.recipient,
    subject: r.subject,
    body: r.body,
    status: r.status,
    createdAt: r.created_at,
    dispatchedAt: r.dispatched_at,
  }));

  const fallbackSeed = createSeedWorkspace();
  const parsed = RelocPilotWorkspaceSchema.safeParse({
    version: ws.version ?? 1,
    activeCaseId: ws.active_case_id || cases[0]?.id || fallbackSeed.activeCaseId,
    activeWfaId: ws.active_wfa_id || wfaRequests[0]?.id || fallbackSeed.activeWfaId,
    settings: ws.settings ?? fallbackSeed.settings,
    corridors: ws.corridors?.length ? ws.corridors : fallbackSeed.corridors,
    cases,
    stays: ws.stays ?? fallbackSeed.stays,
    wfaRequests,
    auditLog,
    outbox,
  });

  if (!parsed.success) {
    return fallbackSeed;
  }
  return parsed.data;
}

export async function saveWorkspaceToSupabase(
  workspaceId: string,
  workspace: RelocPilotWorkspace
): Promise<void> {
  const id = sanitizeWorkspaceId(workspaceId);
  const valid = RelocPilotWorkspaceSchema.parse(workspace);

  await sbFetch("relocpilot_workspaces", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      id,
      version: valid.version,
      active_case_id: valid.activeCaseId,
      active_wfa_id: valid.activeWfaId,
      settings: valid.settings,
      corridors: valid.corridors,
      stays: valid.stays,
      updated_at: new Date().toISOString(),
    }),
  });

  // Replace child rows atomically per workspace
  await Promise.all([
    sbFetch(`relocpilot_cases?workspace_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
    sbFetch(`relocpilot_wfa_requests?workspace_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
    sbFetch(`relocpilot_audit_log?workspace_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
    sbFetch(`relocpilot_outbox?workspace_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
  ]);

  if (valid.cases.length > 0) {
    await sbFetch("relocpilot_cases", {
      method: "POST",
      body: JSON.stringify(
        valid.cases.map((c) => ({
          workspace_id: id,
          id: c.id,
          employee_name: c.employeeName,
          role_title: c.roleTitle,
          corridor_id: c.corridorId,
          origin_country: c.originCountry,
          destination_country: c.destinationCountry,
          nationality: c.nationality,
          has_dependents: c.hasDependents,
          passport_expiry_date: c.passportExpiryDate,
          target_start_date: c.targetStartDate,
          criminal_check_issued_date: c.criminalCheckIssuedDate,
          milestone_signoffs: c.milestoneSignoffs,
          hr_signoff: c.hrSignoff,
          legal_signoff: c.legalSignoff,
          notes: c.notes,
          created_at: c.createdAt,
          updated_at: c.updatedAt,
        }))
      ),
    });
  }

  if (valid.wfaRequests.length > 0) {
    await sbFetch("relocpilot_wfa_requests", {
      method: "POST",
      body: JSON.stringify(
        valid.wfaRequests.map((w) => ({
          workspace_id: id,
          id: w.id,
          employee_id: w.employeeId,
          employee_name: w.employeeName,
          role_title: w.roleTitle,
          jurisdiction_code: w.jurisdictionCode,
          city: w.city,
          start_date: w.startDate,
          end_date: w.endDate,
          has_contract_signing_authority: w.hasContractSigningAuthority,
          company_has_local_entity: w.companyHasLocalEntity,
          raw_prompt: w.rawPrompt,
          parser_source: w.parserSource,
          decision: w.decision,
          created_at: w.createdAt,
          updated_at: w.updatedAt,
        }))
      ),
    });
  }

  if (valid.auditLog.length > 0) {
    await sbFetch("relocpilot_audit_log", {
      method: "POST",
      body: JSON.stringify(
        valid.auditLog.slice(0, 100).map((a, idx) => ({
          workspace_id: id,
          id: a.id,
          timestamp: a.timestamp,
          actor: a.actor,
          action: a.action,
          target_id: a.targetId,
          detail: a.detail,
          sort_order: idx,
        }))
      ),
    });
  }

  if (valid.outbox.length > 0) {
    await sbFetch("relocpilot_outbox", {
      method: "POST",
      body: JSON.stringify(
        valid.outbox.slice(0, 100).map((o) => ({
          workspace_id: id,
          id: o.id,
          channel: o.channel,
          recipient: o.recipient,
          subject: o.subject,
          body: o.body,
          status: o.status,
          created_at: o.createdAt,
          dispatched_at: o.dispatchedAt,
        }))
      ),
    });
  }
}
