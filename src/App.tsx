import { useCallback, useEffect, useState } from "react";
import { AudioLines, ExternalLink, RotateCcw, ShieldCheck } from "lucide-react";
import { Overview } from "./components/Overview";
import { ExperienceLab } from "./components/ExperienceLab";
import { AudioLab } from "./components/AudioLab";
import { ImpactCalculator } from "./components/ImpactCalculator";
import type { ScenarioId } from "./lib/scenarios";

export type View = "overview" | "experience" | "audio" | "impact";
const VIEWS: Array<{ id: View; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "experience", label: "Experience Lab" },
  { id: "audio", label: "Audio Lab" },
  { id: "impact", label: "Business Impact" },
];
const pilotUrl = "https://neuraldefend.com/platform/neurocall";

function viewFromHash(): View {
  const h = window.location.hash.replace("#", "");
  return (VIEWS.find((v) => v.id === h)?.id ?? "overview") as View;
}

function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const [resetKey, setResetKey] = useState(0);
  const [audioSample, setAudioSample] = useState<{ id: ScenarioId; n: number } | null>(null);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((v: View) => {
    if (window.location.hash !== `#${v}`) window.history.pushState(null, "", `#${v}`);
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);

  const reset = () => {
    setResetKey((k) => k + 1);
    setAudioSample(null);
    go("overview");
  };

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <button className="brand" onClick={() => go("overview")} aria-label="CloneTrap overview">
            <span className="brand-symbol">
              <AudioLines size={22} strokeWidth={2.5} />
            </span>
            <span className="brand-text">
              CloneTrap<span className="brand-dot">.</span>
              <small>The NeuroCall Experience Lab</small>
            </span>
          </button>
          <nav className="main-nav" aria-label="Views">
            {VIEWS.map((v) => (
              <button key={v.id} className={view === v.id ? "active" : ""} aria-current={view === v.id ? "page" : undefined} onClick={() => go(v.id)}>
                {v.label}
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <button className="reset-button" onClick={reset} aria-label="Reset demo">
              <RotateCcw size={15} /> <span>Reset demo</span>
            </button>
            <a className="button gold small" href={pilotUrl} target="_blank" rel="noopener noreferrer">
              Request pilot <ExternalLink size={14} />
            </a>
          </div>
        </div>
      </header>

      <main id="main" key={resetKey}>
        <div className="shell">
          {/* Labs stay mounted so a running case or loaded clip survives switching views. */}
          <div hidden={view !== "overview"}>
            <Overview go={go} />
          </div>
          <div hidden={view !== "experience"}>
            <ExperienceLab
              active={view === "experience"}
              onOpenAudioLab={(id) => {
                setAudioSample((cur) => ({ id, n: (cur?.n ?? 0) + 1 }));
                go("audio");
              }}
            />
          </div>
          <div hidden={view !== "audio"}>
            <AudioLab key={audioSample?.n ?? 0} initialSample={audioSample?.id ?? null} active={view === "audio"} />
          </div>
          <div hidden={view !== "impact"}>
            <ImpactCalculator />
          </div>
        </div>

        <section className="pilot shell" aria-labelledby="pilot-title">
          <div className="pilot-card">
            <ShieldCheck size={44} strokeWidth={1.4} />
            <div>
              <p className="eyebrow">From demo to due diligence</p>
              <h2 id="pilot-title">Put the signal to the test on your own desk.</h2>
              <p>Explore how NeuroCall could sit alongside your call-back and approval controls. Start a conversation with Neural Defend.</p>
            </div>
            <a className="button gold" href={pilotUrl} target="_blank" rel="noopener noreferrer">
              Request a NeuroCall pilot <ExternalLink size={16} />
            </a>
          </div>
        </section>
      </main>

      <footer className="site-footer shell">
        <p>
          <strong>CloneTrap</strong> · an independent hackathon prototype, not an official Neural Defend product.
        </p>
        <p>Fictional clients · simulated NeuroCall signals · Audio Lab analysis by an open-source model running in your browser · illustrative economics.</p>
      </footer>
    </>
  );
}

export default App;
