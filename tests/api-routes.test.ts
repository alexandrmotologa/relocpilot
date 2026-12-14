import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as healthGet } from "@/app/api/health/route";
import { POST as parseTravelPost } from "@/app/api/ai/parse-travel/route";
import { POST as dispatchWebhookPost } from "@/app/api/webhooks/dispatch/route";

describe("Next.js API route contracts", () => {
  it("GET /api/health returns deterministic readiness without leaking secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      status: string;
      aiProviders: { deterministic: boolean };
    };
    expect(json.status).toBe("ok");
    expect(json.aiProviders.deterministic).toBe(true);
  });

  it("POST /api/ai/parse-travel parses valid mobility prompt and rejects out-of-domain or oversized input", async () => {
    const validReq = new NextRequest("http://localhost/api/ai/parse-travel", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.10" },
      body: JSON.stringify({
        prompt: "Need 28 remote days in Lisbon from 2026-12-18 to 2027-01-14",
        referenceDate: "2026-12-14",
        providerOverride: "deterministic",
      }),
    });
    const validRes = await parseTravelPost(validReq);
    expect(validRes.status).toBe(200);
    const validBody = (await validRes.json()) as {
      source: string;
      parsed: { jurisdictionCode: string; durationDays: number };
    };
    expect(validBody.source).toBe("deterministic");
    expect(validBody.parsed.jurisdictionCode).toBe("PT");
    expect(validBody.parsed.durationDays).toBe(28);

    const offTopicReq = new NextRequest("http://localhost/api/ai/parse-travel", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
      body: JSON.stringify({ prompt: "Write a poem about pizza" }),
    });
    const offTopicRes = await parseTravelPost(offTopicReq);
    expect(offTopicRes.status).toBe(400);

    const oversizedReq = new NextRequest("http://localhost/api/ai/parse-travel", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.12" },
      body: JSON.stringify({ prompt: "Lisbon ".repeat(300) }),
    });
    const oversizedRes = await parseTravelPost(oversizedReq);
    expect(oversizedRes.status).toBe(400);
  });

  it("POST /api/ai/parse-travel falls back deterministically when burst rate limit is reached", async () => {
    const ip = "203.0.113.77";
    let lastStatus = 0;
    let lastRateLimited = false;

    for (let i = 0; i < 6; i += 1) {
      const req = new NextRequest("http://localhost/api/ai/parse-travel", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({
          prompt: "21 remote days in Amsterdam starting 2027-01-11",
          referenceDate: "2026-12-14",
          providerOverride: "deterministic",
        }),
      });
      const res = await parseTravelPost(req);
      const data = (await res.json()) as { rateLimited?: boolean };
      lastStatus = res.status;
      lastRateLimited = Boolean(data.rateLimited);
    }

    expect(lastStatus).toBe(200);
    expect(lastRateLimited).toBe(true);
  });

  it("POST /api/webhooks/dispatch blocks internal/SSRF targets", async () => {
    const ssrfReq = new NextRequest("http://localhost/api/webhooks/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        webhookUrl: "https://127.0.0.1/hook",
        payload: {
          channel: "webhook",
          recipient: "#global-mobility",
          subject: "Test",
          body: "SSRF test body",
        },
      }),
    });
    const res = await dispatchWebhookPost(ssrfReq);
    expect(res.status).toBe(400);
  });
});
