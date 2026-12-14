import { HistoricalStay, WfaRequest, formatJurisdictionName } from "../storage/types";
import { parseIsoUtc } from "./critical-path";

export type TaxVerdict =
  | "COMPLIANT"
  | "APPROACHING_THRESHOLD"
  | "BLOCKED_TAX_RESIDENCY"
  | "PE_AUTHORITY_REVIEW";

export interface DailyRollingPoint {
  date: string;
  rolling365Days: number;
}

export interface TaxResidencyEvaluation {
  requestId: string;
  employeeId: string;
  employeeName: string;
  jurisdictionCode: string;
  jurisdictionName: string;
  proposedStartDate: string;
  proposedEndDate: string;
  proposedCalendarDays: number;
  priorDaysInCurrent365: number;
  peakRollingDays: number;
  peakDate: string;
  thresholdBlockDays: number;
  thresholdWarnDays: number;
  remainingSafeHarborDays: number;
  maxSafeReturnDate: string | null;
  peRiskFlag: boolean;
  peReason: string | null;
  verdict: TaxVerdict;
  dailySeries: DailyRollingPoint[];
}

export interface JurisdictionExposureSummary {
  jurisdictionCode: string;
  jurisdictionName: string;
  peakEmployeeName: string;
  peakRollingDays: number;
  thresholdBlockDays: number;
  thresholdWarnDays: number;
  activeRequestsCount: number;
  hasPeRisk: boolean;
  verdict: TaxVerdict;
}

const MS_PER_DAY = 86_400_000;

function toEpochDay(iso: string): number {
  return Math.floor(parseIsoUtc(iso).getTime() / MS_PER_DAY);
}

