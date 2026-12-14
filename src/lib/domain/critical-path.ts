import { RelocationCase, VisaCorridor } from "../storage/types";

export interface ScheduledMilestone {
  stepId: string;
  title: string;
  owner: "Candidate" | "Employer" | "Embassy" | "Authority";
  category: "document" | "clearance" | "embassy" | "permit" | "onboarding";
  effectiveLeadBusinessDays: number;
  dependsOn: string[];
  latestStartDate: string;
  latestFinishDate: string;
  earliestStartDate: string;
  earliestFinishDate: string;
  isBottleneck: boolean;
  validForDays: number | null;
  expiresOnDate: string | null;
  daysUntilLatestStart: number;
}

export type ExpiryAlertCode =
  | "PASSPORT_EXPIRED"
  | "PASSPORT_EXPIRING_90D"
  | "PASSPORT_BELOW_180D_BUFFER"
  | "CRIMINAL_CLEARANCE_EXPIRED_BEFORE_EMBASSY";

export interface DocumentExpiryAlert {
  code: ExpiryAlertCode;
  severity: "critical" | "warning";
  title: string;
  detail: string;
  dueDate: string;
}

export type ScheduleVerdict = "FEASIBLE" | "TIMELINE_INFEASIBLE" | "DOCUMENT_EXPIRY_RISK";

export interface CriticalPathEvaluation {
  caseId: string;
  corridorId: string;
  corridorName: string;
  referenceDate: string;
  targetStartDate: string;
  requiredKickoffDate: string;
  earliestCompliantStartDate: string;
  totalCriticalBusinessDays: number;
  shortfallBusinessDays: number;
  bufferBusinessDays: number;
  calendarDaysUntilKickoff: number;
  criminalCheckIsEstimated: boolean;
  verdict: ScheduleVerdict;
  isTimelineFeasible: boolean;
  hasDocumentRisk: boolean;
  estimatedPermitEndDate: string;
  milestones: ScheduledMilestone[];
  expiryAlerts: DocumentExpiryAlert[];
  signedMilestonesCount: number;
  totalMilestonesCount: number;
  readyForCompliancePack: boolean;
}

const MS_PER_DAY = 86_400_000;

