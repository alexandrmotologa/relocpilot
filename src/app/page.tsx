"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileWarning,
  Globe2,
  ShieldCheck,
} from "lucide-react";
import { AuditOutbox } from "@/components/shared/AuditOutbox";
import {
  HitlBadge,
  formatScheduleVerdictLabel,
  formatTaxVerdictLabel,
} from "@/components/shared/HitlBadge";
import { RollingGauge } from "@/components/shared/RollingGauge";
import { diffCalendarDays } from "@/lib/domain/critical-path";
import { useWorkspace } from "@/lib/storage/store";

export default function CommandCenterPage() {
  const {
    caseEvaluations,
    wfaEvaluations,
    jurisdictionSummaries,
    workspace,
    referenceDate,
    setActiveCaseId,
    setActiveWfaId,
  } = useWorkspace();

  const infeasibleCount = caseEvaluations.filter((c) => !c.evaluation.isTimelineFeasible).length;
  const pendingWfaCount = wfaEvaluations.filter((w) => !w.item.decision).length;
  const expiringDocsCount = caseEvaluations.filter((c) => {
    const passportDays = diffCalendarDays(referenceDate, c.item.passportExpiryDate);
    return passportDays <= 90 || c.evaluation.hasDocumentRisk;
  }).length;

  return (
    <div className="space-y-7">
      <section aria-labelledby="countdown-strip-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1
              id="countdown-strip-heading"
              className="text-2xl font-bold tracking-tight text-[#1E293B] sm:text-3xl"
            >
              Critical-Path Corridor Countdown
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Backward deadline feasibility from target start dates across active relocation corridors (as of{" "}
              <span className="font-mono-num font-medium text-[#1E293B]">{referenceDate}</span>{" "}
              &middot;{" "}
              {workspace.settings.referenceDateMode === "live_today" ? "Live UTC" : "Demo Snapshot"}).
            </p>
          </div>
          <Link
            href="/cases"
            className="no-wrap-control inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
          >
            <span>Open Case Builder</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {caseEvaluations.map(({ item, corridor, evaluation }) => {
            const verdictUi = formatScheduleVerdictLabel(evaluation.verdict);
            const isShortfall = !evaluation.isTimelineFeasible;

            return (
              <Link
                key={item.id}
                href="/cases"
                onClick={() => setActiveCaseId(item.id)}
                className="atlas-card group flex flex-col justify-between rounded-2xl p-4 transition-all hover:border-[#0F766E]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="no-wrap-control rounded-md bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] border border-[#CCFBF1]">
                      {corridor.destinationCode} &middot; {corridor.name.split(" - ")[0]}
                    </span>
                    <HitlBadge label={verdictUi.label} tone={verdictUi.tone} icon={verdictUi.icon} />
                  </div>

                  <h2 className="mt-3 text-base font-semibold text-[#1E293B] group-hover:text-[#0F766E]">
                    {item.employeeName}
                  </h2>
                  <p className="text-xs text-[#475569]">
                    {item.originCountry} &rarr; {item.destinationCountry}
                    {item.hasDependents ? " (with dependents)" : ""}
                  </p>
                </div>

                <div className="mt-4 border-t border-[#CCFBF1] pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-[#475569]">Kickoff Margin</span>
                    {isShortfall ? (
                      <span className="font-mono-num text-lg font-bold text-[#C2410C]">
                        -{evaluation.shortfallBusinessDays}bd shortfall
                      </span>
                    ) : (
                      <span className="font-mono-num text-lg font-bold text-[#0F766E]">
                        +{evaluation.bufferBusinessDays}bd buffer
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#475569]">
                    <span>
                      Kickoff:{" "}
                      <strong className="font-mono-num text-[#1E293B]">
                        {evaluation.requiredKickoffDate}
                      </strong>
                    </span>
                    <span>
                      Start:{" "}
                      <strong className="font-mono-num text-[#1E293B]">
                        {item.targetStartDate}
                      </strong>
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="residency-radials-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="residency-radials-heading"
              className="text-xl font-bold tracking-tight text-[#1E293B]"
            >
              183-Day Rolling Tax Residency Meters
            </h2>
            <p className="mt-0.5 text-sm text-[#475569]">
              Exact trailing 365-day presence peaks and Permanent Establishment authority triggers per jurisdiction.
            </p>
          </div>
          <Link
            href="/wfa-tracker"
            className="no-wrap-control inline-flex items-center gap-2 rounded-xl border border-[#0F766E] bg-white px-4 py-2 text-sm font-semibold text-[#0F766E] hover:bg-[#CCFBF1]/40"
          >
            <span>Evaluate WFA Request</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {jurisdictionSummaries.map((summary) => {
            const taxUi = formatTaxVerdictLabel(summary.verdict);
            const matchingReq = wfaEvaluations.find(
              (w) => w.evaluation.jurisdictionCode === summary.jurisdictionCode
            );
            const safeRemaining = Math.max(
              0,
              summary.thresholdBlockDays - 1 - summary.peakRollingDays
            );

            return (
              <Link
                key={summary.jurisdictionCode}
                href="/wfa-tracker"
                onClick={() => {
                  if (matchingReq) setActiveWfaId(matchingReq.item.id);
                }}
                className="atlas-card flex items-center gap-4 rounded-2xl p-4 transition-all hover:border-[#0F766E]"
              >
                <RollingGauge
                  days={summary.peakRollingDays}
                  maxDays={summary.thresholdBlockDays}
                  warnDays={summary.thresholdWarnDays}
                  verdict={summary.verdict}
                  size={96}
                  label={`${summary.jurisdictionName}: ${summary.peakRollingDays} of ${summary.thresholdBlockDays} rolling days`}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-base font-semibold text-[#1E293B]">
                      {summary.jurisdictionName}
                    </h3>
                    <span className="font-mono-num text-xs font-semibold text-[#475569]">
                      {summary.jurisdictionCode}
                    </span>
                  </div>
                  <HitlBadge label={taxUi.label} tone={taxUi.tone} icon={taxUi.icon} />
                  <p className="truncate text-xs text-[#475569]">
                    Peak: <span className="font-medium text-[#1E293B]">{summary.peakEmployeeName}</span>
                  </p>
                  <p className="font-mono-num text-[11px] font-medium text-[#475569]">
                    {summary.peakRollingDays >= summary.thresholdBlockDays
                      ? "0 safe-harbor days left"
                      : `${safeRemaining} safe-harbor days left`}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-label="Operational Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="atlas-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#475569]">Active Relocation Cases</span>
            <CalendarClock className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          </div>
          <p className="font-mono-num mt-2 text-3xl font-bold text-[#1E293B]">
            {caseEvaluations.length}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Across {workspace.corridors.length} configured visa corridors
          </p>
        </div>

        <div className="atlas-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#475569]">Timeline Infeasibility Alerts</span>
            <AlertCircle className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          </div>
          <p className="font-mono-num mt-2 text-3xl font-bold text-[#C2410C]">
            {infeasibleCount}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Target start requires kickoff before {referenceDate}
          </p>
        </div>

        <div className="atlas-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#475569]">Pending WFA Tax Checks</span>
            <Globe2 className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          </div>
          <p className="font-mono-num mt-2 text-3xl font-bold text-[#1E293B]">
            {pendingWfaCount}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Awaiting Tax or Legal Counsel sign-off
          </p>
        </div>

        <div className="atlas-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#475569]">Document Validity Flags</span>
            <FileWarning className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
          </div>
          <p className="font-mono-num mt-2 text-3xl font-bold text-[#1E293B]">
            {expiringDocsCount}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Passports below 180d buffer or clearance expiry
          </p>
        </div>
      </section>

      <section aria-labelledby="matrix-heading" className="atlas-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
          <div>
            <h2 id="matrix-heading" className="text-base font-semibold text-[#1E293B]">
              Autopilot vs. Human Governance Matrix
            </h2>
            <p className="text-xs text-[#475569]">
              Deterministic math prepares schedules and residency counts; regulated filings and exceptions stay human-gated.
            </p>
          </div>
          <HitlBadge label="Human-in-the-Loop Enforced" tone="teal" icon="human" />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="atlas-inset rounded-xl p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#0F766E]">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Automated Critical-Path &amp; Tax Engine</span>
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#334155]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>Reverse topological SLA scheduling excluding weekends and dependent queues.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>Exact trailing 365-day calendar-day set union preventing overlapping double counts.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>Automatic 90-day criminal record expiry and 180-day passport buffer validation.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>RFC-5545 `.ics` deadline bundle and RFC-4180 compliance CSV generation.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED]/70 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#9A3412]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Mandatory Human Sign-Off Gates</span>
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#7C2D12]">
              <li className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                <span>Target start date adjustment when backward kickoff precedes today.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                <span>Embassy filing, apostille acceptance, and dual HR + Legal release before pack export.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                <span>Tax Counsel exception or rejection when stays hit 150d warning or 183d cutoff.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                <span>Permanent Establishment review for executives with contract-signing authority.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <AuditOutbox />
    </div>
  );
}
