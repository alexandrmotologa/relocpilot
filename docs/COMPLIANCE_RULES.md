# Compliance Rules Reference

## 1. Backward Critical-Path Visa Scheduling

Each corridor defines an acyclic graph of government, apostille, and relocation steps:

- `leadBusinessDays`: Standard business-day duration excluding Saturdays and Sundays.
- `dependsOn`: Upstream step IDs that must finish before this step begins.
- `requiresDependentMultiplier`: When true and `hasDependents` is enabled, `effectiveLeadDays = Math.ceil(leadBusinessDays * dependentMultiplier)`.
- `validForDays`: Maximum validity window in calendar days (for example, `90` calendar days for criminal record certificates).

### Verdicts

- **Feasible**: `requiredKickoffDate >= referenceDate` and all document validity checks pass.
- **Timeline Infeasible**: `requiredKickoffDate < referenceDate`. The engine returns `shortfallBusinessDays` and `earliestCompliantStartDate` computed via forward pass from `referenceDate`.
- **Document Expiry Risk**:
  - `criminalCheckFinishDate + 90 calendar days < embassyAppointmentDate`
  - `passportExpiryDate < estimatedPermitEndDate + 180 calendar days`
  - `passportExpiryDate < referenceDate` (expired) or `< referenceDate + 90 days` (expiring soon)

## 2. Rolling 365-Day Tax Residency and PE Rules

For a proposed stay `[proposedStart, proposedEnd]` in jurisdiction `J`:

1. Union all historical stay calendar days in `J` with the proposed stay days (`Set<number>` of UTC epoch days).
2. For each day `d` in `[proposedStart, proposedEnd]`, count unique days in `[d - 364, d]`.
3. `peakRollingDays` is the maximum count observed across the proposed window.

### Thresholds

- `peakRollingDays >= 183`: **Blocked (Tax Residency Threshold)**. The engine scans backward from `proposedEnd` to find `maxSafeReturnDate`, the latest checkout date that keeps every day in the stay below `183`.
- `150 <= peakRollingDays < 183`: **Approaching Threshold**. Reports remaining safe-harbor days (`182 - peakRollingDays`).
- `peakRollingDays < 150`: **Compliant**, subject to PE authority check.
- **Permanent Establishment (PE) Authority Check**: If `hasContractSigningAuthority` is true, `companyHasLocalEntity` is false, and `proposedDays > 30`, the evaluation flags `peRiskFlag = true` and escalates compliant stays to **PE Authority Review**.
