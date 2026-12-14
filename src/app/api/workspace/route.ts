import { NextRequest, NextResponse } from "next/server";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  sanitizeWorkspaceId,
  saveWorkspaceToSupabase,
} from "@/lib/storage/supabase-server";
import { RelocPilotWorkspaceSchema } from "@/lib/storage/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ localMode: true });
  }

  const rawId = req.nextUrl.searchParams.get("workspaceId");
  const workspaceId = sanitizeWorkspaceId(rawId);

  try {
    const workspace = await loadWorkspaceFromSupabase(workspaceId);
    return NextResponse.json({ localMode: false, workspaceId, workspace });
  } catch (err) {
    return NextResponse.json(
      {
        localMode: true,
        error: err instanceof Error ? err.message : "Failed to load workspace",
      },
      { status: 200 }
    );
  }
}

export async function PUT(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ localMode: true, saved: false });
  }

  const rawId = req.nextUrl.searchParams.get("workspaceId");
  const workspaceId = sanitizeWorkspaceId(rawId);

  try {
    const body = await req.json();
    const parsed = RelocPilotWorkspaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid workspace payload", issues: parsed.error.issues.slice(0, 5) },
        { status: 400 }
      );
    }

    await saveWorkspaceToSupabase(workspaceId, parsed.data);
    return NextResponse.json({ localMode: false, saved: true, workspaceId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to persist workspace" },
      { status: 500 }
    );
  }
}
