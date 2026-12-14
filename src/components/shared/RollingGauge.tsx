"use client";

import React from "react";
import { TaxVerdict } from "@/lib/domain/tax-residency";

interface RollingGaugeProps {
  days: number;
  maxDays?: number;
  warnDays?: number;
  verdict: TaxVerdict;
  size?: number;
  label?: string;
}

export function RollingGauge({
  days,
  maxDays = 183,
  verdict,
  size = 112,
  label,
}: RollingGaugeProps) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(1, Math.max(0, days / maxDays));
  const dashOffset = circumference * (1 - ratio);

  const strokeColor =
    verdict === "BLOCKED_TAX_RESIDENCY"
      ? "#C2410C"
      : verdict === "PE_AUTHORITY_REVIEW"
        ? "#9A3412"
        : verdict === "APPROACHING_THRESHOLD"
          ? "#B45309"
          : "#0F766E";

  const trackColor = verdict === "BLOCKED_TAX_RESIDENCY" ? "#FFEDD5" : "#CCFBF1";

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-label={label ?? `${days} of ${maxDays} rolling days`}
        role="img"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono-num text-lg font-semibold leading-none text-[#1E293B]">
          {days}
        </span>
        <span className="font-mono-num mt-0.5 text-[11px] font-medium text-[#475569]">
          /{maxDays}d
        </span>
      </div>
    </div>
  );
}
