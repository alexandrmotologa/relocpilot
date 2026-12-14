import { NextResponse } from "next/server";
import { getAvailableAiProviders } from "@/lib/ai/client";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    persistence: isSupabaseConfigured() ? "supabase" : "local",
    aiProviders: getAvailableAiProviders(),
  });
}
