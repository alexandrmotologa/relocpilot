import { describe, expect, it } from "vitest";
import { evaluateWfaTaxResidency, summarizeJurisdictionExposure } from "@/lib/domain/tax-residency";
import { createSeedStays, createSeedWfaRequests } from "@/lib/data/seed";

describe("rolling 365-day tax residency & PE evaluator", () => {
  const stays = createSeedStays();
  const requests = createSeedWfaRequests();

  it("calculates 172/183 APPROACHING_THRESHOLD for Andrei Rusu in Lisbon", () => {
    const andrei = requests.find((r) => r.id === "wfa-andrei-pt")!;
    const res = evaluateWfaTaxResidency(andrei, stays);

    expect(res.priorDaysInCurrent365).toBe(144);
    expect(res.proposedCalendarDays).toBe(28);
    expect(res.peakRollingDays).toBe(172);
    expect(res.remainingSafeHarborDays).toBe(10); // 182 - 172
    expect(res.verdict).toBe("APPROACHING_THRESHOLD");
    expect(res.maxSafeReturnDate).toBeNull();
  });

  it("blocks stay >= 183 days and computes exact maxSafeReturnDate", () => {
    const victor = requests.find((r) => r.id === "wfa-victor-es")!;
    const res = evaluateWfaTaxResidency(victor, stays);

    expect(res.priorDaysInCurrent365).toBe(168);
    expect(res.peakRollingDays).toBe(198); // 168 + 30
    expect(res.verdict).toBe("BLOCKED_TAX_RESIDENCY");
    // 168 prior days -> 14 safe days allowed (168 + 14 = 182) -> 2026-12-20 + 13 = 2027-01-02
    expect(res.maxSafeReturnDate).toBe("2027-01-02");
  });

  it("never double-counts overlapping historical stays via exact calendar-day set union", () => {
    const andrei = requests.find((r) => r.id === "wfa-andrei-pt")!;
    const duplicatedStays = [
      ...stays,
      {
        id: "stay-overlap",
        employeeId: "emp-andrei",
        employeeName: "Andrei Rusu",
        jurisdictionCode: "PT",
        jurisdictionName: "Portugal",
        city: "Lisbon",
        startDate: "2026-03-01",
        endDate: "2026-03-31",
        kind: "prior_business" as const,
      },
    ];
    const res = evaluateWfaTaxResidency(andrei, duplicatedStays);
    expect(res.priorDaysInCurrent365).toBe(144);
    expect(res.peakRollingDays).toBe(172);
  });

  it("isolates stays by jurisdiction so Germany days do not count toward Portugal", () => {
    const andrei = requests.find((r) => r.id === "wfa-andrei-pt")!;
    const staysWithDe = [
      ...stays,
      {
        id: "stay-andrei-de",
        employeeId: "emp-andrei",
        employeeName: "Andrei Rusu",
        jurisdictionCode: "DE",
        jurisdictionName: "Germany",
        city: "Berlin",
        startDate: "2026-05-01",
        endDate: "2026-06-10",
        kind: "prior_business" as const,
      },
    ];
    const res = evaluateWfaTaxResidency(andrei, staysWithDe);
    expect(res.peakRollingDays).toBe(172);
  });

  it("flags PE_AUTHORITY_REVIEW when contract-signing authority exceeds 30 days in non-entity jurisdiction", () => {
    const nadia = requests.find((r) => r.id === "wfa-nadia-de")!;
    const res = evaluateWfaTaxResidency(nadia, stays);

    expect(res.peakRollingDays).toBe(82);
    expect(res.peRiskFlag).toBe(true);
    expect(res.verdict).toBe("PE_AUTHORITY_REVIEW");
  });

  it("returns maxSafeReturnDate = null when prior stays already exhaust all 182 safe-harbor days", () => {
    const exhaustedReq = {
      ...requests[0],
      id: "wfa-exhausted",
      employeeId: "emp-exhausted",
      jurisdictionCode: "FR",
      startDate: "2026-12-20",
      endDate: "2026-12-25",
    };
    const prior183 = [
      {
        id: "stay-exhausted",
        employeeId: "emp-exhausted",
        employeeName: "Test User",
        jurisdictionCode: "FR",
        jurisdictionName: "France",
        city: "Paris",
        startDate: "2026-05-01",
        endDate: "2026-10-30", // 183 days
        kind: "remote_wfa" as const,
      },
    ];
    const res = evaluateWfaTaxResidency(exhaustedReq, prior183);
    expect(res.verdict).toBe("BLOCKED_TAX_RESIDENCY");
    expect(res.maxSafeReturnDate).toBeNull();
  });

  it("summarizes jurisdiction exposure sorted by peak rolling days", () => {
    const summaries = summarizeJurisdictionExposure(requests, stays);
    expect(summaries[0].jurisdictionCode).toBe("ES");
    expect(summaries[0].peakRollingDays).toBe(198);
    expect(summaries.some((s) => s.jurisdictionCode === "PT" && s.peakRollingDays === 172)).toBe(true);
  });
});
