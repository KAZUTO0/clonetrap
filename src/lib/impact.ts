export interface ImpactAssumptions {
  monthlyCalls: number;
  incidents: number;
  lossPerIncident: number;
  effectiveness: number;
  pricePerCheck: number;
  additionalCosts: number;
}

export const DEFAULT_ASSUMPTIONS: Readonly<ImpactAssumptions> = Object.freeze({
  monthlyCalls: 10_000,
  incidents: 3,
  lossPerIncident: 217_284,
  effectiveness: 50,
  pricePerCheck: 0.75,
  additionalCosts: 60_000,
});

export interface ImpactResult {
  annualExposure: number;
  potentialSavings: number;
  annualCost: number;
  netBenefit: number;
  roi: number | null;
  breakEvenIncidents: number | null;
  breakEvenEffectiveness: number | null;
}

/** Financial scenarios only; never product pricing or measured effectiveness. */
export function calculateImpact(assumptions: ImpactAssumptions): ImpactResult {
  for (const [name, value] of Object.entries(assumptions)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`${name} must be a finite, nonnegative number.`);
    }
  }
  if (assumptions.effectiveness > 100) {
    throw new RangeError("Prevention effectiveness must be between 0 and 100.");
  }
  if (
    !Number.isInteger(assumptions.monthlyCalls) ||
    !Number.isInteger(assumptions.incidents)
  ) {
    throw new RangeError("Calls and incidents must be whole numbers.");
  }

  const annualExposure = assumptions.incidents * assumptions.lossPerIncident;
  const potentialSavings = annualExposure * (assumptions.effectiveness / 100);
  const annualCost =
    assumptions.monthlyCalls * 12 * assumptions.pricePerCheck +
    assumptions.additionalCosts;
  const netBenefit = potentialSavings - annualCost;
  if (
    ![annualExposure, potentialSavings, annualCost, netBenefit].every(
      Number.isFinite,
    )
  ) {
    throw new RangeError("These assumptions are too large to calculate.");
  }
  const preventedLossPerIncident =
    assumptions.lossPerIncident * (assumptions.effectiveness / 100);

  return {
    annualExposure,
    potentialSavings,
    annualCost,
    netBenefit,
    roi: annualCost > 0 ? (netBenefit / annualCost) * 100 : null,
    breakEvenIncidents:
      annualCost === 0
        ? 0
        : preventedLossPerIncident > 0
          ? annualCost / preventedLossPerIncident
          : null,
    breakEvenEffectiveness:
      annualExposure > 0 ? (annualCost / annualExposure) * 100 : null,
  };
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(value);
}
