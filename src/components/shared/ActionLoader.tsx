"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export function ActionLoader({ label }: { label: string }) {
  return (
    <span className="no-wrap-control inline-flex items-center gap-2 text-xs font-medium text-[#0F766E]">
      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
