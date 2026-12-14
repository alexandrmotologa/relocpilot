"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Shield, SlidersHorizontal, X } from "lucide-react";
import { useWorkspace } from "@/lib/storage/store";
import { WorkspaceSettings } from "@/lib/storage/types";
import { validateOutboundWebhookUrlSyntax } from "@/lib/utils/url-guard";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  if (!open) return null;
  return <SettingsModalInner onClose={onClose} />;
}

function SettingsModalInner({ onClose }: { onClose: () => void }) {
  const { workspace, updateSettings, byokKey, setByokKey, health } = useWorkspace();
  const [form, setForm] = useState<WorkspaceSettings>(workspace.settings);
  const [keyDraft, setKeyDraft] = useState(byokKey);
  const [webhookError, setWebhookError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setWebhookError(null);
    const trimmedUrl = form.webhookUrl.trim();
    if (trimmedUrl) {
      try {
        validateOutboundWebhookUrlSyntax(trimmedUrl);
      } catch (err) {
        setWebhookError(err instanceof Error ? err.message : "Invalid webhook URL.");
        return;
      }
    }
    updateSettings({ ...form, webhookUrl: trimmedUrl });
    setByokKey(keyDraft);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="atlas-card w-full max-w-lg rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#CCFBF1] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="settings-modal-title" className="text-lg font-semibold text-[#1E293B]">
                Mobility Policy &amp; AI Settings
              </h2>
              <p className="text-xs text-[#475569]">
                Configure residency buffers, AI parser mode, and webhook target.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="no-wrap-control rounded-lg p-1.5 text-[#475569] hover:bg-[#F0FDFA] hover:text-[#1E293B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <label className="block text-xs font-medium text-[#334155]">
            <span>Evaluation Reference Date</span>
            <select
              value={form.referenceDateMode}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  referenceDateMode: e.target.value as WorkspaceSettings["referenceDateMode"],
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
            >
              <option value="demo_snapshot">Demo Snapshot (2026-12-14)</option>
              <option value="live_today">Live Today (UTC Clock)</option>
            </select>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#334155]">
              <span>Warning Buffer (days)</span>
              <input
                type="number"
                min={90}
                max={180}
                value={form.residencyWarningDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, residencyWarningDays: Number(e.target.value) || 150 }))
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>
            <label className="block text-xs font-medium text-[#334155]">
              <span>Tax Block Threshold (days)</span>
              <input
                type="number"
                min={120}
                max={365}
                value={form.residencyBlockDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, residencyBlockDays: Number(e.target.value) || 183 }))
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>
            <label className="block text-xs font-medium text-[#334155]">
              <span>PE Authority Cap (days)</span>
              <input
                type="number"
                min={7}
                max={90}
                value={form.peAuthorityDaysCap}
                onChange={(e) =>
                  setForm((f) => ({ ...f, peAuthorityDaysCap: Number(e.target.value) || 30 }))
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>
            <label className="block text-xs font-medium text-[#334155]">
              <span>Passport Buffer (days)</span>
              <input
                type="number"
                min={90}
                max={365}
                value={form.passportBufferDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, passportBufferDays: Number(e.target.value) || 180 }))
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>
          </div>

          <div className="atlas-inset rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#115E59]">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Natural-Language Parser Provider
              </span>
              <span className="font-mono-num text-[11px] text-[#475569]">
                Server keys:{" "}
                {[
                  health.aiProviders.gemini && "Gemini",
                  health.aiProviders.openai && "OpenAI",
                  health.aiProviders.anthropic && "Anthropic",
                ]
                  .filter(Boolean)
                  .join(", ") || "Deterministic fallback"}
              </span>
            </div>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Preferred Mode</span>
              <select
                value={form.aiProvider}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    aiProvider: e.target.value as WorkspaceSettings["aiProvider"],
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              >
                <option value="auto">Auto (LLM if available, else Deterministic)</option>
                <option value="deterministic">Deterministic Rules Only (Zero External API)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-[#334155]">
              <span>Optional Session BYOK Key (stored in sessionStorage only)</span>
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIza... or sk-..."
                autoComplete="off"
                className="font-mono-num mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[#334155]">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
              Outbound Outbox Webhook URL (HTTPS only, SSRF-protected)
            </span>
            <input
              type="url"
              value={form.webhookUrl}
              onChange={(e) => {
                setWebhookError(null);
                setForm((f) => ({ ...f, webhookUrl: e.target.value }));
              }}
              placeholder="https://hooks.slack.com/services/..."
              className="mt-1 w-full rounded-lg border border-[#99F6E4] bg-white px-3 py-2 text-sm text-[#1E293B]"
            />
            {webhookError && (
              <span className="mt-1 block text-xs font-medium text-[#C2410C]">{webhookError}</span>
            )}
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="no-wrap-control rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="no-wrap-control rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
