import { describe, expect, it } from "vitest";
import {
  addBusinessDays,
  evaluateRelocationCase,
  subtractBusinessDays,
} from "@/lib/domain/critical-path";
import { createSeedCases, createSeedCorridors, DEFAULT_REFERENCE_DATE } from "@/lib/data/seed";

describe("critical-path visa scheduler", () => {
  const corridors = createSeedCorridors();
  const cases = createSeedCases();
  const deBlueCard = corridors.find((c) => c.id === "DE_BLUE_CARD")!;

  it("skips weekends when adding and subtracting business days", () => {
    // 2026-12-14 is Monday; +5 business days is 2026-12-21
    expect(addBusinessDays("2026-12-14", 5)).toBe("2026-12-21");
    expect(subtractBusinessDays("2026-12-21", 5)).toBe("2026-12-14");
    expect(addBusinessDays("2026-12-14", 0)).toBe("2026-12-14");
  });

  it("detects TIMELINE_INFEASIBLE (-19 business days) for Chisinau to Berlin EU Blue Card with dependents", () => {
    const elena = cases.find((c) => c.id === "case-de-elena")!;
    const evalRes = evaluateRelocationCase(elena, deBlueCard, {
      referenceDate: DEFAULT_REFERENCE_DATE,
    });

    expect(evalRes.verdict).toBe("TIMELINE_INFEASIBLE");
    expect(evalRes.isTimelineFeasible).toBe(false);
    expect(evalRes.shortfallBusinessDays).toBe(19);
    expect(evalRes.totalCriticalBusinessDays).toBe(57);
    expect(evalRes.earliestCompliantStartDate > elena.targetStartDate).toBe(true);
    expect(evalRes.milestones.every((m) => m.isBottleneck)).toBe(true);
  });

  it("applies dependent multiplier only to steps flagged requiresDependentMultiplier", () => {
    const elena = cases.find((c) => c.id === "case-de-elena")!;
    const withoutDependents = evaluateRelocationCase(
      { ...elena, hasDependents: false },
      deBlueCard,
      { referenceDate: DEFAULT_REFERENCE_DATE }
    );
    const withDependents = evaluateRelocationCase(elena, deBlueCard, {
      referenceDate: DEFAULT_REFERENCE_DATE,
    });

    // Without dependents: 8 + 7 + 12 + 15 + 5 = 47 business days
    expect(withoutDependents.totalCriticalBusinessDays).toBe(47);
    // With dependents (1.3x on first 3 steps): ceil(10.4)=11, ceil(9.1)=10, ceil(15.6)=16 + 15 + 5 = 57
    expect(withDependents.totalCriticalBusinessDays).toBe(57);
  });

  it("flags DOCUMENT_EXPIRY_RISK when passport falls inside 180-day post-permit buffer", () => {
    const matei = cases.find((c) => c.id === "case-nl-matei")!;
    const nlCorridor = corridors.find((c) => c.id === "NL_HSM_SPONSOR")!;
    const evalRes = evaluateRelocationCase(matei, nlCorridor, {
      referenceDate: DEFAULT_REFERENCE_DATE,
      passportBufferDays: 180,
    });

    expect(evalRes.isTimelineFeasible).toBe(true);
    expect(evalRes.hasDocumentRisk).toBe(true);
    expect(evalRes.verdict).toBe("DOCUMENT_EXPIRY_RISK");
    expect(evalRes.expiryAlerts.some((a) => a.code === "PASSPORT_BELOW_180D_BUFFER")).toBe(true);
  });

  it("flags CRIMINAL_CLEARANCE_EXPIRED_BEFORE_EMBASSY when 90-day clearance expires before embassy step", () => {
    const claire = cases.find((c) => c.id === "case-uk-claire")!;
    const ukCorridor = corridors.find((c) => c.id === "UK_SKILLED_WORKER")!;
    const evalRes = evaluateRelocationCase(
      { ...claire, criminalCheckIssuedDate: "2026-09-01" },
      ukCorridor,
      { referenceDate: DEFAULT_REFERENCE_DATE }
    );

    expect(
      evalRes.expiryAlerts.some((a) => a.code === "CRIMINAL_CLEARANCE_EXPIRED_BEFORE_EMBASSY")
    ).toBe(true);
  });

  it("marks case FEASIBLE and ready for compliance pack when HR and Legal have signed off", () => {
    const claire = cases.find((c) => c.id === "case-uk-claire")!;
    const ukCorridor = corridors.find((c) => c.id === "UK_SKILLED_WORKER")!;
    const evalRes = evaluateRelocationCase(claire, ukCorridor, {
      referenceDate: DEFAULT_REFERENCE_DATE,
    });

    expect(evalRes.verdict).toBe("FEASIBLE");
    expect(evalRes.readyForCompliancePack).toBe(true);
    expect(evalRes.bufferBusinessDays).toBeGreaterThan(0);
    expect(evalRes.criminalCheckIsEstimated).toBe(false);
  });

  it("flags criminalCheckIsEstimated when criminalCheckIssuedDate is null", () => {
    const claire = cases.find((c) => c.id === "case-uk-claire")!;
    const ukCorridor = corridors.find((c) => c.id === "UK_SKILLED_WORKER")!;
    const evalRes = evaluateRelocationCase(
      { ...claire, criminalCheckIssuedDate: null },
      ukCorridor,
      { referenceDate: DEFAULT_REFERENCE_DATE }
    );
    expect(evalRes.criminalCheckIsEstimated).toBe(true);
  });
});
