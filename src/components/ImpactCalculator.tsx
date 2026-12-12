import { useMemo, useState, type PointerEvent } from "react";
import { CircleHelp, RotateCcw, SlidersHorizontal, TrendingDown, TrendingUp } from "lucide-react";
import {
  calculateImpact,
  DEFAULT_ASSUMPTIONS,
  formatINR,
  formatINRShort,
  INTEGER_KEYS,
  PRESETS,
  roiSeries,
  type AssumptionKey,
  type ImpactAssumptions,
  type PresetId,
} from "../lib/impact";

type Values = Record<AssumptionKey, string>;
interface Field {
  key: AssumptionKey;
  label: string;
  help: string;
  unit: "₹" | "%" | "calls" | "attempts";
  sliderMax: number;
  step: number;
  inputMax: number;
}

const groups: Array<{ title: string; fields: Field[] }> = [
  {
    title: "Exposure",
    fields: [
      { key: "monthlyCalls", label: "Sensitive client calls / month", help: "Calls involving instructions or account changes", unit: "calls", sliderMax: 20_000, step: 100, inputMax: 10_000_000 },
      { key: "avgTransaction", label: "Average high-risk transaction", help: "Typical value of a targeted instruction", unit: "₹", sliderMax: 50_000_000, step: 100_000, inputMax: 1e12 },
      { key: "annualAttempts", label: "Impersonation attempts / year", help: "Relevant voice-impersonation attempts", unit: "attempts", sliderMax: 50, step: 1, inputMax: 100_000 },
      { key: "successRate", label: "Success rate under existing controls", help: "Share of attempts that get through today", unit: "%", sliderMax: 100, step: 1, inputMax: 100 },
    ],
  },
  {
    title: "Firm's share",
    fields: [
      { key: "firmLossShare", label: "Share of loss borne by the firm", help: "Compensation or liability the firm absorbs", unit: "%", sliderMax: 100, step: 1, inputMax: 100 },
      { key: "investigationCost", label: "Investigation & recovery / incident", help: "Internal and external response costs", unit: "₹", sliderMax: 1_000_000, step: 5_000, inputMax: 1e11 },
    ],
  },
  {
    title: "NeuroCall scenario",
    fields: [
      { key: "effectiveness", label: "Incremental prevention effectiveness", help: "Extra prevention beyond existing controls. Not a detection accuracy figure", unit: "%", sliderMax: 100, step: 1, inputMax: 100 },
      { key: "pricePerCheck", label: "Proposed price per check", help: "Scenario input, not official pricing", unit: "₹", sliderMax: 50, step: 0.5, inputMax: 1e6 },
      { key: "operatingCosts", label: "Implementation & operating / year", help: "Integration, training, review", unit: "₹", sliderMax: 2_000_000, step: 10_000, inputMax: 1e11 },
      { key: "falseAlertRate", label: "False-alert rate on legitimate calls", help: "Share of genuine calls flagged", unit: "%", sliderMax: 20, step: 0.1, inputMax: 100 },
      { key: "falseAlertCost", label: "Extra verification cost / false alert", help: "Staff time for a call-back", unit: "₹", sliderMax: 5_000, step: 50, inputMax: 1e8 },
    ],
  },
];
const allFields = groups.flatMap((g) => g.fields);

const toValues = (a: ImpactAssumptions): Values =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, String(v)])) as Values;

