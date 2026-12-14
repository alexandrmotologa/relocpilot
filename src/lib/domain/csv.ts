import { CriticalPathEvaluation } from "./critical-path";
import { TaxResidencyEvaluation } from "./tax-residency";
import { RelocationCase, WfaRequest } from "../storage/types";

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportComplianceCsv(
  cases: Array<{ item: RelocationCase; evaluation: CriticalPathEvaluation }>,
  wfaRequests: Array<{ item: WfaRequest; evaluation: TaxResidencyEvaluation }>
): string {
  const headers = [
    "RecordType",
    "RecordId",
    "EmployeeName",
    "RoleTitle",
    "JurisdictionOrCorridor",
    "StartDate",
    "EndOrTargetDate",
    "KeyMetric",
    "Verdict",
    "HumanSignoffStatus",
    "Notes",
  ];

  const rows: string[][] = [headers];

  for (const { item, evaluation } of cases) {
    const signoff =
      item.hrSignoff && item.legalSignoff
        ? `Signed (${item.hrSignoff.signedBy} + ${item.legalSignoff.signedBy})`
        : item.hrSignoff
          ? `HR Signed (${item.hrSignoff.signedBy})`
          : "Pending HR & Legal";

    rows.push([
      "RELOCATION_CASE",
      item.id,
      item.employeeName,
      item.roleTitle,
      evaluation.corridorName,
      evaluation.requiredKickoffDate,
      item.targetStartDate,
      evaluation.isTimelineFeasible
        ? `${evaluation.totalCriticalBusinessDays} business days`
        : `-${evaluation.shortfallBusinessDays} business days shortfall`,
      evaluation.verdict,
      signoff,
      item.notes,
    ]);
  }

  for (const { item, evaluation } of wfaRequests) {
    const signoff = item.decision
      ? `${item.decision.status} (${item.decision.reviewer})`
      : "Pending Tax/Legal";

    rows.push([
      "WFA_TAX_CHECK",
      item.id,
      item.employeeName,
      item.roleTitle,
      `${evaluation.jurisdictionName} (${evaluation.jurisdictionCode})`,
      item.startDate,
      item.endDate,
      `${evaluation.peakRollingDays}/${evaluation.thresholdBlockDays} rolling days`,
      evaluation.verdict,
      signoff,
      evaluation.peReason ?? item.decision?.note ?? "",
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n") + "\r\n";
}