function fromEpochDay(epochDay: number): string {
  const date = new Date(epochDay * MS_PER_DAY);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addIntervalToSet(set: Set<number>, startIso: string, endIso: string): void {
  const startDay = toEpochDay(startIso);
  const endDay = toEpochDay(endIso);
  if (endDay < startDay) return;
  for (let day = startDay; day <= endDay; day += 1) {
    set.add(day);
  }
}

function countWindowDays(daySet: Set<number>, targetDay: number): number {
  const windowStart = targetDay - 364;
  let count = 0;
  for (const day of daySet) {
    if (day >= windowStart && day <= targetDay) {
      count += 1;
    }
  }
  return count;
}

export function evaluateWfaTaxResidency(
  request: WfaRequest,
  allHistoricalStays: HistoricalStay[],
  options?: {
    warningDays?: number;
    blockDays?: number;
    peAuthorityDaysCap?: number;
  }
): TaxResidencyEvaluation {
  const thresholdWarnDays = options?.warningDays ?? 150;
  const thresholdBlockDays = options?.blockDays ?? 183;
  const peAuthorityDaysCap = options?.peAuthorityDaysCap ?? 30;

  const targetCode = request.jurisdictionCode.toUpperCase();
  const proposedStartDay = toEpochDay(request.startDate);
  const proposedEndDay = toEpochDay(request.endDate);

  if (proposedEndDay < proposedStartDay) {
    throw new Error("Proposed end date cannot precede start date.");
  }

  const proposedCalendarDays = proposedEndDay - proposedStartDay + 1;

  // Partition historical stays strictly by employee AND jurisdiction
  const historicalDaySet = new Set<number>();
  for (const stay of allHistoricalStays) {
    if (
      stay.employeeId === request.employeeId &&
      stay.jurisdictionCode.toUpperCase() === targetCode
    ) {
      addIntervalToSet(historicalDaySet, stay.startDate, stay.endDate);
    }
  }

  const priorDaysInCurrent365 = countWindowDays(historicalDaySet, proposedStartDay - 1);

  const combinedDaySet = new Set<number>(historicalDaySet);
  addIntervalToSet(combinedDaySet, request.startDate, request.endDate);

  let peakRollingDays = 0;
  let peakDate = request.startDate;
  const dailySeries: DailyRollingPoint[] = [];

  for (let day = proposedStartDay; day <= proposedEndDay; day += 1) {
    const rolling = countWindowDays(combinedDaySet, day);
    const iso = fromEpochDay(day);
    dailySeries.push({ date: iso, rolling365Days: rolling });
    if (rolling >= peakRollingDays) {
      peakRollingDays = rolling;
      peakDate = iso;
    }
  }

  // Compute maximum safe checkout date if blocked (>= thresholdBlockDays)
  let maxSafeReturnDate: string | null = null;
  if (peakRollingDays >= thresholdBlockDays) {
    let lastSafeDay: number | null = null;
    for (let day = proposedStartDay; day <= proposedEndDay; day += 1) {
      const rolling = countWindowDays(combinedDaySet, day);
      if (rolling < thresholdBlockDays) {
        lastSafeDay = day;
      } else {
        break;
      }
    }
    maxSafeReturnDate = lastSafeDay !== null ? fromEpochDay(lastSafeDay) : null;
  }

  const peRiskFlag =
    request.hasContractSigningAuthority &&
    !request.companyHasLocalEntity &&
    proposedCalendarDays > peAuthorityDaysCap;

  const peReason = peRiskFlag
    ? `Contract-signing authority active for ${proposedCalendarDays} days (cap ${peAuthorityDaysCap}d) in non-entity jurisdiction ${targetCode}.`
    : null;

  let verdict: TaxVerdict = "COMPLIANT";
  if (peakRollingDays >= thresholdBlockDays) {
    verdict = "BLOCKED_TAX_RESIDENCY";
  } else if (peRiskFlag) {
    verdict = "PE_AUTHORITY_REVIEW";
  } else if (peakRollingDays >= thresholdWarnDays) {
    verdict = "APPROACHING_THRESHOLD";
  }

  const remainingSafeHarborDays = Math.max(0, thresholdBlockDays - 1 - peakRollingDays);

  return {
    requestId: request.id,
    employeeId: request.employeeId,
    employeeName: request.employeeName,
    jurisdictionCode: targetCode,
    jurisdictionName: formatJurisdictionName(targetCode),
    proposedStartDate: request.startDate,
    proposedEndDate: request.endDate,
    proposedCalendarDays,
    priorDaysInCurrent365,
    peakRollingDays,
    peakDate,
    thresholdBlockDays,
    thresholdWarnDays,
    remainingSafeHarborDays,
    maxSafeReturnDate,
    peRiskFlag,
    peReason,
    verdict,
    dailySeries,
  };
}

export function summarizeJurisdictionExposure(
  requests: WfaRequest[],
  stays: HistoricalStay[],
  options?: { warningDays?: number; blockDays?: number; peAuthorityDaysCap?: number }
): JurisdictionExposureSummary[] {
  const byJurisdiction = new Map<string, TaxResidencyEvaluation[]>();
  for (const req of requests) {
    if (req.decision?.status === "rejected") continue;
    const evalRes = evaluateWfaTaxResidency(req, stays, options);
    const list = byJurisdiction.get(evalRes.jurisdictionCode) ?? [];
    list.push(evalRes);
    byJurisdiction.set(evalRes.jurisdictionCode, list);
  }

  const summaries: JurisdictionExposureSummary[] = [];
  for (const [code, evals] of byJurisdiction.entries()) {
    const sorted = [...evals].sort((a, b) => b.peakRollingDays - a.peakRollingDays);
    const top = sorted[0];
    const hasPeRisk = evals.some((e) => e.peRiskFlag);
    const anyBlocked = evals.some((e) => e.verdict === "BLOCKED_TAX_RESIDENCY");
    const anyApproaching = evals.some((e) => e.verdict === "APPROACHING_THRESHOLD");

    let verdict: TaxVerdict = "COMPLIANT";
    if (anyBlocked) verdict = "BLOCKED_TAX_RESIDENCY";
    else if (hasPeRisk) verdict = "PE_AUTHORITY_REVIEW";
    else if (anyApproaching) verdict = "APPROACHING_THRESHOLD";

    summaries.push({
      jurisdictionCode: code,
      jurisdictionName: top.jurisdictionName,
      peakEmployeeName: top.employeeName,
      peakRollingDays: top.peakRollingDays,
      thresholdBlockDays: top.thresholdBlockDays,
      thresholdWarnDays: top.thresholdWarnDays,
      activeRequestsCount: evals.length,
      hasPeRisk,
      verdict,
    });
  }

  return summaries.sort((a, b) => b.peakRollingDays - a.peakRollingDays);
}
