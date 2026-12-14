import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSafeOutboundUrl } from "@/lib/utils/security";

export const runtime = "nodejs";

const DispatchSchema = z.object({
  webhookUrl: z.string().min(8).max(300).optional(),
  payload: z.object({
    channel: z.enum(["slack", "email", "webhook"]),
    recipient: z.string().min(1).max(160),
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(4000),
  }),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = DispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid webhook dispatch request." }, { status: 400 });
  }

  const rawTarget =
    parsed.data.webhookUrl?.trim() || process.env.RELOCPILOT_OUTBOX_WEBHOOK_URL?.trim() || "";

  if (!rawTarget) {
    return NextResponse.json(
      { error: "No outbound webhook URL configured." },
      { status: 400 }
    );
  }

  let safeUrl: URL;
  try {
    safeUrl = await assertSafeOutboundUrl(rawTarget);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook URL failed security validation." },
      { status: 400 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(safeUrl.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `[RelocPilot] ${parsed.data.payload.subject}\nRecipient: ${parsed.data.payload.recipient}\n${parsed.data.payload.body}`,
        source: "relocpilot",
        ...parsed.data.payload,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return NextResponse.json(
        { error: `Remote webhook returned HTTP ${response.status}.` },
        { status: 502 }
      );
    }

    return NextResponse.json({ dispatched: true, status: response.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach outbound webhook." },
      { status: 502 }
    );
  }
}
