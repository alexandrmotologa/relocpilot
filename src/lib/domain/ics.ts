import { CriticalPathEvaluation, addCalendarDays } from "./critical-path";
import { TaxResidencyEvaluation } from "./tax-residency";

export interface IcsEventInput {
  uid: string;
  date: string;
  summary: string;
  description: string;
  status?: "TENTATIVE" | "CONFIRMED";
  categories?: string[];
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? 75 : 74;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join("\r\n ");
}

function formatUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function toCompactDate(iso: string): string {
  return iso.replace(/-/g, "");
}

export function buildIcsCalendar(events: IcsEventInput[], generatedAt?: Date): string {
  const stamp = formatUtcTimestamp(generatedAt ?? new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RelocPilot//Global Mobility Compliance//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const ev of events) {
    const dtStart = toCompactDate(ev.date);
    const dtEnd = toCompactDate(addCalendarDays(ev.date, 1));
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.status) {
      lines.push(`STATUS:${ev.status}`);
    }
    if (ev.categories && ev.categories.length > 0) {
      lines.push(`CATEGORIES:${ev.categories.map(escapeIcsText).join(",")}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function buildCaseDeadlineIcs(
  employeeName: string,
  evaluation: CriticalPathEvaluation,
  generatedAt?: Date,
  options?: { isConfirmed?: boolean }
): string {
  const icsStatus =
    (options?.isConfirmed ?? evaluation.readyForCompliancePack) ? "CONFIRMED" : "TENTATIVE";
  const events: IcsEventInput[] = evaluation.milestones.map((m) => ({
    uid: `relocpilot-${evaluation.caseId}-${m.stepId}@relocpilot.app`,
    date: evaluation.isTimelineFeasible ? m.latestStartDate : m.earliestStartDate,
    summary: `[RelocPilot${icsStatus === "TENTATIVE" ? " Draft" : ""}] ${employeeName}: ${m.title} Cutoff`,
    description: `Corridor: ${evaluation.corridorName}. Owner: ${m.owner}. Lead: ${m.effectiveLeadBusinessDays} business days. Finish by: ${evaluation.isTimelineFeasible ? m.latestFinishDate : m.earliestFinishDate}. Status: ${icsStatus}.`,
    status: icsStatus,
    categories: ["GLOBAL_MOBILITY", m.category.toUpperCase()],
  }));

  for (const alert of evaluation.expiryAlerts) {
    events.push({
      uid: `relocpilot-${evaluation.caseId}-${alert.code.toLowerCase()}@relocpilot.app`,
      date: alert.dueDate,
      summary: `[RelocPilot Alert] ${employeeName}: ${alert.title}`,
      description: alert.detail,
      status: icsStatus,
      categories: ["DOCUMENT_EXPIRY"],
    });
  }

  events.push({
    uid: `relocpilot-${evaluation.caseId}-target-start@relocpilot.app`,
    date: evaluation.isTimelineFeasible
      ? evaluation.targetStartDate
      : evaluation.earliestCompliantStartDate,
    summary: `[RelocPilot] ${employeeName}: Compliant Onboarding Target`,
    description: `Corridor ${evaluation.corridorName}. Requested target: ${evaluation.targetStartDate}. Earliest compliant start: ${evaluation.earliestCompliantStartDate}. Status: ${icsStatus}.`,
    status: icsStatus,
    categories: ["ONBOARDING"],
  });

  return buildIcsCalendar(events, generatedAt);
}

export function buildWfaCheckoutIcs(
  evaluation: TaxResidencyEvaluation,
  generatedAt?: Date,
  options?: { isConfirmed?: boolean }
): string {
  const checkoutDate = evaluation.maxSafeReturnDate ?? evaluation.proposedEndDate;
  const icsStatus = options?.isConfirmed ? "CONFIRMED" : "TENTATIVE";
  const events: IcsEventInput[] = [
    {
      uid: `relocpilot-wfa-${evaluation.requestId}-start@relocpilot.app`,
      date: evaluation.proposedStartDate,
      summary: `[RelocPilot WFA] ${evaluation.employeeName} arrives in ${evaluation.jurisdictionName}`,
      description: `Prior 365d presence: ${evaluation.priorDaysInCurrent365} days. Peak rolling forecast: ${evaluation.peakRollingDays}/${evaluation.thresholdBlockDays} days.`,
      status: icsStatus,
      categories: ["TAX_RESIDENCY"],
    },
    {
      uid: `relocpilot-wfa-${evaluation.requestId}-cutoff@relocpilot.app`,
      date: checkoutDate,
      summary: `[RelocPilot Cutoff] ${evaluation.employeeName} exit ${evaluation.jurisdictionCode} (${evaluation.peakRollingDays}/${evaluation.thresholdBlockDays}d)`,
      description: evaluation.maxSafeReturnDate
        ? `Mandatory safe return cutoff on ${evaluation.maxSafeReturnDate} before hitting day ${evaluation.thresholdBlockDays}.`
        : `Scheduled end of WFA stay in ${evaluation.jurisdictionName}.`,
      status: icsStatus,
      categories: ["TAX_RESIDENCY", "COMPLIANCE_CUTOFF"],
    },
  ];
  return buildIcsCalendar(events, generatedAt);
}
