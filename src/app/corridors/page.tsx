"use client";

import React from "react";
import { Compass, Download, Shield } from "lucide-react";
import { exportComplianceCsv } from "@/lib/domain/csv";
import { useWorkspace } from "@/lib/storage/store";
import { downloadTextFile } from "@/lib/utils/download";

export default function CorridorsPage() {
  const {
    workspace,
    caseEvaluations,
    wfaEvaluations,
    updateCorridorStepLeadDays,
    pushToast,
  } = useWorkspace();

  function handleExportCsv() {
    const csv = exportComplianceCsv(
      caseEvaluations.map((c) => ({ item: c.item, evaluation: c.evaluation })),
      wfaEvaluations
    );
    downloadTextFile("relocpilot-mobility-compliance.csv", csv, "text/csv;charset=utf-8");
    pushToast({
      tone: "success",
      title: "Compliance CSV exported",
      detail: `${caseEvaluations.length} relocation cases and ${wfaEvaluations.length} WFA checks exported.`,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            Visa Corridors, Country SLAs &amp; Compliance Export
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Adjust step lead business days to reflect consulate queues or download company-wide mobility records as RFC-4180 CSV.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="no-wrap-control inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Export Compliance CSV</span>
        </button>
      </div>

      <section className="atlas-card rounded-2xl p-5">
        <div className="flex items-center gap-2 border-b border-[#CCFBF1] pb-3">
          <Shield className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#1E293B]">Active Residency &amp; Document Policy</h2>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="atlas-inset rounded-xl p-3">
            <span className="text-xs text-[#475569]">Warning Buffer</span>
            <p className="font-mono-num mt-1 text-lg font-bold text-[#B45309]">
              {workspace.settings.residencyWarningDays} days
            </p>
          </div>
          <div className="atlas-inset rounded-xl p-3">
            <span className="text-xs text-[#475569]">Tax Residency Block</span>
            <p className="font-mono-num mt-1 text-lg font-bold text-[#C2410C]">
              {workspace.settings.residencyBlockDays} days
            </p>
          </div>
          <div className="atlas-inset rounded-xl p-3">
            <span className="text-xs text-[#475569]">PE Signing Authority Cap</span>
            <p className="font-mono-num mt-1 text-lg font-bold text-[#1E293B]">
              {workspace.settings.peAuthorityDaysCap} days
            </p>
          </div>
          <div className="atlas-inset rounded-xl p-3">
            <span className="text-xs text-[#475569]">Passport Post-Permit Buffer</span>
            <p className="font-mono-num mt-1 text-lg font-bold text-[#0F766E]">
              {workspace.settings.passportBufferDays} days
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {workspace.corridors.map((corridor) => {
          const baseTotal = corridor.steps.reduce((acc, s) => acc + s.leadBusinessDays, 0);
          return (
            <div key={corridor.id} className="atlas-card rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#CCFBF1] pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-[#1E293B]">{corridor.name}</h2>
                  </div>
                  <p className="mt-1 text-xs text-[#475569]">{corridor.notes}</p>
                </div>
                <span className="font-mono-num no-wrap-control rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#0F766E] border border-[#CCFBF1]">
                  {baseTotal}bd base
                </span>
              </div>

              <div className="space-y-2.5">
                {corridor.steps.map((step) => (
                  <div
                    key={step.stepId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#1E293B]">{step.title}</p>
                      <p className="text-[11px] text-[#475569]">
                        Owner: {step.owner}
                        {step.requiresDependentMultiplier
                          ? ` | Dependent multiplier ${corridor.dependentMultiplier}x`
                          : ""}
                        {step.validForDays ? ` | Valid ${step.validForDays}d` : ""}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                      <span>Lead (bd)</span>
                      <input
                        type="number"
                        min={0}
                        max={260}
                        value={step.leadBusinessDays}
                        onChange={(e) =>
                          updateCorridorStepLeadDays(
                            corridor.id,
                            step.stepId,
                            Number(e.target.value)
                          )
                        }
                        aria-label={`${corridor.name} ${step.title} lead business days`}
                        className="font-mono-num w-20 rounded-lg border border-[#99F6E4] bg-[#F7FEFC] px-2.5 py-1 text-sm text-[#1E293B]"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
