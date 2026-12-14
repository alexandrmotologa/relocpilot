import { createSeedWorkspace } from "../data/seed";
import { RelocPilotWorkspace, RelocPilotWorkspaceSchema } from "./types";

const STORAGE_KEY = "relocpilot:workspace:v1";
const WORKSPACE_ID_KEY = "relocpilot:workspace_id";
const BYOK_KEY = "relocpilot:byok_key";

export function getOrCreateWorkspaceId(): string {
  if (typeof window === "undefined") return "default";
  let id = window.localStorage.getItem(WORKSPACE_KEY());
  if (!id) {
    id = `rp-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(WORKSPACE_KEY(), id);
  }
  return id;
}

function WORKSPACE_KEY(): string {
  return WORKSPACE_ID_KEY;
}

export function loadLocalWorkspace(): RelocPilotWorkspace {
  if (typeof window === "undefined") {
    return createSeedWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      saveLocalWorkspace(seed);
      return seed;
    }
    const parsed = RelocPilotWorkspaceSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      const seed = createSeedWorkspace();
      saveLocalWorkspace(seed);
      return seed;
    }
    return parsed.data;
  } catch {
    return createSeedWorkspace();
  }
}

export function saveLocalWorkspace(ws: RelocPilotWorkspace): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ws));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadByokKey(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(BYOK_KEY) ?? "";
}

export function saveByokKey(key: string): void {
  if (typeof window === "undefined") return;
  if (!key.trim()) {
    window.sessionStorage.removeItem(BYOK_KEY);
  } else {
    window.sessionStorage.setItem(BYOK_KEY, key.trim());
  }
}
