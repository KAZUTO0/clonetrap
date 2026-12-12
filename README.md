# CloneTrap — The NeuroCall Experience Lab

An interactive B2B sales prototype for **wealth management firms and private banks**. Relationship managers hear fictional client calls, judge the voice themselves, see how a NeuroCall authenticity signal could change their next step, test their own audio and model the commercial case.

**Live demo:** [kazuto0.github.io/clonetrap](https://kazuto0.github.io/clonetrap/)

> **This is an independent demonstration, not an official Neural Defend product.** All clients, portfolios and transactions are fictional. NeuroCall signals in the Experience Lab are scripted. The Audio Lab's analysis comes from an open-source research model (AASIST), which is **not** NeuroCall's detection engine. No transaction is ever executed.

**Value proposition:** we help wealth management firms identify possible AI-generated voices during sensitive client interactions, giving employees an opportunity to pause and independently verify before taking action.

- **Buyers:** Head of Wealth Management Risk, Chief Risk Officer, CISO
- **Users:** relationship managers, private bankers, financial advisers, client-service teams

## The four views

| View | What it does |
| --- | --- |
| **Overview** | Problem, where NeuroCall fits beside existing controls, and entry points into the demo. |
| **Experience Lab** | A relationship-manager workspace with three fictional scenarios. Listen, give your own voice assessment, choose an action, see the reveal, then replay with a simulated NeuroCall signal and work the case. |
| **Audio Lab** | Pick a demo sample, upload a file (drag and drop) or record your voice. Real waveform, playback and seeking, file details, and real analysis by an open-source detector running in the browser (or an optional local server). |
| **Business Impact** | Wealth-management ROI model with sliders, presets, a cost ledger, break-even price and an ROI sensitivity chart. |

The header holds the view switcher, a persistent **Reset demo** button and the **Request pilot** call to action. Each view also ends with a pilot CTA.

## Run locally

Use Node.js **22.12 or newer**.

```sh
npm ci
npm run dev        # http://127.0.0.1:5173
npm test           # Vitest: ROI model, case workflow, audio helpers, detector response parsing
npm run build      # type-check and build to dist/
```

The front end runs on its own, including real audio analysis in the browser. If WebAssembly is unavailable, the Audio Lab still plays, records and visualises audio, and says plainly that analysis is unavailable.

## Three-minute demo script

1. **Overview** (20 s): headline, the "Where NeuroCall fits" stack.
2. **Experience Lab, Scenario A — Arjun Mehta** (90 s): play the call, choose *Human* or *Uncertain*, pick *Continue standard verification*, then read the reveal (synthetic). Select **Enable NeuroCall & replay**. At 0:04 the alert **Potential voice manipulation detected** appears. Place the request on hold, mark verification completed, resolve. Point to the timeline and the before/after comparison.
3. Optionally switch to **Scenario B — Vikram Shah** to show a genuine voice: the signal is clear, yet the case still can't be resolved until verification is done.
4. **Audio Lab** (40 s): record a few seconds of your own voice, tick the consent box and select **Analyse audio**. Open the Audio Lab once before presenting so the model is already downloaded.
5. **Business Impact** (30 s): switch **Conservative → Base case → High risk**; show the negative-ROI state and the break-even price.

## Experience Lab scenarios

| | Client | Portfolio | Request | Demo audio | Known label |
| --- | --- | --- | --- | --- | --- |
| A | Arjun Mehta, HNI, 9 yrs | ₹12.5 crore | ₹50 lakh to a new third-party beneficiary | Synthetic speech generated with eSpeak NG, band-limited | Synthetic |
| B | Vikram Shah, 14 yrs | ₹8.2 crore | ₹15 lakh liquid-fund redemption to own account | Genuine human read speech (LibriSpeech) | Human |
| C | Rohan Kapoor, 6 yrs | ₹5.6 crore | Change registered email and mobile | Genuine human read speech, heavily degraded | Inconclusive |

The flow is a small reducer (`src/lib/caseFlow.ts`):

1. Play the call. The assessment can't be submitted until audio has played.
2. Submit your own judgement: Human, Synthetic or Uncertain. The known label stays hidden.
3. Choose **Continue standard verification**, **Pause and independently verify** or **Escalate to the fraud-risk team**. The reveal shows the known label, feedback on your judgement and a scenario-specific consequence of your choice.
4. **Enable NeuroCall & replay.** The same audio replays and a scripted signal appears at a scenario-specific time.
5. Case actions: mark verification completed, refer to fraud-risk, place on hold, resolve. Every action is timestamped in the incident timeline, and the case outcome depends on the scenario and the actions taken.

**A genuine-sounding voice never authorises anything.** Resolution is blocked until independent verification or a fraud-risk referral, in every scenario.

For B and C the audio is a voice-only stand-in (a read-speech recording), so the panel shows call notes instead of live captions.

## Audio Lab and detection engine

### What was checked

- **NeuroCall:** the project has no NeuroCall integration and no Neural Defend API credentials. No public, documented NeuroCall endpoint was available to connect to, so nothing in this app calls NeuroCall.
- **Open-source alternative:** [AASIST](https://github.com/clovaai/aasist) (Jung et al., ICASSP 2022), from NAVER Clova:
  - **Licence:** MIT. The licence is copied to `detector/LICENSE-AASIST`.
  - **Weights:** the official pretrained `AASIST.pth`, bundled in `detector/weights/` (1.2 MB, SHA-256 `51d2d9cf…a1c0`, from upstream commit `a04c986`).
  - **Input:** raw 16 kHz mono waveform in 64,600-sample (~4 s) windows. Shorter audio is repeat-padded exactly as in the official `data_utils.pad`.
  - **Output:** two logits, where index 1 = bona fide (genuine) and index 0 = spoof, matching the label mapping and scoring in the official `main.py`.
  - **Training data:** ASVspoof 2019 Logical Access (studio-quality English TTS and voice-conversion attacks from 2019).

The model architecture (`detector/aasist_model.py`) is copied unmodified from upstream. Nothing was trained.

### Two ways to run it

**1. In the browser (default, nothing to install).** The official weights are exported to ONNX (`public/models/aasist.onnx`, 1.5 MB) and run with [ONNX Runtime Web](https://onnxruntime.ai/) (MIT) in a Web Worker. The first analysis downloads the model and the WebAssembly runtime (up to 17 MB, about 5 MB compressed); after that, audio is analysed on the device and **never uploaded**. This is what the live GitHub Pages site uses. A 15-second clip takes roughly 8–10 s on a laptop (single-threaded, because GitHub Pages can't enable cross-origin isolation).

To regenerate the ONNX file from the PyTorch weights:

```sh
pip install -r detector/requirements.txt onnx onnxruntime
python detector/export_onnx.py      # checks ONNX Runtime against PyTorch (max |Δlogit| < 1e-6)
```

The browser engine (`src/lib/aasist.ts`, `src/lib/detector.worker.ts`) reproduces the server's windowing, silence check, softmax and thresholds line for line. On the demo clips it returns the same scores as PyTorch (1.000 / 0.177 / 0.892).

**2. Local Python server (optional, faster).** Useful for longer runs or if WebAssembly is unavailable:

```sh
python3 -m venv .venv && source .venv/bin/activate
pip install -r detector/requirements.txt     # torch + numpy
python detector/server.py                    # http://127.0.0.1:8787
```

In the Audio Lab, choose **Local server**, keep `http://127.0.0.1:8787` and select **Connect**. Setting `VITE_DETECTOR_URL` at build time (see `.env.example`) makes the server the default. In this mode audio is sent to that server; it processes the audio in memory and never writes it to disk.

Optional server environment variables:

- `CLONETRAP_DETECTOR_HOST` (default `127.0.0.1`)
- `CLONETRAP_DETECTOR_PORT` (default `8787`)
- `CLONETRAP_ALLOWED_ORIGINS`: a comma-separated CORS allow-list, default `*`. Set it, for example to `https://kazuto0.github.io`, if you expose the service beyond localhost.

### Server API

- `GET /health` returns `{status, engine, limits}`.
- `POST /analyze` takes a 16-bit PCM WAV body (the browser converts any decodable format to 16 kHz mono WAV first) and returns `verdict`, `spoof_probability`, the per-window scores, `bonafide_score` (the official AASIST countermeasure score), the thresholds, the audio duration, the audible seconds and `processing_ms`. The in-browser engine returns the same shape, and one strict parser validates both.

### How results are interpreted

- `spoof_probability` is the mean softmax "spoof" output across windows. It is **uncalibrated**: not a probability of fraud.
- **Potential synthetic speech:** mean ≥ 0.70 and at least 60% of windows above 0.5.
- **Human-like / no elevated signal:** mean ≤ 0.30 and at most 40% of windows above 0.5.
- **Inconclusive:** anything else, or less than one second of audible signal.
- These thresholds are this prototype's own product choices, not operating points published by the model's authors.

The UI shows the verdict, score, per-window bars, model time and round-trip time, the engine name and licence, a recommended verification action, and a reminder that **an offline file check is not live-call detection**. If no engine is available, the result reads **Analysis unavailable**. Scores are never generated client-side, and files are never classified by name.

### Limitations (observed while building this)

AASIST was trained on clean 2019 studio data and generalises poorly. On the bundled samples:

| Sample | Model verdict | Mean spoof score |
| --- | --- | --- |
| A — eSpeak NG synthetic | synthetic | 1.00 |
| B — LibriSpeech human, unprocessed 16 kHz WAV | human | 0.17 |
| C — LibriSpeech human, degraded line | **synthetic (false positive)** | 0.89 |

The same human clip scored "inconclusive" after MP3 encoding and "synthetic" after phone-line band-limiting. Expect false alarms on phone-quality, compressed or noisy audio, and missed detections on modern voice-cloning systems. The demo samples ship as uncompressed WAV for this reason. The Audio Lab shows the known demo label next to the model result so these disagreements stay visible. A production evaluation needs NeuroCall itself, or a current, independently validated model.

### Audio limits and consent

- Uploads: up to 10 MB and 60 s, in WAV, MP3, M4A, OGG and other formats the browser can decode.
- Recordings: up to 30 s. Microphone permission states (waiting, blocked, unsupported) are handled.
- Uploaded and recorded audio needs a consent confirmation before analysis. Use only audio you own or are authorised to use. Never record or clone anyone without consent.

## Business Impact model

All figures are illustrative assumptions, not industry statistics or official NeuroCall pricing. Defaults (Base case): 2,000 sensitive calls/month, ₹50 lakh average transaction, 4 attempts/year, 25% success under existing controls, 20% firm loss share, ₹1 lakh investigation per incident, 50% incremental prevention, ₹5 per check, ₹1 lakh operating costs, 1% false-alert rate, ₹250 per false alert.

```text
Annual calls             = monthly calls × 12
Expected incidents       = attempts × success rate
Client exposure          = incidents × average transaction        (client's potential loss)
Firm exposure / incident = transaction × firm share + investigation
Annual firm exposure     = incidents × firm exposure / incident
Losses avoided           = annual firm exposure × prevention effectiveness
Detection cost           = annual calls × price per check
False-alert cost         = (annual calls − attempts) × false-alert rate × verification cost
Total cost               = detection + false-alert + operating costs
Net benefit              = losses avoided − total cost
ROI                      = net benefit ÷ total cost × 100           (N/A when cost is ₹0)
Break-even price/check   = (losses avoided − false-alert cost − operating costs) ÷ annual calls
```

The base case gives losses avoided of ₹5,50,000, total cost of ₹2,79,990, net benefit of ₹2,70,010, ROI of 96.4% and a break-even price of ₹16.25 per check. The Conservative preset is deliberately unviable (ROI −86.7%), and the UI says so. Prevention effectiveness is never derived from detection confidence or benchmark accuracy.

## Project structure

```text
src/App.tsx                          Four-view shell, reset, pilot CTA
src/components/Overview.tsx          Landing view
src/components/ExperienceLab.tsx     RM workspace, cockpit, timeline, comparison
src/components/AudioLab.tsx          Sample / upload / record, detector connection, results
src/components/ImpactCalculator.tsx  ROI model UI, presets, ledger, sensitivity chart
src/components/audioUi.tsx           Real-sample waveform, live analyser scope, player hook
src/lib/scenarios.ts                 Fictional scenario data and scripted signals
src/lib/caseFlow.ts                  Case reducer and outcomes
src/lib/impact.ts                    ROI model and presets
src/lib/audio.ts                     Decoding, peaks, WAV encoding, limits, detector clients
src/lib/aasist.ts                    AASIST windowing, scoring and verdicts (browser engine)
src/lib/detector.worker.ts           Web Worker running the ONNX model
public/models/aasist.onnx            AASIST weights exported to ONNX
public/audio/                        Demo call audio (16 kHz mono WAV)
detector/                            AASIST server (Python) and ONNX export script
```

## Audio credits

- Scenario B: LibriSpeech SLR12, *The Ashiel Mystery*, read by Garth Comira. CC BY 4.0, via [librosa/data](https://github.com/librosa/data).
- Scenario C: LibriSpeech SLR12, *The Age of Chivalry*, read by Anders Lankford. CC BY 4.0. Degraded with ffmpeg (band-limit, bit-crush, noise, dropouts).
- Scenario A: synthesised with [eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0 engine; the generated audio is the output of this project's own script). No real person's voice was cloned.

## Deployment

Pushes to `main` run `.github/workflows/deploy.yml`, which installs, tests, builds and publishes `dist/` to GitHub Pages. **Settings → Pages → Source** must be set to **GitHub Actions**. The in-browser detector ships with the site. The optional Python server is not deployed; run it locally or on your own host.

## Contributors
[nitin](https://github.com/nitinx07-afk)
[vaibhav](https://github.com/vbhavvmishrain-crypto)
[krish](https://github.com/KrishSiwach223)
[jaivardhan](https://github.com/jairuhi788)
