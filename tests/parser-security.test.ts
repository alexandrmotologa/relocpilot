import { describe, expect, it } from "vitest";
import { isMobilityDomainPrompt, parseTravelRequestDeterministic } from "@/lib/ai/fallback";
import { assertSafeOutboundUrl, isDisallowedIpAddress } from "@/lib/utils/security";

describe("deterministic travel parser & SSRF security", () => {
  it("parses Lisbon WFA request with month-day range", () => {
    const res = parseTravelRequestDeterministic(
      "Need 28 remote days in Lisbon Oct 5 to Nov 1",
      "2026-09-01"
    );
    expect(res.jurisdictionCode).toBe("PT");
    expect(res.city).toBe("Lisbon");
    expect(res.startDate).toBe("2026-10-05");
    expect(res.endDate).toBe("2026-11-01");
    expect(res.durationDays).toBe(28);
    expect(res.hasContractSigningAuthority).toBe(false);
  });

  it("detects contract signing authority and dependents in natural language", () => {
    const res = parseTravelRequestDeterministic(
      "Relocate VP Sales to Berlin for EU Blue Card with spouse starting 2027-03-01 and signing authority",
      "2026-12-14"
    );
    expect(res.intent).toBe("relocation_case");
    expect(res.jurisdictionCode).toBe("DE");
    expect(res.corridorId).toBe("DE_BLUE_CARD");
    expect(res.hasDependents).toBe(true);
    expect(res.hasContractSigningAuthority).toBe(true);

    const named = parseTravelRequestDeterministic(
      "Relocate Elena Popescu to Berlin EU Blue Card starting 2027-03-01",
      "2026-12-14"
    );
    expect(named.employeeName).toBe("Elena Popescu");
  });

  it("rejects off-topic prompts outside mobility domain", () => {
    expect(isMobilityDomainPrompt("Write a poem about chocolate cake")).toBe(false);
    expect(isMobilityDomainPrompt("3 weeks in Amsterdam starting 2027-01-10")).toBe(true);
  });

  it("blocks private, loopback, link-local, and non-HTTPS webhook targets", async () => {
    expect(isDisallowedIpAddress("127.0.0.1")).toBe(true);
    expect(isDisallowedIpAddress("169.254.169.254")).toBe(true);
    expect(isDisallowedIpAddress("10.0.0.4")).toBe(true);
    expect(isDisallowedIpAddress("192.168.1.50")).toBe(true);
    expect(isDisallowedIpAddress("8.8.8.8")).toBe(false);

    await expect(assertSafeOutboundUrl("http://hooks.slack.com/services/a/b/c", { skipDnsLookup: true })).rejects.toThrow();
    await expect(assertSafeOutboundUrl("https://localhost/webhook", { skipDnsLookup: true })).rejects.toThrow();
    await expect(assertSafeOutboundUrl("https://169.254.169.254/latest", { skipDnsLookup: true })).rejects.toThrow();
    await expect(
      assertSafeOutboundUrl("https://hooks.slack.com/services/T00/B00/XXX", { skipDnsLookup: true })
    ).resolves.toBeInstanceOf(URL);
  });
});
