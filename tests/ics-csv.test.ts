import { describe, expect, it } from "vitest";
import { evaluateRelocationCase } from "@/lib/domain/critical-path";
import { buildCaseDeadlineIcs, buildWfaCheckoutIcs } from "@/lib/domain/ics";
import { exportComplianceCsv } from "@/lib/domain/csv";
import { evaluateWfaTaxResidency } from "@/lib/domain/tax-residency";
import {
  createSeedCases,
  createSeedCorridors,
  createSeedStays,
  createSeedWfaRequests,
  DEFAULT_REFERENCE_DATE,
} from "@/lib/data/seed";

describe("RFC-5545 ICS & RFC-4180 CSV exporters", () => {
  it("generates CRLF-delimited VCALENDAR folded at <= 75 octets", () => {
    const corridors = createSeedCorridors();
    const cases = createSeedCases();
    const elena = cases[0];
    const corridor = corridors.find((c) => c.id === elena.corridorId)!;
    const evaluation = evaluateRelocationCase(elena, corridor, {
      referenceDate: DEFAULT_REFERENCE_DATE,
    });

    const ics = buildCaseDeadlineIcs(elena.employeeName, evaluation, new Date("2026-12-14T10:00:00Z"));
    expect(ics.includes("\r\n")).toBe(true);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("STATUS:TENTATIVE");

    const confirmedIcs = buildCaseDeadlineIcs(
      elena.employeeName,
      evaluation,
      new Date("2026-12-14T10:00:00Z"),
      { isConfirmed: true }
    );
    expect(confirmedIcs).toContain("STATUS:CONFIRMED");

    const rawLines = ics.split("\r\n").filter(Boolean);
    for (const line of rawLines) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
    }
  });

  it("generates WFA safe checkout cutoff ICS event", () => {
    const stays = createSeedStays();
    const requests = createSeedWfaRequests();
    const victor = requests.find((r) => r.id === "wfa-victor-es")!;
    const evalRes = evaluateWfaTaxResidency(victor, stays);
    const ics = buildWfaCheckoutIcs(evalRes, new Date("2026-12-14T10:00:00Z"));

    expect(ics).toContain("DTSTART;VALUE=DATE:20270102");
    expect(ics).toContain("Mandatory safe return cutoff on 2027-01-02");
  });

  it("neutralizes spreadsheet formula injection in CSV exports", () => {
    const corridors = createSeedCorridors();
    const cases = createSeedCases();
    const elena = { ...cases[0], notes: "=HYPERLINK(\"http://evil\")" };
    const corridor = corridors.find((c) => c.id === elena.corridorId)!;
    const evaluation = evaluateRelocationCase(elena, corridor, {
      referenceDate: DEFAULT_REFERENCE_DATE,
    });

    const csv = exportComplianceCsv([{ item: elena, evaluation }], []);
    expect(csv).toContain("'=HYPERLINK");
  });
});
