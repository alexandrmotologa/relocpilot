"use client";

import React, { useState } from "react";
import { Mail, MessageSquare, Send, ShieldCheck, Webhook } from "lucide-react";
import { useWorkspace } from "@/lib/storage/store";
import { ActionLoader } from "./ActionLoader";

export function AuditOutbox() {
  const { workspace, dispatchOutboxItem } = useWorkspace();
  const [sendingId, setSendingId] = useState<string | null>(null);

  async function handleDispatch(id: string) {
    setSendingId(id);
    try {
      await dispatchOutboxItem(id);
    } finally {
      setSendingId(null);
    }
  }

  return (
    <section aria-labelledby="audit-outbox-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="atlas-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
          <div>
            <h2 id="audit-outbox-heading" className="text-base font-semibold text-[#1E293B]">
              Mobility Outbox &amp; Webhook Dispatch
            </h2>
            <p className="text-xs text-[#475569]">
              Queued #global-mobility alerts, candidate checklists, and SSRF-safe webhook dispatches.
            </p>
          </div>
          <span className="font-mono-num no-wrap-control rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
            {workspace.outbox.length} items
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {workspace.outbox.slice(0, 5).map((msg) => (
            <div key={msg.id} className="atlas-inset rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {msg.channel === "slack" ? (
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  ) : msg.channel === "webhook" ? (
                    <Webhook className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  ) : (
                    <Mail className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  )}
                  <span className="truncate text-xs font-semibold text-[#115E59]">
                    {msg.recipient}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`no-wrap-control rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      msg.status === "dispatched"
                        ? "bg-[#CCFBF1] text-[#115E59]"
                        : msg.status === "failed"
                          ? "bg-[#FFEDD5] text-[#9A3412]"
                          : "bg-[#F1F5F9] text-[#334155]"
                    }`}
                  >
                    {msg.status === "dispatched"
                      ? "Dispatched"
                      : msg.status === "failed"
                        ? "Blocked"
                        : "Queued"}
                  </span>

                  {msg.status !== "dispatched" && (
                    <button
                      type="button"
                      disabled={sendingId === msg.id}
                      onClick={() => void handleDispatch(msg.id)}
                      className="no-wrap-control inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
                    >
                      {sendingId === msg.id ? (
                        <ActionLoader label="Sending" />
                      ) : (
                        <>
                          <Send className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>
                            Dispatch<span className="sr-only"> {msg.subject}</span>
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[#1E293B]">{msg.subject}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">{msg.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="atlas-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#CCFBF1] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">Compliance Audit Trail</h2>
            <p className="text-xs text-[#475569]">
              Immutable log of critical-path recalculations, 183-day checks, and sign-offs.
            </p>
          </div>
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
        </div>

        <ol className="mt-4 space-y-3">
          {workspace.auditLog.slice(0, 6).map((ev) => (
            <li
              key={ev.id}
              className="flex flex-col gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F766E]">{ev.action}</span>
                <span className="font-mono-num text-[11px] text-[#475569]">
                  {ev.timestamp.slice(0, 16).replace("T", " ")} UTC
                </span>
              </div>
              <p className="text-xs text-[#1E293B]">{ev.detail}</p>
              <span className="text-[11px] font-medium text-[#475569]">Actor: {ev.actor}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
