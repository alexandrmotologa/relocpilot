import { CriticalPathEvaluation } from "./critical-path";
import { RelocationCase, VisaCorridor } from "../storage/types";

export function buildComplianceBriefMarkdown(
  relocCase: RelocationCase,
  corridor: VisaCorridor,
  evaluation: CriticalPathEvaluation
): string {
  const verdictLabel =
    evaluation.verdict === "FEASIBLE"
      ? "Feasible on requested target date"
      : evaluation.verdict === "TIMELINE_INFEASIBLE"
        ? `Timeline Infeasible (-${evaluation.shortfallBusinessDays} business days shortfall)`
        : "Document Expiry Risk Detected";

  const lines: string[] = [
    `# Relocation Compliance Brief: ${relocCase.employeeName}`,
    ``,
    `- **Case ID:** ${relocCase.id}`,
    `- **Role:** ${relocCase.roleTitle}`,
    `- **Corridor:** ${corridor.name} (${relocCase.originCountry} to ${relocCase.destinationCountry})`,
    `- **Nationality:** ${relocCase.nationality}`,
    `- **Dependents Included:** ${relocCase.hasDependents ? `Yes (${corridor.dependentMultiplier}x queue multiplier)` : "No"}`,
    `- **Requested Target Start Date:** ${relocCase.targetStartDate}`,
    `- **Required Critical-Path Kickoff:** ${evaluation.requiredKickoffDate}`,
    `- **Earliest Compliant Start Date:** ${evaluation.earliestCompliantStartDate}`,
    `- **Passport Expiry Date:** ${relocCase.passportExpiryDate}`,
    `- **Estimated Permit End Date:** ${evaluation.estimatedPermitEndDate}`,
    `- **Schedule Verdict:** ${verdictLabel}`,
    ``,
    `## Milestone Critical Path (${evaluation.totalCriticalBusinessDays} business days)`,
    ``,
    `| Step | Owner | Lead Days | Planned Window | Status |`,
    `|---|---|---:|---|---|`,
  ];

  for (const m of evaluation.milestones) {
    const windowStart = evaluation.isTimelineFeasible ? m.latestStartDate : m.earliestStartDate;
    const windowEnd = evaluation.isTimelineFeasible ? m.latestFinishDate : m.earliestFinishDate;
    const signoff = relocCase.milestoneSignoffs[m.stepId];
    const status = signoff ? `Signed by ${signoff.signedBy}` : "Pending review";
    lines.push(
      `| ${m.title}${m.isBottleneck ? " (Critical)" : ""} | ${m.owner} | ${m.effectiveLeadBusinessDays}bd | ${windowStart} to ${windowEnd} | ${status} |`
    );
  }

  lines.push(``);
  lines.push(`## Document Validity Alerts`);
  lines.push(``);
  if (evaluation.expiryAlerts.length === 0) {
    lines.push(`No document expiration blockers detected for this corridor.`);
  } else {
    for (const alert of evaluation.expiryAlerts) {
      lines.push(`- **${alert.title} (${alert.dueDate}):** ${alert.detail}`);
    }
  }

  lines.push(``);
  lines.push(`## Human Governance Sign-Offs`);
  lines.push(``);
  lines.push(
    `- **HR People Ops:** ${relocCase.hrSignoff ? `Approved by ${relocCase.hrSignoff.signedBy} on ${relocCase.hrSignoff.signedAt}` : "Pending HR sign-off"}`
  );
  lines.push(
    `- **Global Mobility Legal:** ${relocCase.legalSignoff ? `Approved by ${relocCase.legalSignoff.signedBy} on ${relocCase.legalSignoff.signedAt}` : "Pending Legal sign-off"}`
  );
  lines.push(``);
  if (relocCase.notes.trim()) {
    lines.push(`## Case Notes`);
    lines.push(``);
    lines.push(relocCase.notes.trim());
  }

  return lines.join("\n") + "\n";
}
