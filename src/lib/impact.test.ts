import { describe, expect, it } from "vitest";
import { calculateImpact, DEFAULT_ASSUMPTIONS, formatINRShort, PRESETS, roiSeries } from "./impact";

describe("calculateImpact", () => {
  it("matches the documented base case", () => {
    const r = calculateImpact(DEFAULT_ASSUMPTIONS);
    expect(r.annualCalls).toBe(24_000);
    expect(r.expectedIncidents).toBe(1);
    expect(r.grossClientLoss).toBe(5_000_000);
    expect(r.firmExposurePerIncident).toBe(1_100_000);
    expect(r.annualFirmExposure).toBe(1_100_000);
    expect(r.lossesAvoided).toBe(550_000);
    expect(r.detectionCost).toBe(120_000);
    expect(r.legitimateCalls).toBe(23_996);
    expect(r.falseAlertCost).toBeCloseTo(59_990);
    expect(r.totalCost).toBeCloseTo(279_990);
    expect(r.netBenefit).toBeCloseTo(270_010);
    expect(r.roi).toBeCloseTo(96.436, 2);
    expect(r.breakEvenPrice).toBeCloseTo(16.25, 2);
  });

  it("keeps client loss separate from firm exposure", () => {
    const r = calculateImpact({ ...DEFAULT_ASSUMPTIONS, firmLossShare: 0, investigationCost: 0 });
    expect(r.grossClientLoss).toBe(5_000_000);
    expect(r.annualFirmExposure).toBe(0);
    expect(r.lossesAvoided).toBe(0);
  });

  it("reports negative ROI and a negative break-even price when unviable", () => {
    const r = calculateImpact(PRESETS.conservative.values);
    expect(r.netBenefit).toBeLessThan(0);
    expect(r.roi!).toBeLessThan(0);
    expect(r.breakEvenPrice!).toBeLessThan(0);
  });

  it("returns null ROI when total cost is zero and null break-even with no calls", () => {
    const r = calculateImpact({ ...DEFAULT_ASSUMPTIONS, monthlyCalls: 0, operatingCosts: 0 });
    expect(r.totalCost).toBe(0);
    expect(r.roi).toBeNull();
    expect(r.breakEvenPrice).toBeNull();
    expect(r.legitimateCalls).toBe(0);
  });

  it("rejects invalid inputs", () => {
    expect(() => calculateImpact({ ...DEFAULT_ASSUMPTIONS, successRate: 101 })).toThrow(RangeError);
    expect(() => calculateImpact({ ...DEFAULT_ASSUMPTIONS, monthlyCalls: 1.5 })).toThrow(RangeError);
    expect(() => calculateImpact({ ...DEFAULT_ASSUMPTIONS, avgTransaction: -1 })).toThrow(RangeError);
    expect(() => calculateImpact({ ...DEFAULT_ASSUMPTIONS, pricePerCheck: Number.NaN })).toThrow(RangeError);
  });

  it("orders the presets by risk", () => {
    const roi = (id: keyof typeof PRESETS) => calculateImpact(PRESETS[id].values).roi!;
    expect(roi("conservative")).toBeLessThan(roi("base"));
    expect(roi("base")).toBeLessThan(roi("high"));
  });

  it("builds an ROI series that rises with attempts", () => {
    const s = roiSeries(DEFAULT_ASSUMPTIONS, 50, [0, 4, 8]) as number[];
    expect(s[0]).toBe(-100);
    expect(s[1]).toBeLessThan(s[2]);
  });
});

describe("formatINRShort", () => {
  it("uses lakh and crore", () => {
    expect(formatINRShort(125_000_000)).toBe("₹12.5 crore");
    expect(formatINRShort(5_000_000)).toBe("₹50 lakh");
    expect(formatINRShort(-270_010)).toBe("−₹2.7 lakh");
    expect(formatINRShort(59_990)).toBe("₹59,990");
  });
});
