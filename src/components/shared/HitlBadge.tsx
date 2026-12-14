"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";

type BadgeTone = "teal" | "terracotta" | "amber" | "slate";

interface HitlBadgeProps {
  label: string;
  tone: BadgeTone;
  icon?: "check" | "alert" | "shield" | "human";
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  teal: "bg-[#CCFBF1] text-[#115E59] border-[#99F6E4]",
  terracotta: "bg-[#FFEDD5] text-[#9A3412] border-[#FDBA74]",
  amber: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  slate: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
};

export function HitlBadge({ label, tone, icon }: HitlBadgeProps) {
  return (
    <span
      className={`no-wrap-control inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${TONE_CLASSES[tone]}`}
    >
      {icon === "check" && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {icon === "alert" && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {icon === "shield" && <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {icon === "human" && <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}

export function formatScheduleVerdictLabel(verdict: "FEASIBLE" | "TIMELINE_INFEASIBLE" | "DOCUMENT_EXPIRY_RISK"): {
  label: string;
  tone: BadgeTone;
  icon: "check" | "alert";
} {
  switch (verdict) {
    case "FEASIBLE":
      return { label: "Timeline Feasible", tone: "teal", icon: "check" };
    case "TIMELINE_INFEASIBLE":
      return { label: "Timeline Infeasible", tone: "terracotta", icon: "alert" };
    case "DOCUMENT_EXPIRY_RISK":
      return { label: "Document Risk", tone: "amber", icon: "alert" };
  }
}

export function formatTaxVerdictLabel(
  verdict: "COMPLIANT" | "APPROACHING_THRESHOLD" | "BLOCKED_TAX_RESIDENCY" | "PE_AUTHORITY_REVIEW"
): { label: string; tone: BadgeTone; icon: "check" | "alert" | "shield" } {
  switch (verdict) {
    case "COMPLIANT":
      return { label: "Safe Harbor", tone: "teal", icon: "check" };
    case "APPROACHING_THRESHOLD":
      return { label: "Approaching 183d", tone: "amber", icon: "alert" };
    case "BLOCKED_TAX_RESIDENCY":
      return { label: "183d Tax Blocked", tone: "terracotta", icon: "shield" };
    case "PE_AUTHORITY_REVIEW":
      return { label: "PE Authority Review", tone: "terracotta", icon: "shield" };
  }
}