export function ImpactCalculator() {
  const [values, setValues] = useState<Values>(() => toValues(DEFAULT_ASSUMPTIONS));

  const errors: Partial<Record<AssumptionKey, string>> = {};
  const parsed = {} as ImpactAssumptions;
  for (const f of allFields) {
    const raw = values[f.key];
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) errors[f.key] = "Enter a number.";
    else if (n < 0) errors[f.key] = "Use zero or more.";
    else if (n > f.inputMax) errors[f.key] = `Maximum ${f.inputMax.toLocaleString("en-IN")}.`;
    else if (INTEGER_KEYS.includes(f.key) && !Number.isInteger(n)) errors[f.key] = "Use a whole number.";
    parsed[f.key] = n;
  }
  const valid = Object.keys(errors).length === 0;
  let r: ReturnType<typeof calculateImpact> | null = null;
  let calcError: string | null = null;
  if (valid) {
    try {
      r = calculateImpact(parsed);
    } catch (e) {
      calcError = (e as Error).message;
    }
  }
  const activePreset = (Object.keys(PRESETS) as PresetId[]).find((id) =>
    allFields.every((f) => Number(values[f.key]) === PRESETS[id].values[f.key]),
  );
  const set = (key: AssumptionKey, v: string) => setValues((cur) => ({ ...cur, [key]: v }));
  const positive = r ? r.netBenefit >= 0 : true;

  return (
    <section className="view impact" aria-labelledby="impact-title">
      <div className="view-head">
        <div>
          <p className="eyebrow">Business Impact</p>
          <h1 id="impact-title">What is one more signal worth?</h1>
          <p className="lede">
            Separate what a client could lose from what the firm itself carries, then test whether a voice-authenticity check pays for its
            own cost and its false alerts.
          </p>
        </div>
        <div className="presets" role="group" aria-label="Scenario presets">
          {(Object.keys(PRESETS) as PresetId[]).map((id) => (
            <button key={id} className={activePreset === id ? "active" : ""} aria-pressed={activePreset === id} onClick={() => setValues(toValues(PRESETS[id].values))}>
              {PRESETS[id].label}
            </button>
          ))}
        </div>
      </div>

      <div className="impact-grid">
        <div className="panel assumptions">
          <div className="panel-title">
            <h2>
              <SlidersHorizontal size={17} /> Assumptions
            </h2>
            <button className="link-button" onClick={() => setValues(toValues(DEFAULT_ASSUMPTIONS))}>
              <RotateCcw size={14} /> Base case
            </button>
          </div>
          {groups.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              {g.fields.map((f) => {
                const n = Number(values[f.key]);
                return (
                  <div className={`assumption ${errors[f.key] ? "invalid" : ""}`} key={f.key}>
                    <div className="assumption-top">
                      <label htmlFor={`in-${f.key}`}>{f.label}</label>
                      <div className="num">
                        {f.unit === "₹" && <span>₹</span>}
                        <input
                          id={`in-${f.key}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={f.inputMax}
                          step={f.step}
                          value={values[f.key]}
                          onChange={(e) => set(f.key, e.target.value)}
                          aria-invalid={!!errors[f.key]}
                          aria-describedby={`help-${f.key}`}
                        />
                        {f.unit === "%" && <span>%</span>}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={f.sliderMax}
                      step={f.step}
                      value={Number.isFinite(n) ? Math.min(n, f.sliderMax) : 0}
                      onChange={(e) => set(f.key, e.target.value)}
                      aria-label={`${f.label} slider`}
                    />
                    <p id={`help-${f.key}`} className="help">
                      {errors[f.key] ?? (f.unit === "₹" && Number.isFinite(n) && n >= 100_000 ? `${formatINRShort(n)} · ${f.help}` : f.help)}
                    </p>
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>

        <div className="impact-results">
          <div className={`panel headline ${positive ? "pos" : "neg"}`} aria-live="polite">
            <div>
              <span className="panel-label">Net annual benefit to the firm</span>
              <strong className="hero-num">{r ? formatINR(r.netBenefit) : "—"}</strong>
              <span className="sub">
                {!r
                  ? calcError ?? "Fix the highlighted inputs."
                  : r.roi === null
                    ? "ROI undefined: total annual cost is ₹0."
                    : `Projected ROI ${r.roi.toFixed(1)}%`}
              </span>
            </div>
            {positive ? <TrendingUp size={34} /> : <TrendingDown size={34} />}
          </div>
          {r && !positive && (
            <p className="warning-line">
              Economically unviable at these assumptions: costs exceed the firm's avoided losses by {formatINR(-r.netBenefit)} a year.
            </p>
          )}

          {r && (
            <div className="panel ledger">
              <div className="ledger-section">
                <span className="panel-label">Exposure</span>
                <Row label="Potential client transaction exposure" help={`${fmt(r.expectedIncidents)} expected successful incidents × ${formatINRShort(parsed.avgTransaction)}`} value={r.grossClientLoss} muted />
                <Row label="Annual institutional financial exposure" help={`${fmt(r.expectedIncidents)} × ${formatINRShort(r.firmExposurePerIncident)} firm exposure per incident`} value={r.annualFirmExposure} />
                <Row label="Estimated losses avoided" help={`Firm exposure × ${parsed.effectiveness}% incremental prevention`} value={r.lossesAvoided} tone="good" />
              </div>
              <div className="ledger-section">
                <span className="panel-label">Cost</span>
                <Row label="Annual NeuroCall cost" help={`${r.annualCalls.toLocaleString("en-IN")} checks × ${formatINR(parsed.pricePerCheck, 2)}`} value={r.detectionCost} />
                <Row label="False-alert handling cost" help={`${fmt(r.falseAlerts)} false alerts × ${formatINR(parsed.falseAlertCost)}`} value={r.falseAlertCost} />
                <Row label="Implementation & operating" help="Additional annual costs" value={parsed.operatingCosts} />
                <Row label="Total annual cost" value={r.totalCost} strong />
              </div>
              <div className="ledger-section result">
                <Row label="Net annual benefit" value={r.netBenefit} strong tone={positive ? "good" : "bad"} />
                <div className="ledger-row">
                  <span>Projected ROI</span>
                  <strong className={r.roi !== null && r.roi < 0 ? "bad" : ""}>{r.roi === null ? "N/A" : `${r.roi.toFixed(1)}%`}</strong>
                </div>
                <div className="ledger-row">
                  <span>
                    Break-even price per check
                    <small>Highest price at which avoided losses still cover costs</small>
                  </span>
                  <strong className={r.breakEvenPrice !== null && r.breakEvenPrice <= 0 ? "bad" : ""}>
                    {r.breakEvenPrice === null
                      ? "N/A (no calls)"
                      : r.breakEvenPrice <= 0
                        ? "Not viable at any price"
                        : formatINR(r.breakEvenPrice, 2)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {r && <Sensitivity a={parsed} />}

          <details className="panel formulas">
            <summary>
              <CircleHelp size={16} /> How the numbers work
            </summary>
            <ul>
              <li>Expected successful incidents = attempts × success rate under existing controls</li>
              <li>Client exposure = incidents × average transaction (the client's potential loss)</li>
              <li>Firm exposure per incident = transaction × firm loss share + investigation & recovery</li>
              <li>Losses avoided = annual firm exposure × incremental prevention effectiveness</li>
              <li>False-alert cost = (annual calls − attempts) × false-alert rate × verification cost</li>
              <li>Total cost = checks × price + false-alert cost + operating costs</li>
              <li>ROI = net benefit ÷ total cost × 100</li>
              <li>Break-even price = (losses avoided − false-alert cost − operating costs) ÷ annual calls</li>
            </ul>
          </details>
        </div>
      </div>
      <p className="footnote">
        <CircleHelp size={15} /> Every figure is an illustrative modelling assumption, not a measured industry statistic or official NeuroCall
        pricing. Prevention effectiveness is hypothetical and is not derived from any detection confidence or benchmark accuracy.
      </p>
    </section>
  );
}

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

function Row({ label, help, value, strong, muted, tone }: { label: string; help?: string; value: number; strong?: boolean; muted?: boolean; tone?: "good" | "bad" }) {
  return (
    <div className={`ledger-row ${strong ? "strong" : ""} ${muted ? "muted" : ""}`}>
      <span>
        {label}
        {help && <small>{help}</small>}
      </span>
      <strong className={tone ?? ""}>{formatINR(value)}</strong>
    </div>
  );
}

/* ---------- ROI sensitivity: attempts × effectiveness ---------- */

const SERIES = [
  { eff: 25, color: "#2F9E80" },
  { eff: 50, color: "#3D6CC0" },
  { eff: 75, color: "#8A5CC2" },
];
const YOURS = "#B07F0B";

function niceStep(range: number) {
  const raw = range / 5;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
}

function Sensitivity({ a }: { a: ImpactAssumptions }) {
  const [hover, setHover] = useState<number | null>(null);
  const xMax = Math.max(20, Math.ceil((a.annualAttempts * 2) / 5) * 5);
  const xs = useMemo(() => Array.from({ length: xMax + 1 }, (_, i) => i), [xMax]);
  const custom = !SERIES.some((s) => s.eff === a.effectiveness);
  const lines = useMemo(() => {
    const base = SERIES.map((s) => ({ ...s, label: `${s.eff}%`, yours: s.eff === a.effectiveness, ys: roiSeries(a, s.eff, xs) }));
    if (custom) base.push({ eff: a.effectiveness, color: YOURS, label: `${a.effectiveness}% (yours)`, yours: true, ys: roiSeries(a, a.effectiveness, xs) });
    return base;
  }, [a, xs, custom]);

  const all = lines.flatMap((l) => l.ys.filter((y): y is number => y !== null));
  if (!all.length) return <div className="panel"><p className="hint">ROI is undefined when total cost is ₹0, so there is nothing to chart.</p></div>;
  const rawMin = Math.min(0, ...all);
  const rawMax = Math.max(0, ...all);
  const step = niceStep(rawMax - rawMin);
  const yMin = Math.floor(rawMin / step) * step;
  const yMax = Math.ceil(rawMax / step) * step || step;
  const W = 640, H = 300, L = 56, R = 92, T = 16, B = 40;
  const x = (v: number) => L + (v / xMax) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(v);
  const xTicks = xs.filter((v) => v % (xMax <= 20 ? 5 : 10) === 0);
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const v = Math.round(((px - L) / (W - L - R)) * xMax);
    setHover(v >= 0 && v <= xMax ? v : null);
  };
  const yoursLine = lines.find((l) => l.yours)!;
  const yoursY = yoursLine.ys[Math.min(a.annualAttempts, xMax)];
  // Spread end labels so they never collide.
  const ends = lines
    .map((l) => ({ l, y: y(l.ys[xMax] ?? 0) }))
    .sort((p, q) => p.y - q.y)
    .reduce<Array<{ l: (typeof lines)[number]; y: number }>>((acc, cur) => {
      const prev = acc[acc.length - 1];
      acc.push({ ...cur, y: prev && cur.y - prev.y < 14 ? prev.y + 14 : cur.y });
      return acc;
    }, []);

  return (
    <div className="panel sensitivity">
      <div className="panel-title">
        <h2>ROI sensitivity</h2>
        <span className="hint">Annual attempts × incremental prevention effectiveness</span>
      </div>
      <div className="legend">
        {lines.map((l) => (
          <span key={l.label}>
            <i style={{ background: l.color }} /> {l.label} effectiveness
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`Line chart of projected ROI against annual impersonation attempts from 0 to ${xMax}, for ${lines.map((l) => l.label).join(", ")} effectiveness. Your current point: ${a.annualAttempts} attempts, ROI ${yoursY === null ? "undefined" : `${yoursY.toFixed(0)}%`}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t === 0 ? "zero" : "grid"} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {t.toLocaleString("en-IN")}%
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - B + 18} textAnchor="middle" className="tick">
            {t}
          </text>
        ))}
        <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="axis-title">
          Impersonation attempts per year
        </text>
        {lines.map((l) => (
          <polyline
            key={l.label}
            fill="none"
            stroke={l.color}
            strokeWidth={l.yours ? 3 : 2}
            strokeLinejoin="round"
            points={l.ys.map((v, i) => (v === null ? "" : `${x(xs[i])},${y(v)}`)).join(" ")}
          />
        ))}
        {ends.map(({ l, y: ly }) => (
          <text key={l.label} x={W - R + 8} y={ly + 4} className="end-label">
            {l.label}
          </text>
        ))}
        {a.annualAttempts <= xMax && yoursY !== null && (
          <g>
            <circle cx={x(a.annualAttempts)} cy={y(yoursY)} r={6} fill={yoursLine.color} stroke="#F7F6EE" strokeWidth={2} />
            <text x={x(a.annualAttempts)} y={y(yoursY) - 12} textAnchor="middle" className="you">
              You
            </text>
          </g>
        )}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cross" />
            {lines.map((l) => {
              const v = l.ys[hover];
              return v === null ? null : <circle key={l.label} cx={x(hover)} cy={y(v)} r={4} fill={l.color} stroke="#F7F6EE" strokeWidth={2} />;
            })}
          </g>
        )}
      </svg>
      <div className="tooltip-line" aria-live="off">
        {hover !== null ? (
          <>
            <strong>{hover} attempts/yr:</strong>{" "}
            {lines.map((l) => `${l.label} → ${l.ys[hover] === null ? "N/A" : `${l.ys[hover]!.toFixed(0)}%`}`).join(" · ")}
          </>
        ) : (
          "Hover the chart to compare ROI at each attempt level. Below the 0% line, the check costs more than it saves."
        )}
      </div>
      <details className="table-view">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th>Attempts / yr</th>
              {lines.map((l) => (
                <th key={l.label}>{l.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xs.filter((v) => v % 5 === 0 || v === a.annualAttempts).map((v) => (
              <tr key={v}>
                <td>{v}</td>
                {lines.map((l) => (
                  <td key={l.label}>{l.ys[v] === null ? "N/A" : `${l.ys[v]!.toFixed(1)}%`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
