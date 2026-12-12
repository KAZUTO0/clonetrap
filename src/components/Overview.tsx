import { ArrowRight, AudioLines, BarChart3, Fingerprint, Headphones, Landmark, Lock, PhoneCall, ShieldCheck, Users, UserCheck } from "lucide-react";
import type { View } from "../App";

const heroBars = [18, 30, 22, 48, 64, 40, 72, 90, 58, 34, 50, 82, 96, 70, 44, 28, 54, 76, 62, 38, 24, 46, 68, 88, 74, 52, 30, 20, 36, 58, 80, 66, 42, 26, 16, 32];

export function Overview({ go }: { go: (v: View) => void }) {
  return (
    <section className="view overview" aria-labelledby="hero-title">
      <div className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <Landmark size={15} /> Wealth management & private banking
          </p>
          <h1 id="hero-title">
            You know your client's voice.
            <br />
            <span className="gold-line">But is it really your client?</span>
          </h1>
          <p className="hero-sub">Protect high-value financial relationships in the age of AI-generated voices.</p>
          <p className="hero-detail">
            NeuroCall is designed to flag possible AI-generated voices during sensitive client calls, giving relationship managers a moment
            to pause and verify independently before they act.
          </p>
          <div className="hero-actions">
            <button className="button primary" onClick={() => go("experience")}>
              <Headphones size={18} /> Enter the Experience Lab
            </button>
            <button className="button gold" onClick={() => go("audio")}>
              <AudioLines size={18} /> Test your own audio
            </button>
          </div>
          <p className="hero-note">Three-minute demo · fictional clients · no real transactions</p>
        </div>

        <div className="hero-card" aria-hidden="true">
          <div className="hc-top">
            <span>
              <span className="dot" /> Inbound · unregistered number
            </span>
            <span>00:14</span>
          </div>
          <div className="hc-client">
            <span className="avatar">AM</span>
            <div>
              <strong>Arjun Mehta</strong>
              <small>HNI · portfolio ₹12.5 crore · fictional</small>
            </div>
          </div>
          <div className="hc-bars">
            {heroBars.map((h, i) => (
              <span key={i} style={{ height: `${h}%` }} />
            ))}
          </div>
          <div className="hc-request">
            <small>Instruction</small>
            <strong>Transfer ₹50,00,000 to a new beneficiary</strong>
          </div>
          <div className="hc-alert">
            <Fingerprint size={18} />
            <span>
              <strong>Voice authenticity: unverified</strong>
              <small>Security answers correct. Is that enough?</small>
            </span>
          </div>
        </div>
      </div>

      <div className="problem">
        <h2>Why a familiar voice no longer proves identity</h2>
        <ol className="problem-steps">
          <li>
            <span>01</span>
            <strong>Clients still instruct by phone.</strong>
            <p>Redemptions, transfers and account changes often begin with a call to a trusted relationship manager.</p>
          </li>
          <li>
            <span>02</span>
            <strong>Voices can now be generated.</strong>
            <p>Speech synthesis and voice conversion can imitate a known client using publicly available recordings.</p>
          </li>
          <li>
            <span>03</span>
            <strong>Knowledge isn't identity.</strong>
            <p>Correct answers plus a familiar voice can push a fraudulent instruction past a busy desk.</p>
          </li>
        </ol>
      </div>

      <div className="fits">
        <div className="fits-copy">
          <h2>Where NeuroCall fits</h2>
          <p>
            An added signal, never an authorisation. It sits beside the controls a private bank already runs, and it is most useful when it
            gives an RM a reason to slow down.
          </p>
        </div>
        <div className="stack">
          <div className="layer existing">
            <span className="layer-label">Existing controls</span>
            <ul>
              <li>
                <Lock size={14} /> Security questions
              </li>
              <li>
                <PhoneCall size={14} /> Registered-number call-back
              </li>
              <li>
                <Users size={14} /> Maker-checker approval
              </li>
              <li>
                <ShieldCheck size={14} /> Beneficiary cooling period
              </li>
            </ul>
          </div>
          <div className="layer signal">
            <span className="layer-label">+ NeuroCall</span>
            <p>Voice-authenticity signal during the call</p>
          </div>
          <div className="layer decision">
            <UserCheck size={18} />
            <p>
              <strong>RM decision:</strong> continue, pause and verify, or escalate
            </p>
          </div>
        </div>
      </div>

      <div className="audience">
        <div>
          <span className="panel-label">Built for buyers</span>
          <p>Head of Wealth Management Risk · Chief Risk Officer · CISO</p>
        </div>
        <div>
          <span className="panel-label">Used by</span>
          <p>Relationship managers · private bankers · financial advisers · client-service teams</p>
        </div>
      </div>

      <div className="doors">
        <button className="door" onClick={() => go("experience")}>
          <span className="door-num">1</span>
          <Headphones size={22} />
          <strong>Experience Lab</strong>
          <p>Three fictional client calls. Judge the voice, choose an action, then replay it with NeuroCall.</p>
          <span className="door-go">
            Start <ArrowRight size={15} />
          </span>
        </button>
        <button className="door featured" onClick={() => go("audio")}>
          <span className="door-num">2</span>
          <AudioLines size={22} />
          <strong>Audio Lab</strong>
          <p>Upload a file or record your voice and analyse it with a real open-source detector, right in your browser.</p>
          <span className="door-go">
            Open <ArrowRight size={15} />
          </span>
        </button>
        <button className="door" onClick={() => go("impact")}>
          <span className="door-num">3</span>
          <BarChart3 size={22} />
          <strong>Business Impact</strong>
          <p>Model firm exposure, false-alert costs and break-even pricing for your book.</p>
          <span className="door-go">
            Calculate <ArrowRight size={15} />
          </span>
        </button>
      </div>
    </section>
  );
}
