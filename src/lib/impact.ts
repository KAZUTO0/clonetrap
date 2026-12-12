export interface ImpactAssumptions {
  monthlyCalls: number;
  avgTransaction: number;
  annualAttempts: number;
  successRate: number; // % under existing controls
  firmLossShare: number; // % of transaction loss borne by the firm
  investigationCost: number; // per successful incident
  effectiveness: number; // % incremental prevention
  pricePerCheck: number;
  operatingCosts: number; // additional annual
  falseAlertRate: number; // % of legitimate calls
  falseAlertCost: number; // per false alert
}

export type AssumptionKey = keyof ImpactAssumptions;

export const DEFAULT_ASSUMPTIONS: Readonly<ImpactAssumptions> = Object.freeze({
  monthlyCalls: 2_000,
  avgTransaction: 5_000_000,
  annualAttempts: 4,
  successRate: 25,
  firmLossShare: 20,
  investigationCost: 100_000,
  effectiveness: 50,
  pricePerCheck: 5,
  operatingCosts: 100_000,
  falseAlertRate: 1,
  falseAlertCost: 250,
});

export type PresetId = "conservative" | "base" | "high";

export const PRESETS: Readonly<Record<PresetId, { label: string; values: ImpactAssumptions }>> = {
  conservative: {
    label: "Conservative",
    values: {
      ...DEFAULT_ASSUMPTIONS,
      annualAttempts: 2,
      successRate: 15,
      firmLossShare: 10,
      investigationCost: 75_000,
      effectiveness: 30,
      operatingCosts: 150_000,
      falseAlertRate: 2,
    },
  },
  base: { label: "Base case", values: { ...DEFAULT_ASSUMPTIONS } },
  high: {
    label: "High risk",
    values: {
      ...DEFAULT_ASSUMPTIONS,
      avgTransaction: 10_000_000,
      annualAttempts: 10,
      successRate: 35,
      firmLossShare: 30,
      investigationCost: 200_000,
      effectiveness: 60,
    },
  },
};

export const PERCENT_KEYS: ReadonlyArray<AssumptionKey> = ["successRate", "firmLossShare", "effectiveness", "falseAlertRate"];
export const INTEGER_KEYS: ReadonlyArray<AssumptionKey> = ["monthlyCalls", "annualAttempts"];

export interface ImpactResult {
  annualCalls: number;
  expectedIncidents: number;
  grossClientLoss: number;
  firmExposurePerIncident: number;
  annualFirmExposure: number;
  lossesAvoided: number;
  detectionCost: number;
  legitimateCalls: number;
  falseAlerts: number;
  falseAlertCost: number;
  totalCost: number;
  netBenefit: number;
  roi: number | null; // null when total cost is zero
  breakEvenPrice: number | null; // null when there are no calls to price
}

export function validateAssumptions(a: ImpactAssumptions): void {
  for (const [key, value] of Object.entries(a) as [AssumptionKey, number][]) {
    if (!Number.isFinite(value) || value < 0) throw new RangeError(`${key} must be a finite, nonnegative number.`);
    if (PERCENT_KEYS.includes(key) && value > 100) throw new RangeError(`${key} must be between 0 and 100.`);
    if (INTEGER_KEYS.includes(key) && !Number.isInteger(value)) throw new RangeError(`${key} must be a whole number.`);
  }
}

/** Illustrative scenario model. Never product pricing, benchmark accuracy or measured effectiveness. */
export function calculateImpact(a: ImpactAssumptions): ImpactResult {
  validateAssumptions(a);
  const annualCalls = a.monthlyCalls * 12;
  const expectedIncidents = a.annualAttempts * (a.successRate / 100);
  const grossClientLoss = expectedIncidents * a.avgTransaction;
  const firmExposurePerIncident = a.avgTransaction * (a.firmLossShare / 100) + a.investigationCost;
  const annualFirmExposure = expectedIncidents * firmExposurePerIncident;
  const lossesAvoided = annualFirmExposure * (a.effectiveness / 100);
  const detectionCost = annualCalls * a.pricePerCheck;
  const legitimateCalls = Math.max(0, annualCalls - a.annualAttempts);
  const falseAlerts = legitimateCalls * (a.falseAlertRate / 100);
  const falseAlertCost = falseAlerts * a.falseAlertCost;
  const totalCost = detectionCost + falseAlertCost + a.operatingCosts;
  const netBenefit = lossesAvoided - totalCost;
  const result: ImpactResult = {
    annualCalls,
    expectedIncidents,
    grossClientLoss,
    firmExposurePerIncident,
    annualFirmExposure,
    lossesAvoided,
    detectionCost,
    legitimateCalls,
    falseAlerts,
    falseAlertCost,
    totalCost,
    netBenefit,
    roi: totalCost > 0 ? (netBenefit / totalCost) * 100 : null,
    breakEvenPrice: annualCalls > 0 ? (lossesAvoided - falseAlertCost - a.operatingCosts) / annualCalls : null,
  };
  for (const v of Object.values(result)) {
    if (v !== null && !Number.isFinite(v)) throw new RangeError("These assumptions are too large to calculate.");
  }
  return result;
}

/** ROI across a range of annual impersonation attempts, for one effectiveness level. */
export function roiSeries(a: ImpactAssumptions, effectiveness: number, attempts: number[]): Array<number | null> {
  return attempts.map((n) => calculateImpact({ ...a, annualAttempts: n, effectiveness }).roi);
}

export function formatINR(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

/** Compact Indian notation: ₹12.5 crore, ₹50 lakh, ₹2.8 lakh, ₹59,990. */
export function formatINRShort(value: number): string {
  const sign = value < 0 ? "−" : "";
  const v = Math.abs(value);
  const trim = (n: number) => n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2).replace(/\.?0+$/, "");
  if (v >= 1e7) return `${sign}₹${trim(v / 1e7)} crore`;
  if (v >= 1e5) return `${sign}₹${trim(v / 1e5)} lakh`;
  return `${sign}${formatINR(v)}`;
}
