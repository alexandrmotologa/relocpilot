import { z } from "zod";

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected ISO date YYYY-MM-DD");

export const CorridorStepCategorySchema = z.enum([
  "document",
  "clearance",
  "embassy",
  "permit",
  "onboarding",
]);

export const CorridorStepOwnerSchema = z.enum([
  "Candidate",
  "Employer",
  "Embassy",
  "Authority",
]);

export const CorridorStepSchema = z.object({
  stepId: z.string().min(1).max(64),
  title: z.string().min(2).max(120),
  owner: CorridorStepOwnerSchema,
  leadBusinessDays: z.number().int().min(0).max(260),
  dependsOn: z.array(z.string().min(1).max(64)).max(10),
  validForDays: z.number().int().min(1).max(3650).nullable(),
  requiresDependentMultiplier: z.boolean(),
  category: CorridorStepCategorySchema,
});

export const VisaCorridorSchema = z.object({
  id: z.string().min(2).max(64),
  name: z.string().min(2).max(120),
  originLabel: z.string().min(2).max(80),
  destinationCode: z.string().min(2).max(8),
  destinationName: z.string().min(2).max(80),
  permitDurationMonths: z.number().int().min(1).max(60),
  dependentMultiplier: z.number().min(1).max(3),
  notes: z.string().max(500),
  steps: z.array(CorridorStepSchema).min(1).max(20),
});

export const HumanSignoffSchema = z.object({
  signedBy: z.string().min(2).max(120),
  signedAt: z.string().min(4).max(64),
  note: z.string().max(400).optional(),
});

export const RelocationCaseSchema = z.object({
  id: z.string().min(1).max(64),
  employeeName: z.string().min(2).max(120),
  roleTitle: z.string().min(2).max(120),
  corridorId: z.string().min(2).max(64),
  originCountry: z.string().min(2).max(80),
  destinationCountry: z.string().min(2).max(80),
  nationality: z.string().min(2).max(80),
  hasDependents: z.boolean(),
  passportExpiryDate: IsoDateSchema,
  targetStartDate: IsoDateSchema,
  criminalCheckIssuedDate: IsoDateSchema.nullable(),
  milestoneSignoffs: z.record(z.string(), HumanSignoffSchema),
  hrSignoff: HumanSignoffSchema.nullable(),
  legalSignoff: HumanSignoffSchema.nullable(),
  notes: z.string().max(1000),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const HistoricalStaySchema = z.object({
  id: z.string().min(1).max(64),
  employeeId: z.string().min(1).max(64),
  employeeName: z.string().min(2).max(120),
  jurisdictionCode: z.string().min(2).max(8),
  jurisdictionName: z.string().min(2).max(80),
  city: z.string().min(1).max(80),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  kind: z.enum(["prior_business", "vacation_extension", "remote_wfa"]),
});

export const WfaDecisionSchema = z.object({
  status: z.enum(["pending", "approved_conditions", "rejected"]),
  reviewer: z.string().min(2).max(120),
  decidedAt: z.string(),
  note: z.string().max(600),
});

export const WfaRequestSchema = z.object({
  id: z.string().min(1).max(64),
  employeeId: z.string().min(1).max(64),
  employeeName: z.string().min(2).max(120),
  roleTitle: z.string().min(2).max(120),
  jurisdictionCode: z.string().min(2).max(8),
  city: z.string().min(1).max(80),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  hasContractSigningAuthority: z.boolean(),
  companyHasLocalEntity: z.boolean(),
  rawPrompt: z.string().max(1000),
  parserSource: z.enum(["manual", "gemini", "openai", "anthropic", "deterministic"]),
  decision: WfaDecisionSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AuditEventSchema = z.object({
  id: z.string().min(1).max(64),
  timestamp: z.string(),
  actor: z.string().min(1).max(120),
  action: z.string().min(1).max(120),
  targetId: z.string().nullable(),
  detail: z.string().max(600),
});

export const OutboxMessageSchema = z.object({
  id: z.string().min(1).max(64),
  channel: z.enum(["slack", "email", "webhook"]),
  recipient: z.string().min(1).max(160),
  subject: z.string().min(1).max(200),
  body: z.string().max(4000),
  status: z.enum(["queued", "dispatched", "failed"]),
  createdAt: z.string(),
  dispatchedAt: z.string().nullable(),
});

export const WorkspaceSettingsSchema = z.object({
  referenceDateMode: z.enum(["demo_snapshot", "live_today"]).default("demo_snapshot"),
  residencyWarningDays: z.number().int().min(90).max(180),
  residencyBlockDays: z.number().int().min(120).max(365),
  peAuthorityDaysCap: z.number().int().min(7).max(90),
  passportBufferDays: z.number().int().min(90).max(365),
  aiProvider: z.enum(["auto", "gemini", "openai", "anthropic", "deterministic"]),
  webhookUrl: z.string().max(300),
});

export const RelocPilotWorkspaceSchema = z.object({
  version: z.number().int().min(1),
  activeCaseId: z.string().min(1).max(64),
  activeWfaId: z.string().min(1).max(64),
  settings: WorkspaceSettingsSchema,
  corridors: z.array(VisaCorridorSchema).min(1).max(30),
  cases: z.array(RelocationCaseSchema).max(100),
  stays: z.array(HistoricalStaySchema).max(400),
  wfaRequests: z.array(WfaRequestSchema).max(200),
  auditLog: z.array(AuditEventSchema).max(500),
  outbox: z.array(OutboxMessageSchema).max(200),
});

export type CorridorStep = z.infer<typeof CorridorStepSchema>;
export type VisaCorridor = z.infer<typeof VisaCorridorSchema>;
export type HumanSignoff = z.infer<typeof HumanSignoffSchema>;
export type RelocationCase = z.infer<typeof RelocationCaseSchema>;
export type HistoricalStay = z.infer<typeof HistoricalStaySchema>;
export type WfaDecision = z.infer<typeof WfaDecisionSchema>;
export type WfaRequest = z.infer<typeof WfaRequestSchema>;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;
export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>;
export type RelocPilotWorkspace = z.infer<typeof RelocPilotWorkspaceSchema>;

export const JURISDICTION_LABELS: Record<string, string> = {
  DE: "Germany",
  PT: "Portugal",
  RO: "Romania",
  MD: "Moldova",
  NL: "Netherlands",
  UK: "United Kingdom",
  ES: "Spain",
  FR: "France",
  EE: "Estonia",
  PL: "Poland",
  IE: "Ireland",
  IT: "Italy",
};

export function formatJurisdictionName(code: string): string {
  return JURISDICTION_LABELS[code.toUpperCase()] ?? code.toUpperCase();
}
