import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseTravelRequestWithAi } from "@/lib/ai/client";
import { isMobilityDomainPrompt, parseTravelRequestDeterministic } from "@/lib/ai/fallback";
import { enforceAiRateLimit } from "@/lib/ai/rate-limit";
import { DEFAULT_REFERENCE_DATE } from "@/lib/data/seed";
import { extractClientIp, hashClientIp } from "@/lib/utils/security";

export const runtime = "nodejs";

const ParseTravelRequestBodySchema = z.object({
  prompt: z.string().trim().min(3, "Enter at least 3 characters.").max(1000, "Prompt exceeds 1,000 characters."),
  referenceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  providerOverride: z
    .enum(["auto", "gemini", "openai", "anthropic", "deterministic"])
    .optional(),
  byokApiKey: z.string().max(240).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const validated = ParseTravelRequestBodySchema.safeParse(body);
  if (!validated.success) {
    return NextResponse.json(
      { error: validated.error.issues[0]?.message ?? "Invalid request parameters." },
      { status: 400 }
    );
  }

  const { prompt, referenceDate, providerOverride, byokApiKey } = validated.data;
  const effectiveRefDate = referenceDate ?? DEFAULT_REFERENCE_DATE;

  if (!isMobilityDomainPrompt(prompt)) {
    return NextResponse.json(
      {
        error:
          "Please enter a global mobility, visa, relocation, or remote work travel request (for example: '28 remote days in Lisbon Oct 5 to Nov 1').",
      },
      { status: 400 }
    );
  }

  const clientIp = extractClientIp(req.headers);
  const hashedIp = hashClientIp(clientIp);
  const rateDecision = await enforceAiRateLimit(hashedIp);

  if (!rateDecision.allowed) {
    const deterministic = parseTravelRequestDeterministic(prompt, effectiveRefDate);
    return NextResponse.json(
      {
        parsed: deterministic,
        source: "deterministic",
        model: null,
        rateLimited: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        notice: rateDecision.reason,
      },
      {
        status: 200,
        headers: { "Retry-After": String(rateDecision.retryAfterSeconds) },
      }
    );
  }

  const result = await parseTravelRequestWithAi(prompt, {
    referenceDate: effectiveRefDate,
    providerOverride,
    byokApiKey,
  });

  return NextResponse.json({
    parsed: result.parsed,
    source: result.source,
    model: result.model,
    rateLimited: false,
    notice: result.fallbackReason
      ? "External AI provider unavailable; parsed with deterministic mobility rules."
      : null,
  });
}
