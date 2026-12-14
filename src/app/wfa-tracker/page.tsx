"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Globe2,
  Plus,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { HitlBadge, formatTaxVerdictLabel } from "@/components/shared/HitlBadge";
import { RollingGauge } from "@/components/shared/RollingGauge";
import { buildWfaCheckoutIcs } from "@/lib/domain/ics";
import { useWorkspace } from "@/lib/storage/store";
import { JURISDICTION_LABELS } from "@/lib/storage/types";
import { downloadTextFile } from "@/lib/utils/download";

export default function WfaTrackerPage() {
  const {
    workspace,
    wfaEvaluations,
    setActiveWfaId,
    createWfaRequest,
    addHistoricalStay,
    decideWfaRequest,
    byokKey,
    referenceDate,
    pushToast,
  } = useWorkspace();

  const activeEntry = useMemo(
    () =>
      wfaEvaluations.find((w) => w.item.id === workspace.activeWfaId) ?? wfaEvaluations[0],
    [wfaEvaluations, workspace.activeWfaId]
  );

  const [nlPrompt, setNlPrompt] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [relocationHint, setRelocationHint] = useState<{
    corridorId: string;
    summary: string;
  } | null>(null);
  const [parserSource, setParserSource] = useState<"manual" | "gemini" | "openai" | "anthropic" | "deterministic">("manual");

  const [employeeName, setEmployeeName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [jurisdictionCode, setJurisdictionCode] = useState("PT");
  const [city, setCity] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hasSigningAuth, setHasSigningAuth] = useState(false);
  const [hasLocalEntity, setHasLocalEntity] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [reviewerName, setReviewerName] = useState("Sander Van Dijk (Tax Counsel)");
  const [reviewNote, setReviewNote] = useState("");

  // Optional prior stay addition
  const [stayStart, setStayStart] = useState("");
  const [stayEnd, setStayEnd] = useState("");
  const [stayCity, setStayCity] = useState("");
  const [stayError, setStayError] = useState<string | null>(null);

  async function handleParseNaturalLanguage() {
    if (nlPrompt.trim().length < 3) {
      setParseNotice("Enter at least 3 characters describing the remote travel request.");
      return;
    }
    setParsing(true);
    setParseNotice(null);
    try {
      const res = await fetch("/api/ai/parse-travel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: nlPrompt.trim(),
          referenceDate,
          providerOverride: workspace.settings.aiProvider,
          byokApiKey: byokKey || undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        source?: "gemini" | "openai" | "anthropic" | "deterministic";
        notice?: string | null;
        parsed?: {
          intent: "wfa_remote_stay" | "relocation_case";
          employeeName?: string | null;
          jurisdictionCode: string;
          city: string;
          startDate: string;
          endDate: string;
          hasContractSigningAuthority: boolean;
          corridorId: string | null;
          summary: string;
        };
      };

      if (!res.ok || !data.parsed) {
        setParseNotice(data.error ?? "Unable to parse request.");
        setRelocationHint(null);
        return;
      }

      if (data.parsed.employeeName) {
        setEmployeeName(data.parsed.employeeName);
      }
      setJurisdictionCode(data.parsed.jurisdictionCode);
      setCity(data.parsed.city);
      setStartDate(data.parsed.startDate);
      setEndDate(data.parsed.endDate);
      setHasSigningAuth(data.parsed.hasContractSigningAuthority);
      setParserSource(data.source ?? "deterministic");
      setRelocationHint(
        data.parsed.intent === "relocation_case" && data.parsed.corridorId
          ? { corridorId: data.parsed.corridorId, summary: data.parsed.summary }
          : null
      );
      setParseNotice(
        data.notice ??
          `Parsed via ${data.source ?? "deterministic"}: ${data.parsed.summary}`
      );
      pushToast({ tone: "success", title: "Travel request parsed", detail: `${data.parsed.city} (${data.parsed.startDate} to ${data.parsed.endDate})` });
    } catch {
      setParseNotice("Network error while parsing request.");
    } finally {
      setParsing(false);
    }
  }

  function handleSubmitWfa(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!employeeName.trim() || !city.trim() || !startDate || !endDate) {
      setFormError("Provide employee name, city, start date, and end date.");
      return;
    }
    if (endDate < startDate) {
      setFormError("End date must be on or after start date.");
      return;
    }

    const cleanName = employeeName.trim();
    const existingEmployee = workspace.wfaRequests.find(
      (w) => w.employeeName.toLowerCase() === cleanName.toLowerCase()
    );
    const employeeId =
      existingEmployee?.employeeId ??
      `emp-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    createWfaRequest({
      employeeId,
      employeeName: cleanName,
      roleTitle: roleTitle.trim() || "Engineering Staff",
      jurisdictionCode,
      city: city.trim(),
      startDate,
      endDate,
      hasContractSigningAuthority: hasSigningAuth,
      companyHasLocalEntity: hasLocalEntity,
      rawPrompt: nlPrompt.trim(),
      parserSource,
    });

    setEmployeeName("");
    setRoleTitle("");
    setCity("");
    setStartDate("");
    setEndDate("");
    setNlPrompt("");
    setHasSigningAuth(false);
  }

  function handleAddPriorStay(e: React.FormEvent) {
    e.preventDefault();
    setStayError(null);
    if (!activeEntry) return;
    if (!stayStart || !stayEnd) {
      setStayError("Select both start and end dates for the historical stay.");
      return;
    }
    if (stayEnd < stayStart) {
      setStayError("Prior stay end date cannot precede start date.");
      return;
    }
    addHistoricalStay({
      employeeId: activeEntry.item.employeeId,
      employeeName: activeEntry.item.employeeName,
      jurisdictionCode: activeEntry.evaluation.jurisdictionCode,
      jurisdictionName: activeEntry.evaluation.jurisdictionName,
      city: stayCity.trim() || activeEntry.item.city,
      startDate: stayStart,
      endDate: stayEnd,
      kind: "prior_business",
    });
    setStayStart("");
    setStayEnd("");
    setStayCity("");
  }

  function handleDownloadWfaIcs() {
    if (!activeEntry) return;
    const isConfirmed = activeEntry.item.decision?.status === "approved_conditions";
    const ics = buildWfaCheckoutIcs(activeEntry.evaluation, undefined, { isConfirmed });
    const slug = activeEntry.item.employeeName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadTextFile(`${slug}-${activeEntry.evaluation.jurisdictionCode.toLowerCase()}-cutoff.ics`, ics, "text/calendar;charset=utf-8");
  }

  const taxUi = activeEntry ? formatTaxVerdictLabel(activeEntry.evaluation.verdict) : null;
  const employeeHistory = useMemo(() => {
    if (!activeEntry) return [];
    return workspace.stays.filter(
      (s) =>
        s.employeeId === activeEntry.item.employeeId &&
        s.jurisdictionCode.toUpperCase() === activeEntry.evaluation.jurisdictionCode
    );
  }, [activeEntry, workspace.stays]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
          Work-From-Anywhere &amp; 183-Day Tax Calculator
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Evaluate trailing 365-day presence with exact calendar-day set union, PE authority caps, and safe return cutoffs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-5 lg:col-span-5">
          <div className="atlas-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
                <Sparkles className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>Natural-Language Travel Parser</span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  setNlPrompt("Need 28 remote days in Lisbon from 2026-12-18 to 2027-01-14")
                }
                className="no-wrap-control text-[11px] font-semibold text-[#0F766E] hover:underline"
              >
                Try Lisbon Example
              </button>
            </div>

            <textarea
              rows={2}
              maxLength={1000}
              value={nlPrompt}
              onChange={(e) => setNlPrompt(e.target.value)}
              placeholder="e.g. VP Sales working 40 days in Munich starting 2027-01-04 with signing authority"
              className="w-full rounded-xl border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-num text-[11px] text-[#475569]">
                {nlPrompt.length}/1000 chars
              </span>
              <button
                type="button"
                disabled={parsing}
                onClick={() => void handleParseNaturalLanguage()}
                className="no-wrap-control inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {parsing ? <ActionLoader label="Parsing" /> : <span>Parse Request</span>}
              </button>
            </div>

            {parseNotice && (
              <p className="rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-3 py-2 text-xs text-[#115E59]">
                {parseNotice}
              </p>
            )}

            {relocationHint && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#99F6E4] bg-[#CCFBF1]/40 px-3 py-2 text-xs text-[#115E59]">
                <span>
                  Visa corridor detected:{" "}
                  {workspace.corridors.find((c) => c.id === relocationHint.corridorId)?.name ??
                    relocationHint.corridorId}
                  .
                </span>
                <Link
                  href="/cases"
                  className="no-wrap-control font-semibold text-[#0F766E] hover:underline"
                >
                  Open Case Builder
                </Link>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmitWfa} className="atlas-card rounded-2xl p-4 space-y-3">
            <h2 className="border-b border-[#CCFBF1] pb-2.5 text-sm font-semibold text-[#1E293B]">
              Evaluate WFA Request
            </h2>

            {formError && (
              <p className="rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#334155]">
                <span>Employee Name</span>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  placeholder="e.g. Andrei Rusu"
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
              <label className="block text-xs font-medium text-[#334155]">
                <span>Role Title</span>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="e.g. Staff Engineer"
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#334155]">
                <span>Jurisdiction</span>
                <select
                  value={jurisdictionCode}
                  onChange={(e) => setJurisdictionCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                >
                  {Object.entries(JURISDICTION_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label} ({code})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-[#334155]">
                <span>City</span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Lisbon"
                  className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#334155]">
                <span>Proposed Arrival</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
              <label className="block text-xs font-medium text-[#334155]">
                <span>Proposed Departure</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-[#CCFBF1] bg-[#F7FEFC] px-3 py-2 text-xs font-medium text-[#1E293B]">
              <input
                type="checkbox"
                checked={hasSigningAuth}
                onChange={(e) => setHasSigningAuth(e.target.checked)}
                className="h-4 w-4 accent-[#C2410C]"
              />
              <span>Holds commercial contract-signing authority (PE trigger check)</span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-[#CCFBF1] bg-[#F7FEFC] px-3 py-2 text-xs font-medium text-[#1E293B]">
              <input
                type="checkbox"
                checked={hasLocalEntity}
                onChange={(e) => setHasLocalEntity(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
              <span>Employer operates an active local corporate entity</span>
            </label>

            <button
              type="submit"
              className="no-wrap-control w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Run 365-Day Rolling Evaluation
            </button>
          </form>
        </aside>

        <section className="space-y-5 lg:col-span-7">
          <div className="atlas-card rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-[#1E293B]">WFA Queue</h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {wfaEvaluations.map(({ item, evaluation }) => {
                const selected = activeEntry?.item.id === item.id;
                const badge = formatTaxVerdictLabel(evaluation.verdict);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveWfaId(item.id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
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
                    <p className="mt-1 text-xs text-[#475569]">
                      {item.city}, {evaluation.jurisdictionName}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono-num text-[11px] text-[#475569]">
                      <span>
                        {item.startDate} &rarr; {item.endDate}
                      </span>
                      <span className="font-semibold text-[#1E293B]">
                        {evaluation.peakRollingDays}/{evaluation.thresholdBlockDays}d
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {activeEntry && taxUi && (
            <div className="atlas-card rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#CCFBF1] pb-4">
                <div className="flex items-center gap-4">
                  <RollingGauge
                    days={activeEntry.evaluation.peakRollingDays}
                    maxDays={activeEntry.evaluation.thresholdBlockDays}
                    warnDays={activeEntry.evaluation.thresholdWarnDays}
                    verdict={activeEntry.evaluation.verdict}
                    size={104}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-[#1E293B]">
                        {activeEntry.item.employeeName}
                      </h2>
                      <HitlBadge label={taxUi.label} tone={taxUi.tone} icon={taxUi.icon} />
                    </div>
                    <p className="mt-1 text-sm text-[#475569]">
                      {activeEntry.item.roleTitle} &middot; {activeEntry.item.city},{" "}
                      {activeEntry.evaluation.jurisdictionName}
                    </p>
                    <p className="font-mono-num mt-1 text-xs text-[#475569]">
                      Prior 365d: {activeEntry.evaluation.priorDaysInCurrent365}d + Proposed:{" "}
                      {activeEntry.evaluation.proposedCalendarDays}d = Peak{" "}
                      <strong className="text-[#1E293B]">
                        {activeEntry.evaluation.peakRollingDays}/
                        {activeEntry.evaluation.thresholdBlockDays}d
                      </strong>{" "}
                      on {activeEntry.evaluation.peakDate}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadWfaIcs}
                  className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Cutoff .ICS</span>
                </button>
              </div>

              {/* 365-Day Rolling Presence Bar & Daily Trajectory */}
              {(() => {
                const ev = activeEntry.evaluation;
                const netGain = Math.max(0, ev.peakRollingDays - ev.priorDaysInCurrent365);
                const agedOutDays = Math.max(0, ev.proposedCalendarDays - netGain);
                const priorPct = Math.min(100, (ev.priorDaysInCurrent365 / ev.thresholdBlockDays) * 100);
                const netPct = Math.min(100 - priorPct, (netGain / ev.thresholdBlockDays) * 100);
                const series = ev.dailySeries;
                const chartMax = Math.max(ev.thresholdBlockDays + 15, ev.peakRollingDays + 10);
                const warnY = 64 - (ev.thresholdWarnDays / chartMax) * 56;
                const blockY = 64 - (ev.thresholdBlockDays / chartMax) * 56;
                const polyPoints =
                  series.length > 1
                    ? series
                        .map((pt, idx) => {
                          const x = 6 + (idx / (series.length - 1)) * 288;
                          const y = 64 - (pt.rolling365Days / chartMax) * 56;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ")
                    : `6,${(64 - (ev.peakRollingDays / chartMax) * 56).toFixed(1)} 294,${(64 - (ev.peakRollingDays / chartMax) * 56).toFixed(1)}`;

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-medium text-[#334155]">
                      <span>Rolling 365-Day Presence Breakdown</span>
                      <span className="font-mono-num">
                        Warn at {ev.thresholdWarnDays}d &middot; Block at {ev.thresholdBlockDays}d
                      </span>
                    </div>
                    <div className="relative h-5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                      <div
                        className="absolute inset-y-0 left-0 bg-[#0F766E]"
                        style={{ width: `${priorPct}%` }}
                        title={`Prior 365d stays: ${ev.priorDaysInCurrent365} days`}
                      />
                      <div
                        className={`absolute inset-y-0 ${
                          ev.peakRollingDays >= ev.thresholdBlockDays ? "bg-[#C2410C]" : "bg-[#F59E0B]"
                        }`}
                        style={{ left: `${priorPct}%`, width: `${netPct}%` }}
                        title={`Net peak addition: +${netGain} rolling days`}
                      />
                      <div
                        className="absolute inset-y-0 w-0.5 bg-[#1E293B]/60"
                        style={{ left: `${(ev.thresholdWarnDays / ev.thresholdBlockDays) * 100}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#475569]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
                        Prior 365d ({ev.priorDaysInCurrent365}d)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            ev.peakRollingDays >= ev.thresholdBlockDays ? "bg-[#C2410C]" : "bg-[#F59E0B]"
                          }`}
                        />
                        Net Peak Increase (+{netGain}d across {ev.proposedCalendarDays}d stay)
                      </span>
                      {agedOutDays > 0 && (
                        <span className="text-[#0F766E] font-medium">
                          {agedOutDays} older days age out during window
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3 w-3 text-[#475569]" aria-hidden="true" />
                        Local Entity: {activeEntry.item.companyHasLocalEntity ? "Yes" : "No"}
                      </span>
                    </div>

                    <div className="atlas-inset rounded-xl p-3">
                      <div className="flex items-center justify-between text-[11px] text-[#475569]">
                        <span className="font-semibold text-[#115E59]">
                          Daily Rolling 365d Trajectory ({ev.proposedStartDate} to {ev.proposedEndDate})
                        </span>
                        <span className="font-mono-num">
                          Peak {ev.peakRollingDays}d on {ev.peakDate}
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 300 72"
                        className="mt-2 h-16 w-full"
                        role="img"
                        aria-label={`Daily rolling 365-day trajectory peaking at ${ev.peakRollingDays} days`}
                      >
                        <line
                          x1="6"
                          y1={warnY}
                          x2="294"
                          y2={warnY}
                          stroke="#B45309"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <line
                          x1="6"
                          y1={blockY}
                          x2="294"
                          y2={blockY}
                          stroke="#C2410C"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <polyline
                          fill="none"
                          stroke={ev.peakRollingDays >= ev.thresholdBlockDays ? "#C2410C" : "#0F766E"}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyPoints}
                        />
                      </svg>
                    </div>
                  </div>
                );
              })()}

              {activeEntry.evaluation.verdict === "BLOCKED_TAX_RESIDENCY" && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-3.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#9A3412]">
                      Exceeds {activeEntry.evaluation.thresholdBlockDays}-day tax residency threshold
                    </p>
                    <p className="mt-0.5 text-xs text-[#7C2D12]">
                      {activeEntry.evaluation.maxSafeReturnDate ? (
                        <>
                          Maximum compliant checkout date:{" "}
                          <strong className="font-mono-num">
                            {activeEntry.evaluation.maxSafeReturnDate}
                          </strong>
                          .
                        </>
                      ) : (
                        "Prior stays already exhaust all 182 safe-harbor days in this trailing 365-day window."
                      )}
                    </p>
                  </div>
                </div>
              )}

              {activeEntry.evaluation.peRiskFlag && activeEntry.evaluation.peReason && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-3.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#9A3412]">
                      Permanent Establishment (PE) Signing-Authority Trigger
                    </p>
                    <p className="mt-0.5 text-xs text-[#7C2D12]">
                      {activeEntry.evaluation.peReason}
                    </p>
                  </div>
                </div>
              )}

              {/* Prior stays in same jurisdiction + quick add */}
              <div className="atlas-inset rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#115E59]">
                    <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Recorded Stays in {activeEntry.evaluation.jurisdictionName} (Set-Union Deduplicated)
                    </span>
                  </h3>
                  <span className="font-mono-num text-[11px] text-[#475569]">
                    {employeeHistory.length} intervals
                  </span>
                </div>

                <div className="space-y-1.5">
                  {employeeHistory.length === 0 ? (
                    <p className="text-xs text-[#475569]">No prior stays recorded in this jurisdiction.</p>
                  ) : (
                    employeeHistory.map((stay) => (
                      <div
                        key={stay.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs border border-[#CCFBF1]"
                      >
                        <span className="font-medium text-[#1E293B]">{stay.city}</span>
                        <span className="font-mono-num text-[#475569]">
                          {stay.startDate} &rarr; {stay.endDate}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAddPriorStay} className="space-y-2 pt-2">
                  {stayError && (
                    <p className="rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-2.5 py-1.5 text-xs text-[#9A3412]">
                      {stayError}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={stayCity}
                      onChange={(e) => setStayCity(e.target.value)}
                      placeholder="City"
                      className="rounded-lg border border-[#99F6E4] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
                    />
                    <input
                      type="date"
                      value={stayStart}
                      onChange={(e) => {
                        setStayError(null);
                        setStayStart(e.target.value);
                      }}
                      aria-label="Prior stay start date"
                      className="font-mono-num rounded-lg border border-[#99F6E4] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
                    />
                    <input
                      type="date"
                      value={stayEnd}
                      onChange={(e) => {
                        setStayError(null);
                        setStayEnd(e.target.value);
                      }}
                      aria-label="Prior stay end date"
                      className="font-mono-num rounded-lg border border-[#99F6E4] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
                    />
                    <button
                      type="submit"
                      className="no-wrap-control inline-flex items-center justify-center gap-1 rounded-lg border border-[#0F766E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1]/40"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Add Stay</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Tax / Legal Human Gate */}
              <div className="border-t border-[#CCFBF1] pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Tax &amp; Legal Counsel Gate
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="Counsel reviewer name"
                    className="rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-xs text-[#1E293B]"
                  />
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Conditions or rejection rationale..."
                    className="rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-xs text-[#1E293B]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      decideWfaRequest(
                        activeEntry.item.id,
                        "approved_conditions",
                        reviewerName,
                        reviewNote
                      )
                    }
                    className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Approve with Conditions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      decideWfaRequest(activeEntry.item.id, "rejected", reviewerName, reviewNote)
                    }
                    className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#C2410C] bg-white px-4 py-2 text-xs font-semibold text-[#C2410C] hover:bg-[#FFF7ED]"
                  >
                    <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Reject Request</span>
                  </button>

                  {activeEntry.item.decision && (
                    <span className="text-xs font-medium text-[#475569]">
                      Current decision:{" "}
                      <strong className="text-[#1E293B]">
                        {activeEntry.item.decision.status === "approved_conditions"
                          ? "Approved with Conditions"
                          : "Rejected"}
                      </strong>{" "}
                      by {activeEntry.item.decision.reviewer} ({activeEntry.item.decision.decidedAt})
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
