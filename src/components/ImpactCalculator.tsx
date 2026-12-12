import { useState } from "react";
import {
  BarChart3,
  CircleHelp,
  IndianRupee,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import {
  calculateImpact,
  DEFAULT_ASSUMPTIONS,
  formatINR,
  type ImpactAssumptions,
} from "../lib/impact";

type AssumptionKey = keyof ImpactAssumptions;
type InputValues = Record<AssumptionKey, string>;

const fields: Array<{
  key: AssumptionKey;
  label: string;
  help: string;
  suffix: string;
  step: number;
  max: number;
}> = [
  {
    key: "monthlyCalls",
    label: "Monthly sensitive calls",
    help: "SIM replacement, eSIM transfer & account recovery",
    suffix: "calls",
    step: 1,
    max: 1_000_000_000,
  },
  {
    key: "incidents",
    label: "Successful fraud incidents / year",
    help: "Relevant incidents without this additional signal",
    suffix: "incidents",
    step: 1,
    max: 1_000_000_000,
  },
  {
    key: "lossPerIncident",
    label: "Estimated loss per incident",
    help: "Illustrative exposure for one successful incident",
    suffix: "₹",
    step: 1,
    max: 1_000_000_000_000,
  },
  {
    key: "effectiveness",
    label: "Incremental prevention effectiveness",
    help: "Assumed reduction beyond existing controls",
    suffix: "%",
    step: 1,
    max: 100,
  },
  {
    key: "pricePerCheck",
    label: "Proposed price per call check",
    help: "Scenario input; not official NeuroCall pricing",
    suffix: "₹",
    step: 0.01,
    max: 1_000_000,
  },
  {
    key: "additionalCosts",
    label: "Additional annual operating costs",
    help: "Training, review & other operating overhead",
    suffix: "₹ / year",
    step: 1,
    max: 1_000_000_000_000,
  },
];

function initialValues(): InputValues {
  return Object.fromEntries(
    Object.entries(DEFAULT_ASSUMPTIONS).map(([key, value]) => [
      key,
      String(value),
    ]),
  ) as InputValues;
}

/** The key makes the global Reset demo button reset edited assumptions as well. */
export function ImpactCalculator({ resetKey }: { resetKey: number }) {
  return <Calculator key={resetKey} />;
}

function Calculator() {
  const [values, setValues] = useState<InputValues>(initialValues);
  const errors: Partial<Record<AssumptionKey, string>> = {};
  const assumptions = {} as ImpactAssumptions;
  for (const field of fields) {
    const raw = values[field.key];
    const value = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(value))
      errors[field.key] = "Enter a number to calculate.";
    else if (value < 0) errors[field.key] = "Use zero or a positive number.";
    else if (value > field.max)
      errors[field.key] = `Enter ${field.max.toLocaleString("en-IN")} or less.`;
    else if (
      (field.key === "monthlyCalls" || field.key === "incidents") &&
      !Number.isInteger(value)
    )
      errors[field.key] = "Enter a whole number.";
    assumptions[field.key] = value;
  }

  const valid = Object.keys(errors).length === 0;
  const impact = valid ? calculateImpact(assumptions) : null;
  const maxBar = impact
    ? Math.max(impact.annualCost, impact.potentialSavings, 1)
    : 1;
  const positive = impact ? impact.netBenefit >= 0 : true;
  const metrics = [
    {
      label: "Annual fraud exposure",
      value: impact ? formatINR(impact.annualExposure) : "—",
      help: "Estimated annual loss",
      icon: IndianRupee,
      className: "impact-metric-exposure",
    },
    {
      label: "Potential losses avoided",
      value: impact ? formatINR(impact.potentialSavings) : "—",
      help: "With assumed prevention",
      icon: ShieldCheck,
      className: "impact-metric-savings",
    },
    {
      label: "Annual implementation cost",
      value: impact ? formatINR(impact.annualCost) : "—",
      help: "Checks + operating costs",
      icon: BarChart3,
      className: "impact-metric-cost",
    },
    {
      label: "Projected ROI",
      value: impact
        ? impact.roi === null
          ? "N/A"
          : `${impact.roi.toFixed(1)}%`
        : "—",
      help:
        impact?.roi === null
          ? "Undefined when cost is ₹0"
          : "Net benefit ÷ annual cost",
      icon: TrendingUp,
      className: "impact-metric-roi",
    },
  ];

  return (
    <section
      id="impact"
      className="impact-section section-shell"
      aria-labelledby="impact-heading"
    >
      <div className="impact-intro">
        <div>
          <p className="eyebrow">
            <BarChart3 size={16} aria-hidden="true" /> The business case
          </p>
          <h2 id="impact-heading" className="section-heading">
            A stronger signal.
            <br />
            <span>A clearer business case.</span>
          </h2>
        </div>
        <p className="impact-intro-copy">
          What could one extra layer of protection be worth? Adjust the
          assumptions to explore your own scenario.
        </p>
      </div>

      <div className="impact-metrics" aria-live="polite" aria-atomic="true">
        {metrics.map(({ label, value, help, icon: Icon, className }) => (
          <div className={`impact-metric ${className}`} key={label}>
            <div className="impact-metric-top">
              <span>{label}</span>
              <Icon size={20} aria-hidden="true" />
            </div>
            <strong className="impact-metric-value">{value}</strong>
            <span className="impact-metric-help">{help}</span>
          </div>
        ))}
      </div>

      <div className="impact-workspace">
        <div className="impact-assumptions">
          <div className="impact-panel-heading">
            <h3>
              <SlidersHorizontal size={18} aria-hidden="true" /> Make it your
              scenario
            </h3>
            <button
              type="button"
              className="impact-reset"
              onClick={() => setValues(initialValues())}
            >
              <RotateCcw size={14} aria-hidden="true" /> Reset assumptions
            </button>
          </div>
          <div className="impact-input-grid">
            {fields.map((field) => (
              <div className="impact-field" key={field.key}>
                <label htmlFor={`impact-${field.key}`}>{field.label}</label>
                <div
                  className={`impact-input-wrap${errors[field.key] ? " is-invalid" : ""}`}
                >
                  <input
                    id={`impact-${field.key}`}
                    name={field.key}
                    type="number"
                    inputMode={field.step === 1 ? "numeric" : "decimal"}
                    min={0}
                    max={field.max}
                    step={field.step}
                    value={values[field.key]}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                    aria-invalid={Boolean(errors[field.key])}
                    aria-describedby={`impact-${field.key}-help${errors[field.key] ? ` impact-${field.key}-error` : ""}`}
                  />
                  <span aria-hidden="true">{field.suffix}</span>
                </div>
                <p
                  id={`impact-${field.key}-help`}
                  className="impact-input-help"
                >
                  {field.help}
                </p>
                {errors[field.key] && (
                  <p
                    id={`impact-${field.key}-error`}
                    className="impact-input-error"
                    role="alert"
                  >
                    {errors[field.key]}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="impact-comparison">
          <div className="impact-panel-heading">
            <h3>Protection, in perspective</h3>
            <span className="impact-annual-tag">Annual view</span>
          </div>
          <div
            className="impact-chart"
            role="img"
            aria-label={
              impact
                ? `Illustrative annual comparison: implementation cost ${formatINR(impact.annualCost)}; potential losses avoided ${formatINR(impact.potentialSavings)}.`
                : "Enter valid assumptions to view the annual comparison."
            }
          >
            <div className="impact-chart-row">
              <div className="impact-chart-label">
                <span>Implementation cost</span>
                <strong>{impact ? formatINR(impact.annualCost) : "—"}</strong>
              </div>
              <div className="impact-bar-track">
                <div
                  className="impact-bar impact-bar-cost"
                  style={{
                    width: `${impact ? (impact.annualCost / maxBar) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
            <div className="impact-chart-row">
              <div className="impact-chart-label">
                <span>Potential losses avoided</span>
                <strong>
                  {impact ? formatINR(impact.potentialSavings) : "—"}
                </strong>
              </div>
              <div className="impact-bar-track">
                <div
                  className="impact-bar impact-bar-savings"
                  style={{
                    width: `${impact ? (impact.potentialSavings / maxBar) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
          <div
            className={`impact-net-benefit ${positive ? "is-positive" : "is-negative"}`}
          >
            <div>
              <span>Potential annual net benefit</span>
              <strong>{impact ? formatINR(impact.netBenefit) : "—"}</strong>
            </div>
            <TrendingUp size={28} aria-hidden="true" />
          </div>
          <p className="impact-break-even">
            {!impact ? (
              "Complete the assumptions to update your scenario."
            ) : !positive ? (
              "At these assumptions, estimated savings do not cover annual costs."
            ) : impact.breakEvenIncidents === null ? (
              "With no assumed avoided loss per incident, break-even cannot be reached."
            ) : impact.annualCost === 0 ? (
              "Annual cost is zero, so percentage ROI is undefined."
            ) : (
              <>
                Break-even at approximately{" "}
                <strong>
                  {impact.breakEvenIncidents.toFixed(2)} relevant incidents per
                  year
                </strong>
                , at your assumed prevention rate.
              </>
            )}
          </p>
          <details className="impact-formulas">
            <summary>
              <CircleHelp size={16} aria-hidden="true" /> How the numbers work
            </summary>
            <ul>
              <li>Annual exposure = incidents × loss per incident</li>
              <li>Potential savings = exposure × prevention effectiveness</li>
              <li>
                Annual cost = monthly calls × 12 × price per check + additional
                costs
              </li>
              <li>Net benefit = potential savings − annual cost</li>
              <li>ROI = net benefit ÷ annual cost × 100</li>
            </ul>
          </details>
        </div>
      </div>
      <p className="impact-disclaimer">
        <CircleHelp size={17} aria-hidden="true" />
        <span>
          All financial figures are illustrative assumptions, not measured
          results or official NeuroCall pricing. Prevention effectiveness is
          hypothetical. Actual outcomes depend on your controls, call volumes
          and fraud patterns.
        </span>
      </p>
    </section>
  );
}