export function parseIsoUtc(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: ${iso}`);
  }
  return date;
}

export function formatIsoUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(iso: string, days: number): string {
  const d = parseIsoUtc(iso);
  return formatIsoUtc(new Date(d.getTime() + days * MS_PER_DAY));
}

export function addMonthsIso(iso: string, months: number): string {
  const d = parseIsoUtc(iso);
  const targetMonth = d.getUTCMonth() + months;
  const target = new Date(Date.UTC(d.getUTCFullYear(), targetMonth, d.getUTCDate()));
  if (target.getUTCDate() !== d.getUTCDate()) {
    // Clamp to end of month for day-31 edge cases
    return formatIsoUtc(new Date(Date.UTC(d.getUTCFullYear(), targetMonth + 1, 0)));
  }
  return formatIsoUtc(target);
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const fromMs = parseIsoUtc(fromIso).getTime();
  const toMs = parseIsoUtc(toIso).getTime();
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

export function isWeekendUtc(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export function normalizeToPreviousBusinessDay(iso: string): string {
  let d = parseIsoUtc(iso);
  while (isWeekendUtc(d)) {
    d = new Date(d.getTime() - MS_PER_DAY);
  }
  return formatIsoUtc(d);
}

export function normalizeToNextBusinessDay(iso: string): string {
  let d = parseIsoUtc(iso);
  while (isWeekendUtc(d)) {
    d = new Date(d.getTime() + MS_PER_DAY);
  }
  return formatIsoUtc(d);
}

export function addBusinessDays(iso: string, businessDays: number): string {
  let d = parseIsoUtc(iso);
  if (businessDays === 0) {
    return formatIsoUtc(d);
  }
  const step = businessDays > 0 ? 1 : -1;
  let remaining = Math.abs(businessDays);
  while (remaining > 0) {
    d = new Date(d.getTime() + step * MS_PER_DAY);
    if (!isWeekendUtc(d)) {
      remaining -= 1;
    }
  }
  return formatIsoUtc(d);
}

export function subtractBusinessDays(iso: string, businessDays: number): string {
  return addBusinessDays(iso, -Math.abs(businessDays));
}

export function countBusinessDaysBetween(startIso: string, endIso: string): number {
  const startMs = parseIsoUtc(startIso).getTime();
  const endMs = parseIsoUtc(endIso).getTime();
  if (endMs <= startMs) return 0;
  let count = 0;
  for (let ms = startMs + MS_PER_DAY; ms <= endMs; ms += MS_PER_DAY) {
    if (!isWeekendUtc(new Date(ms))) {
      count += 1;
    }
  }
  return count;
}

function topologicalOrder(corridor: VisaCorridor): string[] {
  const stepMap = new Map(corridor.steps.map((s) => [s.stepId, s]));
  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();

  for (const step of corridor.steps) {
    inDegree.set(step.stepId, step.dependsOn.length);
    children.set(step.stepId, []);
  }
  for (const step of corridor.steps) {
    for (const dep of step.dependsOn) {
      if (!stepMap.has(dep)) {
        throw new Error(`Corridor ${corridor.id} references unknown dependency '${dep}'`);
      }
      children.get(dep)!.push(step.stepId);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    for (const next of children.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (order.length !== corridor.steps.length) {
    throw new Error(`Corridor ${corridor.id} contains a cyclic dependency graph.`);
  }
  return order;
}

export function evaluateRelocationCase(
  relocCase: RelocationCase,
  corridor: VisaCorridor,
  options?: { referenceDate?: string; passportBufferDays?: number }
): CriticalPathEvaluation {
  const referenceDate = options?.referenceDate ?? formatIsoUtc(new Date());
  const passportBufferDays = options?.passportBufferDays ?? 180;
  const order = topologicalOrder(corridor);
  const stepMap = new Map(corridor.steps.map((s) => [s.stepId, s]));

  const effectiveLead = new Map<string, number>();
  for (const step of corridor.steps) {
    const scaled =
      relocCase.hasDependents && step.requiresDependentMultiplier
        ? Math.ceil(step.leadBusinessDays * corridor.dependentMultiplier)
        : step.leadBusinessDays;
    effectiveLead.set(step.stepId, scaled);
  }

  // Forward pass from referenceDate (normalized to business day)
  const forwardStartBase = normalizeToNextBusinessDay(referenceDate);
  const earliestStartMap = new Map<string, string>();
  const earliestFinishMap = new Map<string, string>();

  for (const id of order) {
    const step = stepMap.get(id)!;
    let es = forwardStartBase;
    for (const depId of step.dependsOn) {
      const depEf = earliestFinishMap.get(depId)!;
      if (depEf > es) es = depEf;
    }
    const ef = addBusinessDays(es, effectiveLead.get(id)!);
    earliestStartMap.set(id, es);
    earliestFinishMap.set(id, ef);
  }

  let earliestCompliantStartDate = forwardStartBase;
  for (const ef of earliestFinishMap.values()) {
    if (ef > earliestCompliantStartDate) {
      earliestCompliantStartDate = ef;
    }
  }

  // Backward pass from targetStartDate (normalized to business day)
  const targetFinishBase = normalizeToPreviousBusinessDay(relocCase.targetStartDate);
  const successors = new Map<string, string[]>();
  for (const id of order) successors.set(id, []);
  for (const step of corridor.steps) {
    for (const depId of step.dependsOn) {
      successors.get(depId)!.push(step.stepId);
    }
  }

  const latestStartMap = new Map<string, string>();
  const latestFinishMap = new Map<string, string>();

  for (let i = order.length - 1; i >= 0; i -= 1) {
    const id = order[i];
    const succIds = successors.get(id) ?? [];
    let lf = targetFinishBase;
    if (succIds.length > 0) {
      lf = latestStartMap.get(succIds[0])!;
      for (const sId of succIds.slice(1)) {
        const candidate = latestStartMap.get(sId)!;
        if (candidate < lf) lf = candidate;
      }
    }
    const ls = subtractBusinessDays(lf, effectiveLead.get(id)!);
    latestFinishMap.set(id, lf);
    latestStartMap.set(id, ls);
  }

  let requiredKickoffDate = targetFinishBase;
  for (const ls of latestStartMap.values()) {
    if (ls < requiredKickoffDate) {
      requiredKickoffDate = ls;
    }
  }

  // Compute slack in business days to highlight bottleneck chain
  const totalCriticalBusinessDays = countBusinessDaysBetween(
    forwardStartBase,
    earliestCompliantStartDate
  );

  // Use numeric business-day offsets from forwardStartBase for exact critical-path slack
  const forwardOffset = new Map<string, number>();
  for (const id of order) {
    const step = stepMap.get(id)!;
    let startOffset = 0;
    for (const depId of step.dependsOn) {
      const depFinish = (forwardOffset.get(depId) ?? 0) + (effectiveLead.get(depId) ?? 0);
      if (depFinish > startOffset) startOffset = depFinish;
    }
    forwardOffset.set(id, startOffset);
  }

  let maxEndOffset = 0;
  for (const id of order) {
    const endOffset = (forwardOffset.get(id) ?? 0) + (effectiveLead.get(id) ?? 0);
    if (endOffset > maxEndOffset) maxEndOffset = endOffset;
  }

  const backwardEndOffset = new Map<string, number>();
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const id = order[i];
    const succIds = successors.get(id) ?? [];
    let lfOffset = maxEndOffset;
    if (succIds.length > 0) {
      lfOffset = Math.min(
        ...succIds.map((sId) => (backwardEndOffset.get(sId) ?? maxEndOffset) - (effectiveLead.get(sId) ?? 0))
      );
    }
    backwardEndOffset.set(id, lfOffset);
  }

  const milestones: ScheduledMilestone[] = order.map((id) => {
    const step = stepMap.get(id)!;
    const lead = effectiveLead.get(id)!;
    const ls = latestStartMap.get(id)!;
    const lf = latestFinishMap.get(id)!;
    const es = earliestStartMap.get(id)!;
    const ef = earliestFinishMap.get(id)!;
    const totalSlack = (backwardEndOffset.get(id) ?? 0) - ((forwardOffset.get(id) ?? 0) + lead);
    const expiresOnDate = step.validForDays ? addCalendarDays(lf, step.validForDays) : null;

    return {
      stepId: step.stepId,
      title: step.title,
      owner: step.owner,
      category: step.category,
      effectiveLeadBusinessDays: lead,
      dependsOn: step.dependsOn,
      latestStartDate: ls,
      latestFinishDate: lf,
      earliestStartDate: es,
      earliestFinishDate: ef,
      isBottleneck: totalSlack === 0,
      validForDays: step.validForDays,
      expiresOnDate,
      daysUntilLatestStart: diffCalendarDays(referenceDate, ls),
    };
  });

  const isTimelineFeasible =
    requiredKickoffDate >= referenceDate && relocCase.targetStartDate > referenceDate;
  const shortfallBusinessDays = isTimelineFeasible
    ? 0
    : countBusinessDaysBetween(requiredKickoffDate, forwardStartBase);
  const bufferBusinessDays = isTimelineFeasible
    ? countBusinessDaysBetween(forwardStartBase, requiredKickoffDate)
    : 0;

  const estimatedPermitEndDate = addMonthsIso(
    relocCase.targetStartDate,
    corridor.permitDurationMonths
  );
  const minPassportRequiredDate = addCalendarDays(estimatedPermitEndDate, passportBufferDays);

  const expiryAlerts: DocumentExpiryAlert[] = [];
  const daysToPassportExpiry = diffCalendarDays(referenceDate, relocCase.passportExpiryDate);

  if (relocCase.passportExpiryDate < referenceDate) {
    expiryAlerts.push({
      code: "PASSPORT_EXPIRED",
      severity: "critical",
      title: "Passport expired",
      detail: `Passport expired on ${relocCase.passportExpiryDate}. Renewal is required before permit filing.`,
      dueDate: relocCase.passportExpiryDate,
    });
  } else {
    if (daysToPassportExpiry <= 90) {
      expiryAlerts.push({
        code: "PASSPORT_EXPIRING_90D",
        severity: "warning",
        title: "Passport expires within 90 days",
        detail: `Passport expires in ${daysToPassportExpiry} days (${relocCase.passportExpiryDate}).`,
        dueDate: relocCase.passportExpiryDate,
      });
    }
    if (relocCase.passportExpiryDate < minPassportRequiredDate) {
      expiryAlerts.push({
        code: "PASSPORT_BELOW_180D_BUFFER",
        severity: "critical",
        title: "Passport below 180-day permit buffer",
        detail: `Passport expires ${relocCase.passportExpiryDate}, before the required ${minPassportRequiredDate} (${passportBufferDays} days past permit end ${estimatedPermitEndDate}).`,
        dueDate: relocCase.passportExpiryDate,
      });
    }
  }

  // Criminal record 90-day validity guard against embassy submission milestone
  const clearanceMilestone = milestones.find((m) => m.category === "clearance");
  const embassyMilestone = milestones.find((m) => m.category === "embassy");
  const criminalCheckIsEstimated = Boolean(clearanceMilestone && !relocCase.criminalCheckIssuedDate);
  if (clearanceMilestone && embassyMilestone) {
    const clearanceDate = relocCase.criminalCheckIssuedDate ?? clearanceMilestone.latestFinishDate;
    const validDays = clearanceMilestone.validForDays ?? 90;
    const clearanceExpiry = addCalendarDays(clearanceDate, validDays);
    const targetEmbassyDate = isTimelineFeasible
      ? embassyMilestone.latestStartDate
      : embassyMilestone.earliestStartDate;

    if (clearanceExpiry < targetEmbassyDate) {
      expiryAlerts.push({
        code: "CRIMINAL_CLEARANCE_EXPIRED_BEFORE_EMBASSY",
        severity: "critical",
        title: "Criminal clearance expires before embassy submission",
        detail: `Clearance issued ${clearanceDate} expires on ${clearanceExpiry} (${validDays}d validity), prior to embassy step on ${targetEmbassyDate}.`,
        dueDate: clearanceExpiry,
      });
    }
  }

  const hasDocumentRisk = expiryAlerts.some((a) => a.severity === "critical");
  const verdict: ScheduleVerdict = !isTimelineFeasible
    ? "TIMELINE_INFEASIBLE"
    : hasDocumentRisk
      ? "DOCUMENT_EXPIRY_RISK"
      : "FEASIBLE";

  const signedMilestonesCount = milestones.filter((m) => Boolean(relocCase.milestoneSignoffs[m.stepId])).length;
  const readyForCompliancePack =
    isTimelineFeasible &&
    !hasDocumentRisk &&
    Boolean(relocCase.hrSignoff) &&
    Boolean(relocCase.legalSignoff);

  return {
    caseId: relocCase.id,
    corridorId: corridor.id,
    corridorName: corridor.name,
    referenceDate,
    targetStartDate: relocCase.targetStartDate,
    requiredKickoffDate,
    earliestCompliantStartDate,
    totalCriticalBusinessDays,
    shortfallBusinessDays,
    bufferBusinessDays,
    calendarDaysUntilKickoff: diffCalendarDays(referenceDate, requiredKickoffDate),
    criminalCheckIsEstimated,
    verdict,
    isTimelineFeasible,
    hasDocumentRisk,
    estimatedPermitEndDate,
    milestones,
    expiryAlerts,
    signedMilestonesCount,
    totalMilestonesCount: milestones.length,
    readyForCompliancePack,
  };
}
