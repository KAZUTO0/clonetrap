import { describe, expect, it } from "vitest";
import { calculateImpact, DEFAULT_ASSUMPTIONS, formatINR } from "./impact";

describe("illustrative annual impact", () => {
  it("matches every financial result in the project brief", () => {
    const result = calculateImpact(DEFAULT_ASSUMPTIONS);
    expect(result.annualExposure).toBe(651_852);
    expect(result.potentialSavings).toBe(325_926);
    expect(result.annualCost).toBe(150_000);
    expect(result.netBenefit).toBe(175_926);
    expect(result.roi).toBeCloseTo(117.284, 3);
    expect(result.breakEvenIncidents).toBeCloseTo(1.38068, 4);
    expect(result.breakEvenEffectiveness).toBeCloseTo(23.0114, 4);
  });

  it("reflects decimal per-call prices and all annual operating costs", () => {
    const result = calculateImpact({
      ...DEFAULT_ASSUMPTIONS,
      monthlyCalls: 20_000,
      pricePerCheck: 1.25,
      additionalCosts: 80_000,
    });
    expect(result.annualCost).toBe(380_000);
    expect(result.netBenefit).toBe(-54_074);
    expect(result.roi).toBeCloseTo(-14.23, 2);
  });

  it("does not imply returns when prevention effectiveness is zero", () => {
    const result = calculateImpact({
      ...DEFAULT_ASSUMPTIONS,
      effectiveness: 0,
    });
    expect(result.potentialSavings).toBe(0);
    expect(result.netBenefit).toBe(-150_000);
    expect(result.roi).toBe(-100);
    expect(result.breakEvenIncidents).toBeNull();
  });

  it("returns undefined ROI explicitly when annual cost is zero", () => {
    const result = calculateImpact({
      ...DEFAULT_ASSUMPTIONS,
      pricePerCheck: 0,
      additionalCosts: 0,
    });
    expect(result.annualCost).toBe(0);
    expect(result.roi).toBeNull();
    expect(result.netBenefit).toBe(325_926);
    expect(result.breakEvenIncidents).toBe(0);
  });

  it("caps potential savings at the exposure when prevention is 100%", () => {
    const result = calculateImpact({
      ...DEFAULT_ASSUMPTIONS,
      effectiveness: 100,
    });
    expect(result.potentialSavings).toBe(result.annualExposure);
  });

  it("supports zero relevant incidents without a divide-by-zero break-even rate", () => {
    const result = calculateImpact({ ...DEFAULT_ASSUMPTIONS, incidents: 0 });
    expect(result.annualExposure).toBe(0);
    expect(result.potentialSavings).toBe(0);
    expect(result.roi).toBe(-100);
    expect(result.breakEvenEffectiveness).toBeNull();
  });

  it.each([
    { monthlyCalls: -1 },
    { incidents: 2.5 },
    { monthlyCalls: 0.1 },
    { pricePerCheck: Number.NaN },
    { additionalCosts: Number.POSITIVE_INFINITY },
    { effectiveness: 101 },
  ])("rejects invalid assumptions: %j", (override) => {
    expect(() =>
      calculateImpact({ ...DEFAULT_ASSUMPTIONS, ...override }),
    ).toThrow(RangeError);
  });

  it("rejects overflow rather than producing an infinite return", () => {
    expect(() =>
      calculateImpact({
        ...DEFAULT_ASSUMPTIONS,
        incidents: 1e308,
        lossPerIncident: 1e308,
      }),
    ).toThrow(RangeError);
  });

  it("formats money using Indian digit grouping", () => {
    expect(formatINR(651_852)).toBe("₹6,51,852");
  });
});
