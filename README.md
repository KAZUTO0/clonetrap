# CloneTrap — The NeuroCall Experience Lab

A responsive, interactive hackathon prototype for telecom fraud and risk teams. Experience a fictional sensitive SIM replacement call, replay it with a simulated voice-authenticity alert, and explore the business case using editable financial assumptions.

**Live demo:** [kazuto0.github.io/clonetrap](https://kazuto0.github.io/clonetrap/)

**This is an independent demonstration, not an official Neural Defend product or a live detection integration.** Every customer, call, incident, detection event, and financial result in the app is fictional or illustrative. NeuroCall is presented as an additional signal alongside existing authentication and agent judgment.

## Run locally

Use Node.js **22.12 or newer** and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. No environment variables, API credentials, authentication, database, or backend are required.

```sh
npm test          # Run the calculator and simulation state tests
npm run build    # Type-check and create the production build in dist/
npm run preview  # Serve the production build locally
```

GitHub Actions runs installation, tests, and the production build on pushes and pull requests. The separate **Deploy to GitHub Pages** workflow publishes successful builds from `main` automatically.

## Three-minute demo

1. Select **Experience the Attack** or **Answer & play call**.
2. Follow the fictional call and choose to continue verification, request additional verification, or escalate.
3. Read the synthetic-speech scenario reveal. A cautious initial choice is acknowledged; the demo does not assume that every attempt succeeds.
4. Select **Enable NeuroCall & Replay**. A clearly labeled simulated alert appears at **00:08** of the same call.
5. Request independent verification or escalate. The simulated incident status updates and sensitive processing stays on hold.
6. Explore the business impact calculator and follow **Request a NeuroCall Pilot** to [Neural Defend's official NeuroCall page](https://neuraldefend.com/platform/neurocall).

**Reset demo** restores the call, narration preference, and calculator defaults so judges can repeat the full experience.

## Playback and audio

The app uses a deterministic **24-second transcript timeline**, a playback progress bar, and an animated illustrative waveform. Pausing stops the timeline; replay begins again at zero. The authenticity alert is a scripted event at eight seconds, not an inference from audio. No microphone input is requested, and the app does not record or analyze any voice.

Optional narration uses the browser's Web Speech API and an original fictional script. No real individual's voice is cloned and no third-party recording is bundled. Available voices, timing, and speech availability depend on the browser and operating system. Narration may restart the current sentence after a pause and can be cut at a transcript boundary; it is an accessibility and demonstration aid, not the playback clock. Browser or operating-system speech services determine how that narration is produced.

The complete experience works with narration off or unavailable. Captions remain visible, and all decisions can be made without audio.

## Illustrative financial model

These values are editable scenario assumptions, **not measured results, guaranteed savings, or official NeuroCall pricing**.

| Assumption                                   |   Default |
| -------------------------------------------- | --------: |
| Monthly sensitive calls                      |    10,000 |
| Successful relevant fraud incidents annually |         3 |
| Estimated loss per incident                  | ₹2,17,284 |
| Incremental prevention effectiveness         |       50% |
| Proposed price per call check                |     ₹0.75 |
| Additional annual operating costs            |   ₹60,000 |

| Calculation                | Formula                                                 | Default result |
| -------------------------- | ------------------------------------------------------- | -------------: |
| Annual exposure            | Incidents × loss per incident                           |      ₹6,51,852 |
| Potential losses avoided   | Exposure × effectiveness / 100                          |      ₹3,25,926 |
| Annual implementation cost | Monthly calls × 12 × price per check + additional costs |      ₹1,50,000 |
| Net annual benefit         | Potential losses avoided − annual cost                  |      ₹1,75,926 |
| Projected ROI              | Net annual benefit / annual cost × 100                  |         117.3% |

Inputs must be finite and nonnegative; call and incident counts are whole numbers, and effectiveness is limited to 0–100%. ROI is shown as unavailable when annual cost is zero. Negative ROI is a valid result when modeled costs exceed modeled savings.

The model assumes every listed sensitive call receives one check. Prevention effectiveness represents the **incremental** prevention attributed to the added signal beyond existing controls. Actual pricing, integration effort, operating costs, effectiveness, false positives, and outcomes require an authorized evaluation.

## Implementation

- React and TypeScript with a shared reducer for the call state.
- Vite for development and production builds.
- Tailwind CSS, Lucide React icons, and locally bundled Inter and Space Grotesk fonts.
- Pure calculator functions and a guarded simulation reducer, covered by Vitest.
- Responsive layouts, keyboard-operable controls, transcript announcements, and reduced-motion styling.

Main files:

```text
src/App.tsx                         Main experience and playback controls
src/components/ImpactCalculator.tsx Interactive financial assumptions and results
src/lib/simulation.ts               Timeline, transcript, and simulation reducer
src/lib/impact.ts                   Financial calculations and currency formatting
src/lib/*.test.ts                   Unit tests
```

## Deployment

The public app is hosted at [https://kazuto0.github.io/clonetrap/](https://kazuto0.github.io/clonetrap/). The repository's **Settings → Pages → Build and deployment → Source** must be set to **GitHub Actions**, rather than deployment from a branch.

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on pushes to `main` and can also be started manually from the Actions tab. It installs the locked dependencies, runs all tests, type-checks and builds the app, uploads `dist/` as a Pages artifact, and deploys that artifact using GitHub's official Pages actions. A failing test or build prevents deployment. The `github-pages` environment records the deployment and its live URL.

The build job has read-only repository access. Only the deployment job receives Pages deployment and OpenID Connect permissions; no personal access token or repository secret is required.

For another static host, run `npm run build` and publish the **contents of `dist/`**. Vite uses `base: './'`, so bundled asset URLs work at the repository subpath. Navigation uses page anchors and needs no server rewrites. Serve the build over HTTP(S), rather than opening `dist/index.html` directly with a `file://` URL.

## Scope and limitations

This prototype demonstrates an agent workflow; it cannot assess a real caller, authenticate a customer, detect a voice clone, issue a SIM, or contact a fraud team. The waveform is decorative, all alerts are deterministic, and incident updates exist only in React memory. Refreshing the page resets the experience. There is no persistence or analytics.

Any real NeuroCall integration would require authorization, supported call-stream access, appropriate privacy controls, and independently validated operational behavior. Existing identity verification and telecom security policies remain necessary.
