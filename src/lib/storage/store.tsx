"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createSeedCorridors, createSeedWorkspace, DEFAULT_REFERENCE_DATE } from "../data/seed";
import { CriticalPathEvaluation, evaluateRelocationCase, formatIsoUtc } from "../domain/critical-path";
import {
  JurisdictionExposureSummary,
  TaxResidencyEvaluation,
  evaluateWfaTaxResidency,
  summarizeJurisdictionExposure,
} from "../domain/tax-residency";
import {
  getOrCreateWorkspaceId,
  loadByokKey,
  loadLocalWorkspace,
  saveByokKey,
  saveLocalWorkspace,
} from "./local-store";
import {
  HistoricalStay,
  OutboxMessage,
  RelocPilotWorkspace,
  RelocationCase,
  VisaCorridor,
  WfaRequest,
  WorkspaceSettings,
} from "./types";

export interface ToastNotice {
  id: string;
  tone: "success" | "warning" | "error" | "info";
  title: string;
  detail?: string;
}

export interface HealthState {
  persistence: "supabase" | "local";
  aiProviders: {
    gemini: boolean;
    openai: boolean;
    anthropic: boolean;
    deterministic: boolean;
  };
}

interface WorkspaceContextValue {
  workspace: RelocPilotWorkspace;
  hydrated: boolean;
  persistenceMode: "supabase" | "local";
  health: HealthState;
  byokKey: string;
  setByokKey: (key: string) => void;
  referenceDate: string;
  caseEvaluations: Array<{ item: RelocationCase; corridor: VisaCorridor; evaluation: CriticalPathEvaluation }>;
  wfaEvaluations: Array<{ item: WfaRequest; evaluation: TaxResidencyEvaluation }>;
  jurisdictionSummaries: JurisdictionExposureSummary[];
  toasts: ToastNotice[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastNotice, "id">) => void;
  setActiveCaseId: (caseId: string) => void;
  setActiveWfaId: (wfaId: string) => void;
  createRelocationCase: (input: Omit<RelocationCase, "id" | "milestoneSignoffs" | "hrSignoff" | "legalSignoff" | "createdAt" | "updatedAt">) => RelocationCase;
  adoptEarliestStartDate: (caseId: string) => void;
  toggleMilestoneSignoff: (caseId: string, stepId: string, signerName: string) => void;
  signCaseGate: (caseId: string, gate: "hr" | "legal", signerName: string) => void;
  createWfaRequest: (input: Omit<WfaRequest, "id" | "decision" | "createdAt" | "updatedAt">) => WfaRequest;
  addHistoricalStay: (input: Omit<HistoricalStay, "id">) => void;
  decideWfaRequest: (wfaId: string, status: "approved_conditions" | "rejected", reviewer: string, note: string) => void;
  updateCorridorStepLeadDays: (corridorId: string, stepId: string, leadBusinessDays: number) => void;
  resetCorridorDefaults: (corridorId: string) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  dispatchOutboxItem: (outboxId: string, webhookUrl?: string) => Promise<void>;
  resetDemoWorkspace: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspace, setWorkspace] = useState<RelocPilotWorkspace>(() => createSeedWorkspace());
  const [hydrated, setHydrated] = useState(false);
  const [persistenceMode, setPersistenceMode] = useState<"supabase" | "local">("local");
  const [health, setHealth] = useState<HealthState>({
    persistence: "local",
    aiProviders: { gemini: false, openai: false, anthropic: false, deterministic: true },
  });
  const [byokKey, setByokKeyState] = useState("");
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const workspaceIdRef = useRef("default");

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastNotice, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const syncToRemote = useCallback(async (next: RelocPilotWorkspace) => {
    saveLocalWorkspace(next);
    try {
      await fetch(`/api/workspace?workspaceId=${encodeURIComponent(workspaceIdRef.current)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
    } catch {
      // LocalStorage already saved cleanly
    }
  }, []);

  const mutateWorkspace = useCallback(
    (updater: (prev: RelocPilotWorkspace) => RelocPilotWorkspace) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        void syncToRemote(next);
        return next;
      });
    },
    [syncToRemote]
  );

  useEffect(() => {
    let active = true;
    workspaceIdRef.current = getOrCreateWorkspaceId();

    async function bootstrap() {
      await Promise.resolve();
      if (!active) return;
      setByokKeyState(loadByokKey());
      const localInitial = loadLocalWorkspace();
      setWorkspace(localInitial);

      try {
        const [healthRes, wsRes] = await Promise.all([
          fetch("/api/health", { cache: "no-store" }),
          fetch(`/api/workspace?workspaceId=${encodeURIComponent(workspaceIdRef.current)}`, {
            cache: "no-store",
          }),
        ]);
        if (healthRes.ok && active) {
          const h = (await healthRes.json()) as HealthState;
          setHealth(h);
          setPersistenceMode(h.persistence);
        }
        if (wsRes.ok && active) {
          const data = (await wsRes.json()) as { localMode?: boolean; workspace?: RelocPilotWorkspace };
          if (!data.localMode && data.workspace) {
            setWorkspace(data.workspace);
            saveLocalWorkspace(data.workspace);
          }
        }
      } catch {
        // Offline / local fallback already loaded
      } finally {
        if (active) setHydrated(true);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const setByokKey = useCallback((key: string) => {
    setByokKeyState(key);
    saveByokKey(key);
  }, []);

  const referenceDate =
    workspace.settings.referenceDateMode === "live_today"
      ? formatIsoUtc(new Date())
      : DEFAULT_REFERENCE_DATE;

  const caseEvaluations = useMemo(() => {
    return workspace.cases.map((item) => {
      const corridor =
        workspace.corridors.find((c) => c.id === item.corridorId) ?? workspace.corridors[0];
      const evaluation = evaluateRelocationCase(item, corridor, {
        referenceDate,
        passportBufferDays: workspace.settings.passportBufferDays,
      });
      return { item, corridor, evaluation };
    });
  }, [workspace.cases, workspace.corridors, workspace.settings.passportBufferDays, referenceDate]);

  const wfaEvaluations = useMemo(() => {
    return workspace.wfaRequests.map((item) => {
      const evaluation = evaluateWfaTaxResidency(item, workspace.stays, {
        warningDays: workspace.settings.residencyWarningDays,
        blockDays: workspace.settings.residencyBlockDays,
        peAuthorityDaysCap: workspace.settings.peAuthorityDaysCap,
      });
      return { item, evaluation };
    });
  }, [workspace.wfaRequests, workspace.stays, workspace.settings]);

  const jurisdictionSummaries = useMemo(() => {
    return summarizeJurisdictionExposure(workspace.wfaRequests, workspace.stays, {
      warningDays: workspace.settings.residencyWarningDays,
      blockDays: workspace.settings.residencyBlockDays,
      peAuthorityDaysCap: workspace.settings.peAuthorityDaysCap,
    });
  }, [workspace.wfaRequests, workspace.stays, workspace.settings]);

  const setActiveCaseId = useCallback(
    (caseId: string) => {
      mutateWorkspace((prev) => ({ ...prev, activeCaseId: caseId }));
    },
    [mutateWorkspace]
  );

  const setActiveWfaId = useCallback(
    (wfaId: string) => {
      mutateWorkspace((prev) => ({ ...prev, activeWfaId: wfaId }));
    },
    [mutateWorkspace]
  );

  const createRelocationCase = useCallback(
    (
      input: Omit<
        RelocationCase,
        "id" | "milestoneSignoffs" | "hrSignoff" | "legalSignoff" | "createdAt" | "updatedAt"
      >
    ) => {
      const now = new Date().toISOString();
      const newCase: RelocationCase = {
        ...input,
        id: `case-${Date.now().toString(36)}`,
        milestoneSignoffs: {},
        hrSignoff: null,
        legalSignoff: null,
        createdAt: now,
        updatedAt: now,
      };
      mutateWorkspace((prev) => {
        const corridor = prev.corridors.find((c) => c.id === newCase.corridorId) ?? prev.corridors[0];
        const evalRes = evaluateRelocationCase(newCase, corridor, {
          referenceDate,
          passportBufferDays: prev.settings.passportBufferDays,
        });
        const outboxMsg: OutboxMessage = {
          id: `out-${Date.now().toString(36)}`,
          channel: "email",
          recipient: `${newCase.employeeName.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@candidate.example`,
          subject: `Relocation Checklist: ${newCase.originCountry} to ${newCase.destinationCountry} (${corridor.name})`,
          body: `Required kickoff: ${evalRes.requiredKickoffDate}. Earliest compliant start: ${evalRes.earliestCompliantStartDate}.`,
          status: "queued",
          createdAt: now,
          dispatchedAt: null,
        };
        return {
          ...prev,
          activeCaseId: newCase.id,
          cases: [newCase, ...prev.cases],
          outbox: [outboxMsg, ...prev.outbox],
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: now,
              actor: "Critical-Path Engine",
              action: `Created Case (${evalRes.verdict === "FEASIBLE" ? "Feasible" : "Needs Adjustment"})`,
              targetId: newCase.id,
              detail: `${newCase.employeeName} on ${corridor.name} targeting ${newCase.targetStartDate}.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({ tone: "success", title: "Relocation case scheduled", detail: `${input.employeeName} added to radar.` });
      return newCase;
    },
    [mutateWorkspace, pushToast, referenceDate]
  );

  const adoptEarliestStartDate = useCallback(
    (caseId: string) => {
      mutateWorkspace((prev) => {
        const target = prev.cases.find((c) => c.id === caseId);
        if (!target) return prev;
        const corridor = prev.corridors.find((c) => c.id === target.corridorId) ?? prev.corridors[0];
        const evalRes = evaluateRelocationCase(target, corridor, {
          referenceDate,
          passportBufferDays: prev.settings.passportBufferDays,
        });
        const now = new Date().toISOString();
        return {
          ...prev,
          cases: prev.cases.map((c) =>
            c.id === caseId
              ? { ...c, targetStartDate: evalRes.earliestCompliantStartDate, updatedAt: now }
              : c
          ),
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: now,
              actor: "People Ops Coordinator",
              action: "Adjusted Target Start Date",
              targetId: caseId,
              detail: `Updated ${target.employeeName} target start from ${target.targetStartDate} to ${evalRes.earliestCompliantStartDate}.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({ tone: "success", title: "Target start date aligned", detail: "Updated to earliest compliant start date." });
    },
    [mutateWorkspace, pushToast, referenceDate]
  );

  const toggleMilestoneSignoff = useCallback(
    (caseId: string, stepId: string, signerName: string) => {
      const cleanSigner = signerName.trim() || "People Ops Lead";
      const nowIso = new Date().toISOString();
      const dateStamp = nowIso.slice(0, 10);
      mutateWorkspace((prev) => {
        const target = prev.cases.find((c) => c.id === caseId);
        if (!target) return prev;
        const alreadySigned = Boolean(target.milestoneSignoffs[stepId]);
        const nextSignoffs = { ...target.milestoneSignoffs };
        if (alreadySigned) {
          delete nextSignoffs[stepId];
        } else {
          nextSignoffs[stepId] = { signedBy: cleanSigner, signedAt: dateStamp };
        }
        return {
          ...prev,
          cases: prev.cases.map((c) =>
            c.id === caseId ? { ...c, milestoneSignoffs: nextSignoffs, updatedAt: nowIso } : c
          ),
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: nowIso,
              actor: cleanSigner,
              action: alreadySigned ? "Revoked Milestone Sign-off" : "Signed Milestone Gate",
              targetId: caseId,
              detail: `${target.employeeName} milestone '${stepId}' updated.`,
            },
            ...prev.auditLog,
          ],
        };
      });
    },
    [mutateWorkspace]
  );

  const signCaseGate = useCallback(
    (caseId: string, gate: "hr" | "legal", signerName: string) => {
      const cleanSigner = signerName.trim() || (gate === "hr" ? "People Ops Lead" : "Mobility Counsel");
      const nowIso = new Date().toISOString();
      const dateStamp = nowIso.slice(0, 10);
      mutateWorkspace((prev) => {
        const target = prev.cases.find((c) => c.id === caseId);
        if (!target) return prev;
        const signoffObj = { signedBy: cleanSigner, signedAt: dateStamp };
        const nextCases = prev.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                hrSignoff: gate === "hr" ? signoffObj : c.hrSignoff,
                legalSignoff: gate === "legal" ? signoffObj : c.legalSignoff,
                updatedAt: nowIso,
              }
            : c
        );
        const corridorName =
          prev.corridors.find((c) => c.id === target.corridorId)?.name ?? target.destinationCountry;
        const outboxMsg: OutboxMessage = {
          id: `out-${Date.now().toString(36)}`,
          channel: "slack",
          recipient: "#global-mobility",
          subject: `${gate === "hr" ? "HR" : "Legal"} Sign-Off Recorded: ${target.employeeName}`,
          body: `${cleanSigner} signed off ${gate.toUpperCase()} gate for ${target.employeeName} (${corridorName}).`,
          status: "queued",
          createdAt: nowIso,
          dispatchedAt: null,
        };
        return {
          ...prev,
          cases: nextCases,
          outbox: [outboxMsg, ...prev.outbox],
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: nowIso,
              actor: cleanSigner,
              action: `${gate === "hr" ? "HR" : "Legal"} Compliance Sign-Off`,
              targetId: caseId,
              detail: `Recorded ${gate.toUpperCase()} sign-off for ${target.employeeName}.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({ tone: "success", title: `${gate === "hr" ? "HR" : "Legal"} sign-off saved` });
    },
    [mutateWorkspace, pushToast]
  );

  const createWfaRequest = useCallback(
    (input: Omit<WfaRequest, "id" | "decision" | "createdAt" | "updatedAt">) => {
      const now = new Date().toISOString();
      const req: WfaRequest = {
        ...input,
        id: `wfa-${Date.now().toString(36)}`,
        decision: null,
        createdAt: now,
        updatedAt: now,
      };
      mutateWorkspace((prev) => {
        const evalRes = evaluateWfaTaxResidency(req, prev.stays, {
          warningDays: prev.settings.residencyWarningDays,
          blockDays: prev.settings.residencyBlockDays,
          peAuthorityDaysCap: prev.settings.peAuthorityDaysCap,
        });
        const outboxMsg: OutboxMessage = {
          id: `out-${Date.now().toString(36)}`,
          channel: "slack",
          recipient: "#global-mobility",
          subject: `WFA Tax Check: ${req.employeeName} (${req.city}, ${req.jurisdictionCode})`,
          body: `Peak rolling 365-day forecast: ${evalRes.peakRollingDays}/${evalRes.thresholdBlockDays} days.${evalRes.maxSafeReturnDate ? ` Max safe checkout: ${evalRes.maxSafeReturnDate}.` : ""}`,
          status: "queued",
          createdAt: now,
          dispatchedAt: null,
        };
        return {
          ...prev,
          activeWfaId: req.id,
          wfaRequests: [req, ...prev.wfaRequests],
          outbox: [outboxMsg, ...prev.outbox],
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: now,
              actor: "183-Day Residency Engine",
              action: "Evaluated WFA Request",
              targetId: req.id,
              detail: `${req.employeeName} in ${req.city} (${req.startDate} to ${req.endDate}): ${evalRes.peakRollingDays}/${evalRes.thresholdBlockDays}d.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({ tone: "success", title: "WFA tax evaluation completed", detail: `${input.city} (${input.startDate} to ${input.endDate})` });
      return req;
    },
    [mutateWorkspace, pushToast]
  );

  const addHistoricalStay = useCallback(
    (input: Omit<HistoricalStay, "id">) => {
      const now = new Date().toISOString();
      const stay: HistoricalStay = { ...input, id: `stay-${Date.now().toString(36)}` };
      mutateWorkspace((prev) => ({
        ...prev,
        stays: [stay, ...prev.stays],
        auditLog: [
          {
            id: `aud-${Date.now().toString(36)}`,
            timestamp: now,
            actor: "Travel Ledger",
            action: "Logged Prior Jurisdiction Stay",
            targetId: stay.employeeId,
            detail: `${stay.employeeName} in ${stay.city}, ${stay.jurisdictionCode} (${stay.startDate} to ${stay.endDate}).`,
          },
          ...prev.auditLog,
        ],
      }));
      pushToast({ tone: "info", title: "Historical stay added", detail: `${input.city} (${input.startDate} to ${input.endDate})` });
    },
    [mutateWorkspace, pushToast]
  );

  const decideWfaRequest = useCallback(
    (
      wfaId: string,
      status: "approved_conditions" | "rejected",
      reviewer: string,
      note: string
    ) => {
      const cleanReviewer = reviewer.trim() || "Tax Counsel";
      const now = new Date().toISOString();
      mutateWorkspace((prev) => {
        const target = prev.wfaRequests.find((w) => w.id === wfaId);
        if (!target) return prev;
        const nextRequests = prev.wfaRequests.map((w) =>
          w.id === wfaId
            ? {
                ...w,
                decision: {
                  status,
                  reviewer: cleanReviewer,
                  decidedAt: now.slice(0, 10),
                  note: note.trim() || (status === "rejected" ? "Blocked due to tax threshold or PE exposure." : "Approved with checkout date condition."),
                },
                updatedAt: now,
              }
            : w
        );
        return {
          ...prev,
          wfaRequests: nextRequests,
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: now,
              actor: cleanReviewer,
              action: status === "approved_conditions" ? "Approved WFA with Conditions" : "Rejected WFA Request",
              targetId: wfaId,
              detail: `${target.employeeName} (${target.city}, ${target.jurisdictionCode}) marked ${status === "approved_conditions" ? "approved" : "rejected"}.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({
        tone: status === "approved_conditions" ? "success" : "warning",
        title: status === "approved_conditions" ? "WFA approved with conditions" : "WFA request rejected",
      });
    },
    [mutateWorkspace, pushToast]
  );

  const updateCorridorStepLeadDays = useCallback(
    (corridorId: string, stepId: string, leadBusinessDays: number) => {
      const safeDays = Math.max(0, Math.min(260, Math.round(leadBusinessDays)));
      const now = new Date().toISOString();
      mutateWorkspace((prev) => {
        const existingStep = prev.corridors
          .find((c) => c.id === corridorId)
          ?.steps.find((s) => s.stepId === stepId);
        if (!existingStep || existingStep.leadBusinessDays === safeDays) {
          return prev;
        }
        return {
          ...prev,
          corridors: prev.corridors.map((corridor) =>
            corridor.id === corridorId
              ? {
                  ...corridor,
                  steps: corridor.steps.map((s) =>
                    s.stepId === stepId ? { ...s, leadBusinessDays: safeDays } : s
                  ),
                }
              : corridor
          ),
          auditLog: [
            {
              id: `aud-${Date.now().toString(36)}`,
              timestamp: now,
              actor: "Mobility Policy Admin",
              action: "Updated Corridor SLA",
              targetId: corridorId,
              detail: `Set step '${stepId}' lead time to ${safeDays} business days.`,
            },
            ...prev.auditLog,
          ],
        };
      });
      pushToast({ tone: "success", title: "Corridor SLA updated", detail: `${corridorId}: ${safeDays} business days` });
    },
    [mutateWorkspace, pushToast]
  );

  const resetCorridorDefaults = useCallback(
    (corridorId: string) => {
      const defaultCorridor = createSeedCorridors().find((c) => c.id === corridorId);
      if (!defaultCorridor) return;
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        corridors: prev.corridors.map((c) => (c.id === corridorId ? defaultCorridor : c)),
        auditLog: [
          {
            id: `aud-${Date.now().toString(36)}`,
            timestamp: now,
            actor: "Mobility Policy Admin",
            action: "Reset Corridor SLAs",
            targetId: corridorId,
            detail: `Restored ${defaultCorridor.name} step lead times to baseline defaults.`,
          },
          ...prev.auditLog,
        ],
      }));
      pushToast({ tone: "info", title: "Corridor defaults restored", detail: defaultCorridor.name });
    },
    [mutateWorkspace, pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast({ tone: "success", title: "Workspace settings saved" });
    },
    [mutateWorkspace, pushToast]
  );

  const dispatchOutboxItem = useCallback(
    async (outboxId: string, webhookUrl?: string) => {
      const item = workspace.outbox.find((o) => o.id === outboxId);
      if (!item) return;

      const targetUrl = (webhookUrl ?? workspace.settings.webhookUrl).trim();
      const now = new Date().toISOString();

      if (targetUrl) {
        const res = await fetch("/api/webhooks/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            webhookUrl: targetUrl,
            payload: {
              channel: item.channel,
              recipient: item.recipient,
              subject: item.subject,
              body: item.body,
            },
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          pushToast({
            tone: "error",
            title: "Webhook dispatch blocked",
            detail: data.error ?? `HTTP ${res.status}`,
          });
          mutateWorkspace((prev) => ({
            ...prev,
            outbox: prev.outbox.map((o) => (o.id === outboxId ? { ...o, status: "failed" } : o)),
          }));
          return;
        }
      }

      mutateWorkspace((prev) => ({
        ...prev,
        outbox: prev.outbox.map((o) =>
          o.id === outboxId ? { ...o, status: "dispatched", dispatchedAt: now } : o
        ),
        auditLog: [
          {
            id: `aud-${Date.now().toString(36)}`,
            timestamp: now,
            actor: "Outbox Dispatcher",
            action: targetUrl ? "Dispatched Webhook Payload" : "Marked Outbox Notice Sent",
            targetId: outboxId,
            detail: `${item.recipient}: ${item.subject}`,
          },
          ...prev.auditLog,
        ],
      }));
      pushToast({
        tone: "success",
        title: targetUrl ? "Webhook dispatched" : "Outbox notice marked sent",
        detail: item.recipient,
      });
    },
    [mutateWorkspace, pushToast, workspace.outbox, workspace.settings.webhookUrl]
  );

  const resetDemoWorkspace = useCallback(() => {
    const seed = createSeedWorkspace();
    void syncToRemote(seed);
    setWorkspace(seed);
    pushToast({ tone: "info", title: "Demo workspace reset", detail: "Seed corridors, cases, and 183-day travel histories restored." });
  }, [pushToast, syncToRemote]);

  const value: WorkspaceContextValue = {
    workspace,
    hydrated,
    persistenceMode,
    health,
    byokKey,
    setByokKey,
    referenceDate,
    caseEvaluations,
    wfaEvaluations,
    jurisdictionSummaries,
    toasts,
    dismissToast,
    pushToast,
    setActiveCaseId,
    setActiveWfaId,
    createRelocationCase,
    adoptEarliestStartDate,
    toggleMilestoneSignoff,
    signCaseGate,
    createWfaRequest,
    addHistoricalStay,
    decideWfaRequest,
    updateCorridorStepLeadDays,
    resetCorridorDefaults,
    updateSettings,
    dispatchOutboxItem,
    resetDemoWorkspace,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
