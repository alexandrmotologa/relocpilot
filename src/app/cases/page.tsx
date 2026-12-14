"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { HitlBadge, formatScheduleVerdictLabel } from "@/components/shared/HitlBadge";
import { buildComplianceBriefMarkdown } from "@/lib/domain/brief";
import { buildCaseDeadlineIcs } from "@/lib/domain/ics";
import { useWorkspace } from "@/lib/storage/store";
import { downloadTextFile } from "@/lib/utils/download";

export default function RelocationCasesPage() {
  const {
    workspace,
    caseEvaluations,
    setActiveCaseId,
    createRelocationCase,
    adoptEarliestStartDate,
    toggleMilestoneSignoff,
    signCaseGate,
    pushToast,
  } = useWorkspace();

  const activeEntry = useMemo(
    () =>
      caseEvaluations.find((c) => c.item.id === workspace.activeCaseId) ?? caseEvaluations[0],
    [caseEvaluations, workspace.activeCaseId]
  );

  const [employeeName, setEmployeeName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [corridorId, setCorridorId] = useState(workspace.corridors[0]?.id ?? "DE_BLUE_CARD");
  const [originCountry, setOriginCountry] = useState("");
  const [nationality, setNationality] = useState("");
  const [hasDependents, setHasDependents] = useState(false);
  const [passportExpiryDate, setPassportExpiryDate] = useState("");
  const [targetStartDate, setTargetStartDate] = useState("");
  const [criminalCheckIssuedDate, setCriminalCheckIssuedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [signerName, setSignerName] = useState("Miriam Keller (People Ops)");
  const [formError, setFormError] = useState<string | null>(null);

  function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!employeeName.trim() || !roleTitle.trim() || !passportExpiryDate || !targetStartDate) {
      setFormError("Please fill in candidate name, role, passport expiry date, and target start date.");
      return;
    }
    const corridor = workspace.corridors.find((c) => c.id === corridorId) ?? workspace.corridors[0];
    createRelocationCase({
      employeeName: employeeName.trim(),
      roleTitle: roleTitle.trim(),
      corridorId: corridor.id,
      originCountry: originCountry.trim() || corridor.originLabel,
      destinationCountry: corridor.destinationName,
      nationality: nationality.trim() || "Non-EU",
      hasDependents,
      passportExpiryDate,
      targetStartDate,
      criminalCheckIssuedDate: criminalCheckIssuedDate || null,
      notes: notes.trim(),
    });
    setEmployeeName("");
    setRoleTitle("");
    setOriginCountry("");
    setNationality("");
    setHasDependents(false);
    setPassportExpiryDate("");
    setTargetStartDate("");
    setCriminalCheckIssuedDate("");
    setNotes("");
  }

  function loadSamplePreset() {
    setCorridorId("DE_BLUE_CARD");
    setEmployeeName("Sorin Bivol");
    setRoleTitle("Senior Cloud Engineer");
    setOriginCountry("Moldova");
    setNationality("Moldovan");
    setHasDependents(true);
    setPassportExpiryDate("2032-05-15");
    setTargetStartDate("2027-02-04");
    setCriminalCheckIssuedDate("2026-12-01");
    setNotes("Chisinau to Berlin EU Blue Card with spouse dependent.");
    setFormError(null);
  }

  function handleDownloadIcs() {
    if (!activeEntry) return;
    const isConfirmed = activeEntry.evaluation.readyForCompliancePack;
    const ics = buildCaseDeadlineIcs(
      activeEntry.item.employeeName,
      activeEntry.evaluation,
      undefined,
      { isConfirmed }
    );
    const slug = activeEntry.item.employeeName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadTextFile(`${slug}-relocation-deadlines.ics`, ics, "text/calendar;charset=utf-8");
    pushToast({
      tone: "info",
      title: isConfirmed ? "Confirmed .ICS bundle exported" : "Tentative Draft .ICS exported",
      detail: isConfirmed
        ? "HR and Legal sign-offs verified."
        : "Marked STATUS:TENTATIVE until HR and Legal sign off.",
    });
  }

  function handleDownloadBrief() {
    if (!activeEntry) return;
    const md = buildComplianceBriefMarkdown(
      activeEntry.item,
      activeEntry.corridor,
      activeEntry.evaluation
    );
    const slug = activeEntry.item.employeeName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadTextFile(`${slug}-compliance-brief.md`, md, "text/markdown;charset=utf-8");
  }

  const verdictUi = activeEntry ? formatScheduleVerdictLabel(activeEntry.evaluation.verdict) : null;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            Relocation Case Builder &amp; Critical-Path Timeline
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Compute backward permit milestones, validate passport and 90-day clearance buffers, and export RFC-5545 calendars.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="no-print space-y-5 lg:col-span-4">
          <div className="atlas-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
              <h2 className="text-sm font-semibold text-[#1E293B]">Active Cases</h2>
              <span className="font-mono-num text-xs font-semibold text-[#0F766E]">
                {caseEvaluations.length} total
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {caseEvaluations.map(({ item, corridor, evaluation }) => {
                const selected = activeEntry?.item.id === item.id;
                const badge = formatScheduleVerdictLabel(evaluation.verdict);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveCaseId(item.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? "border-[#0F766E] bg-[#CCFBF1]/45"
                        : "border-[#E2E8F0] bg-white hover:border-[#99F6E4]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-[#1E293B]">
                        {item.employeeName}
                      </span>
                      <HitlBadge label={badge.label} tone={badge.tone} icon={badge.icon} />
                    </div>
                    <p className="mt-1 truncate text-xs text-[#475569]">{corridor.name}</p>
                    <div className="mt-1.5 flex items-center justify-between font-mono-num text-[11px] text-[#475569]">
                      <span>Start {item.targetStartDate}</span>
                      <span className={evaluation.isTimelineFeasible ? "text-[#0F766E]" : "text-[#C2410C] font-semibold"}>
                        {evaluation.isTimelineFeasible
                          ? `${evaluation.totalCriticalBusinessDays}bd path`
                          : `-${evaluation.shortfallBusinessDays}bd shortfall`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleCreateCase} className="atlas-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
                <CalendarPlus className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>New Relocation Case</span>
              </h2>
              <button
                type="button"
                onClick={loadSamplePreset}
                className="no-wrap-control inline-flex items-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
              >
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Sample Preset</span>
              </button>
            </div>

            {formError && (
              <p className="rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]">
                {formError}
              </p>
            )}

            <label className="block text-xs font-medium text-[#334155]">
              <span>Candidate Full Name</span>
              <input
                type="text"
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder="e.g. Elena Popescu"
                className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Role Title</span>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Senior Systems Engineer"
                className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Visa Corridor</span>
              <select
                value={corridorId}
                onChange={(e) => setCorridorId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              >
                {workspace.corridors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#334155]">
                <span>Origin Country</span>
                <input
                  type="text"
                  value={originCountry}
                  onChange={(e) => setOriginCountry(e.target.value)}
                  placeholder="e.g. Moldova"
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
              <label className="block text-xs font-medium text-[#334155]">
                <span>Nationality</span>
                <input
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  placeholder="e.g. Moldovan"
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#334155]">
                <span>Target Start Date</span>
                <input
                  type="date"
                  value={targetStartDate}
                  onChange={(e) => setTargetStartDate(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
              <label className="block text-xs font-medium text-[#334155]">
                <span>Passport Expiry</span>
                <input
                  type="date"
                  value={passportExpiryDate}
                  onChange={(e) => setPassportExpiryDate(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Criminal Clearance Issue Date (Optional)</span>
              <input
                type="date"
                value={criminalCheckIssuedDate}
                onChange={(e) => setCriminalCheckIssuedDate(e.target.value)}
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-[#CCFBF1] bg-[#F7FEFC] px-3 py-2 text-xs font-medium text-[#1E293B]">
              <input
                type="checkbox"
                checked={hasDependents}
                onChange={(e) => setHasDependents(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
              <span>Accompanying spouse or dependents (scales consular queue)</span>
            </label>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Case Notes</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Visa or onboarding context..."
                className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>

            <button
              type="submit"
              className="no-wrap-control w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Compute Critical Path
            </button>
          </form>
        </aside>

        <section className="space-y-5 lg:col-span-8 print:col-span-12">
          {activeEntry && verdictUi && (
            <>
              <div className="atlas-card rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#CCFBF1] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-[#1E293B]">
                        {activeEntry.item.employeeName}
                      </h2>
                      <HitlBadge
                        label={verdictUi.label}
                        tone={verdictUi.tone}
                        icon={verdictUi.icon}
                      />
                    </div>
                    <p className="mt-1 text-sm text-[#475569]">
                      {activeEntry.item.roleTitle} &middot; {activeEntry.corridor.name} (
                      {activeEntry.item.originCountry} &rarr; {activeEntry.item.destinationCountry})
                    </p>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Export .ICS</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadBrief}
                      className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Brief (.md)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Print A4</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="atlas-inset rounded-xl p-3">
                    <span className="text-[11px] font-medium text-[#475569]">Required Kickoff</span>
                    <p className="font-mono-num mt-1 text-sm font-bold text-[#1E293B]">
                      {activeEntry.evaluation.requiredKickoffDate}
                    </p>
                  </div>
                  <div className="atlas-inset rounded-xl p-3">
                    <span className="text-[11px] font-medium text-[#475569]">Requested Start</span>
                    <p className="font-mono-num mt-1 text-sm font-bold text-[#1E293B]">
                      {activeEntry.item.targetStartDate}
                    </p>
                  </div>
                  <div className="atlas-inset rounded-xl p-3">
                    <span className="text-[11px] font-medium text-[#475569]">Earliest Compliant</span>
                    <p className="font-mono-num mt-1 text-sm font-bold text-[#0F766E]">
                      {activeEntry.evaluation.earliestCompliantStartDate}
                    </p>
                  </div>
                  <div className="atlas-inset rounded-xl p-3">
                    <span className="text-[11px] font-medium text-[#475569]">Passport Expiry</span>
                    <p className="font-mono-num mt-1 text-sm font-bold text-[#1E293B]">
                      {activeEntry.item.passportExpiryDate}
                    </p>
                  </div>
                </div>

                {!activeEntry.evaluation.isTimelineFeasible && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-3.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-semibold text-[#9A3412]">
                          Target start misses SLA by {activeEntry.evaluation.shortfallBusinessDays} business days
                        </p>
                        <p className="text-xs text-[#7C2D12]">
                          Forward topological pass from {activeEntry.evaluation.referenceDate} recommends{" "}
                          <strong className="font-mono-num">
                            {activeEntry.evaluation.earliestCompliantStartDate}
                          </strong>
                          .
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => adoptEarliestStartDate(activeEntry.item.id)}
                      className="no-wrap-control rounded-lg bg-[#C2410C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9A3412]"
                    >
                      Adopt Earliest Start
                    </button>
                  </div>
                )}

                {activeEntry.evaluation.criminalCheckIsEstimated && (
                  <p className="mt-3 rounded-lg border border-[#CCFBF1] bg-[#F7FEFC] px-3 py-2 text-xs text-[#115E59]">
                    Criminal clearance issue date was not provided; the 90-day validity window is estimated from the scheduled clearance finish milestone.
                  </p>
                )}

                {activeEntry.evaluation.expiryAlerts.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {activeEntry.evaluation.expiryAlerts.map((alert) => (
                      <div
                        key={alert.code}
                        className="flex items-start gap-2.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-semibold text-[#92400E]">{alert.title}</p>
                          <p className="text-xs text-[#78350F]">{alert.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="atlas-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1E293B]">
                      Critical-Path Milestones ({activeEntry.evaluation.totalCriticalBusinessDays} business days)
                    </h3>
                    <p className="text-xs text-[#475569]">
                      Toggle individual government milestone verifications as documents clear.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#0F766E]">
                    {activeEntry.evaluation.signedMilestonesCount}/
                    {activeEntry.evaluation.totalMilestonesCount} verified
                  </span>
                </div>

                {/* Desktop & mobile responsive milestone cards */}
                <div className="mt-4 space-y-3">
                  {activeEntry.evaluation.milestones.map((m, idx) => {
                    const signed = activeEntry.item.milestoneSignoffs[m.stepId];
                    const winStart = activeEntry.evaluation.isTimelineFeasible
                      ? m.latestStartDate
                      : m.earliestStartDate;
                    const winEnd = activeEntry.evaluation.isTimelineFeasible
                      ? m.latestFinishDate
                      : m.earliestFinishDate;

                    return (
                      <div
                        key={m.stepId}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          signed
                            ? "border-[#99F6E4] bg-[#F0FDFA]/70"
                            : "border-[#E2E8F0] bg-white"
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#CCFBF1] text-xs font-bold text-[#115E59]">
                                {idx + 1}
                              </span>
                              <span className="text-sm font-semibold text-[#1E293B]">{m.title}</span>
                              {m.isBottleneck && (
                                <span className="no-wrap-control rounded-full bg-[#FFEDD5] px-2 py-0.5 text-[11px] font-semibold text-[#9A3412]">
                                  Critical Path
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                              <span>
                                Owner: <strong className="text-[#1E293B]">{m.owner}</strong>
                              </span>
                              <span className="font-mono-num">
                                SLA: {m.effectiveLeadBusinessDays}bd
                              </span>
                              <span className="font-mono-num">
                                Window: {winStart} &rarr; {winEnd}
                              </span>
                              {m.validForDays && (
                                <span className="font-mono-num text-[#B45309]">
                                  Valid {m.validForDays}d
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              toggleMilestoneSignoff(activeEntry.item.id, m.stepId, signerName)
                            }
                            className={`no-wrap-control inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              signed
                                ? "border-[#0F766E] bg-[#0F766E] text-white"
                                : "border-[#99F6E4] bg-white text-[#115E59] hover:bg-[#F0FDFA]"
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {signed ? "Verified" : "Mark Verified"}
                              <span className="sr-only"> {m.title}</span>
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="no-print atlas-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CCFBF1] pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-[#1E293B]">
                      HR &amp; Legal Release Gate
                    </h3>
                  </div>
                  {activeEntry.evaluation.readyForCompliancePack ? (
                    <HitlBadge label="Ready for Filing" tone="teal" icon="check" />
                  ) : (
                    <HitlBadge label="Awaiting Dual Sign-Off" tone="slate" icon="human" />
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className="flex-1 text-xs font-medium text-[#334155]">
                    <span>Reviewer Name &amp; Role</span>
                    <input
                      type="text"
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => signCaseGate(activeEntry.item.id, "hr", signerName)}
                    className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-4 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{activeEntry.item.hrSignoff ? "Re-sign HR Gate" : "Approve HR Gate"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => signCaseGate(activeEntry.item.id, "legal", signerName)}
                    className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {activeEntry.item.legalSignoff ? "Re-sign Legal Gate" : "Approve Legal Gate"}
                    </span>
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-[#475569] sm:grid-cols-2">
                  <p>
                    HR Status:{" "}
                    <strong className="text-[#1E293B]">
                      {activeEntry.item.hrSignoff
                        ? `${activeEntry.item.hrSignoff.signedBy} (${activeEntry.item.hrSignoff.signedAt})`
                        : "Pending"}
                    </strong>
                  </p>
                  <p>
                    Legal Status:{" "}
                    <strong className="text-[#1E293B]">
                      {activeEntry.item.legalSignoff
                        ? `${activeEntry.item.legalSignoff.signedBy} (${activeEntry.item.legalSignoff.signedAt})`
                        : "Pending"}
                    </strong>
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
