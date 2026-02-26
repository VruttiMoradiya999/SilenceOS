🌌 SilenceOS – Real‑Time Noise Intelligence Dashboard
=====================================================

[![Developer](https://img.shields.io/badge/Developer-vrutimoradiya-B4F000?style=for-the-badge&logo=github)](https://github.com/vrutimoradiya)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=000)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Status](https://img.shields.io/badge/Status-Experimental-purple?style=for-the-badge)](#)

> 🎧 **SilenceOS** turns your browser into a live **noise intelligence console** – visualizing decibel levels, exposure risk, and noise events in real time using the Web Audio API and rich UI visualizations.

<div align="center">
  <img src="https://img.shields.io/badge/Input-Microphone%20or%20Demo%20Data-blue?style=flat-square" alt="Input">
  <img src="https://img.shields.io/badge/Refresh-1s%20tick-success?style=flat-square" alt="Tick">
  <img src="https://img.shields.io/badge/Persistence-LocalStorage-orange?style=flat-square" alt="Persistence">
  <img src="https://img.shields.io/badge/Dependencies-Chart.js%20only-brightgreen?style=flat-square" alt="Deps">
</div>

---

🎯 Overview
-----------

**SilenceOS** is a browser‑based **noise intelligence dashboard**. It takes either a live microphone feed or simulated sample data and turns it into a rich, opinionated visualization of your soundscape: decibel trends, exposure risk, hearing strain, and noise events.

### Problem

We are surrounded by urban and indoor noise, but most tools show only raw decibel numbers. It’s hard to understand **risk over time**, spot **patterns**, or read the soundscape at a glance.

### Vision

SilenceOS aims to be a **noise “operating system” UI**:

- **Live monitoring** of sound levels (using your mic or demo data)
- **Risk‑driven visuals** instead of raw numbers
- **Event‑centric history** so you can see *when* your environment became risky
- **No backend** – everything runs locally in the browser

---

📑 Table of Contents
--------------------

- [Overview](#-overview)
- [Live Demo](#-live-demo)
- [Features](#-features)
- [Architecture](#-architecture)
  - [High‑Level Flow](#high-level-flow)
  - [Core Modules](#core-modules)
- [Tech Stack](#-tech-stack)
- [Getting Started](#-getting-started)
- [Usage](#-usage)
- [Project Structure](#-project-structure)
- [Noise Model & Risk Levels](#-noise-model--risk-levels)
- [Data Persistence](#data-persistence)
- [Customization](#customization)
- [Development Notes](#-development-notes)
- [Roadmap](#-roadmap)
- [License](#-license)
- [Contact](#-contact)

🚀 Live Demo
------------

- **Static Hosting**: You can deploy this as a pure static site (GitHub Pages, Netlify, Vercel, etc.).
- **Local Preview**: See [Getting Started](#-getting-started) for how to run it on your machine.

> Tip: When served via `file://` some browsers may restrict microphone access. Prefer running behind a simple HTTP server.

✨ Features
----------

### 🎛 Live Noise Dashboard

- **Mic gate screen** prompting you to enable your microphone or use **demo data**.
- Smooth **decibel meter** with:
  - Animated **arc gauge**
  - **Waveform bars** reacting to intensity
  - Live **Current Level**, **Peak dB**, and **Continuous Exposure**.

### 🧠 Risk & Hearing Strain Intelligence

- Automatic **risk classification**: `safe`, `moderate`, `risky`.
- **Hearing strain card** with:
  - Risk countdown (minutes until likely strain)
  - Dynamic alert badge (`Safe Environment`, `Moderate Noise`, `High Risk`).
- Inline risk badges and color‑coded chips across the UI.

### 📈 Visual Analytics

- **Noise Trend line chart** (last 60 seconds) using Chart.js.
- Rolling **bar chart** buckets for recent exposure window.
- **History view** with:
  - Day‑wise cards
  - Risk pill breakdown (safe / moderate / risky)
  - Sample events timeline per day.

### 🎧 Noise Events & Feed

- Minimal **Noise Events** chip list with:
  - SVG sound icon orb
  - Emoji + event type (`Traffic`, `Construction`, `Human Crowd`, `Machinery/Devices`)
  - Source label (e.g. *Road / Engine*).
- **Last Events** sidebar feed:
  - Time‑stamped messages
  - Colored status dots (green / yellow / red)
  - “Show all events” shortcut to scroll to the Noise Events section.

### 🧩 UX & Design

- Single‑page **desktop‑first** layout with responsive tweaks.
- Left navigation with contextual shortcuts (Dashboard, Events, Alerts, Analysis).
- Modern glassy / neon **dark theme** with subtle gradients and glows.

🏗 Architecture
---------------

### High‑Level Flow

1. **Input acquisition**
   - When microphone is enabled, the app uses the **Web Audio API** (`getUserMedia` + `AnalyserNode`) to read live audio samples.
   - When microphone is skipped, the app uses a **deterministic noise simulator** (`simulateDecibels`) to generate realistic dB values.
2. **Signal processing**
   - Audio samples are converted to a rough **RMS** value and mapped into a **40–110 dB** UI range.
   - A **risk level** (`safe`, `moderate`, `risky`) is derived using static thresholds.
3. **Classification & events**
   - `classifyNoise` maps the current dB to a **noise type** (Traffic, Construction, Human Crowd, Machinery/Devices) with a generated confidence.
   - `addEventRow` and `addFeedItem` render compact event chips and sidebar feed items.
4. **Visualization**
   - `updateLineChart` and `updateBarBucket` feed **Chart.js** instances.
   - `updateMeter`, `updateWaveform`, and `updateAlerts` update the central stat card and alert visuals.
5. **Persistence & history**
   - `recordDailyHistory` stores per‑day aggregates in **localStorage**.
   - `renderHistoryView` turns that into the **History** tab UI.

### Core Modules

All logic lives in `script.js`, roughly grouped as:

- **Constants & state**: noise thresholds, rolling history, exposure timers.
- **Helpers**: formatting utilities, random range, today’s date key.
- **Charts**: line chart (trend) and bar chart (exposure buckets) setup + update.
- **UI update functions**: meter, waveform, exposure, alerts, typing animation.
- **Events & feed**: small chip‑based Noise Events list + Last Events feed.
- **Daily history**: recording per‑day stats and rendering the History view.
- **Routing/navigation**: switching between Live and History views, left‑nav buttons.
- **Monitoring loop**: `tick()` called every second to orchestrate all the above.

🛠 Tech Stack
-------------

### Frontend

- **HTML5** single‑page layout (`index.html`)
- **Modern CSS** (no framework) with:
  - Custom design tokens (colors, spacing, radii, shadows)
  - Card and grid system for layout
  - Responsive tweaks for tablet and smaller screens
- **Vanilla JavaScript (ES6+)** (`script.js`)

### Libraries & APIs

- **Chart.js** – line and bar charts.
- **Web Audio API** – microphone stream + RMS calculation (approximate dB).
- **LocalStorage** – persistence for day‑wise noise history.

> There is **no backend** – all processing happens in the browser.

📦 Getting Started
------------------

### Prerequisites

- Recent **Chrome / Edge / Firefox** (for Web Audio + mic access).
- Any static HTTP server (for local dev), for example:
  - `npm install -g serve` or
  - VS Code / Cursor Live Server extension.

### Clone & Run

```bash
git clone https://github.com/vrutimoradiya/SilenceOS.git
cd SilenceOS

# Option 1: using serve
serve .

# Option 2: using Python (if installed)
python -m http.server 5173
```

Then open:

- `http://localhost:3000` (or the port printed by `serve`)
- `http://localhost:5173` (for the Python example)

🎮 Usage
--------

1. **Open the app** in a browser over HTTP/HTTPS.
2. On the **“Turn on microphone”** gate:
   - Click **“Enable microphone”** and allow mic access in the browser, **or**
   - Click **“Skip for demo (use sample data)”** to simulate noise.
3. Watch the **dashboard**:
   - Current dB, Peak dB, exposure duration, and risk badges.
   - Animated arc and waveform responding every second.
4. Explore **Noise Events** and **Last Events** in the sidebar for a textual view of detected noise.
5. Switch to the **History** tab to see **day‑wise** aggregation of your sessions (stored in browser localStorage).

🏗 Project Structure
-------------------

Minimal structure for a static, browser‑only app:

```text
SilenceOS/
├── index.html      # Main HTML shell & layout, root <section>s and containers
├── style.css       # Global tokens, layout, and component styling
├── script.js       # Noise logic, charts, history, navigation, and tick loop
└── README.md       # Project documentation (this file)
```

If you want a more modular structure (optional refactor), you can split into folders like:

```text
SilenceOS/
├── src/
│   ├── scripts/
│   │   └── noise-dashboard.js   # extracted from script.js
│   └── styles/
│       └── dashboard.css        # extracted from style.css
├── index.html
└── README.md
```

Then update `index.html` to load `/src/styles/dashboard.css` and `/src/scripts/noise-dashboard.js`. Functionality stays the same; it just becomes easier to grow the codebase.

🔊 Noise Model & Risk Levels
----------------------------

SilenceOS uses a **simplified local model** to classify sound:

- **Input source**
  - Microphone signal processed via `AnalyserNode` (time‑domain data → RMS → pseudo‑dB)
  - Or a **deterministic simulator** when running in demo mode.
- **Risk bands**
  - `safe`      – \< 60 dB
  - `moderate`  – 60–85 dB
  - `risky`     – \> 85 dB
- **Noise classification**
  - Uses current dB level + randomness to assign a **noise type**:
    - `Traffic`, `Construction`, `Human Crowd`, `Machinery/Devices`
  - Each event carries:
    - Type and emoji
    - Source label
    - Confidence estimate (for explanatory text)

> This is **not a calibrated sound level meter** – it’s a **UI prototype / concept piece** for noise‑awareness dashboards.

💾 Data Persistence
-------------------

SilenceOS keeps **all data in the browser**:

- **Per‑session state**
  - Current dB value and risk
  - Rolling 60‑second history for charts
  - Current exposure timer
- **Day‑wise persistent history**
  - Stored under the `silenceosHistory` key in `localStorage`
  - For each day:
    - `date`
    - `totalEvents`
    - `peakDb`
    - `riskCounts` (safe / moderate / risky)
    - `samples` (up to 40 snapshot events with time, dB, risk, type)

You can clear history by:

- Clearing **Site Data / Local Storage** in your browser’s dev tools, or
- Manually running `localStorage.removeItem("silenceosHistory")` in the console.

🎛 Customization
----------------

Common things you may want to tweak:

- **Risk thresholds**: change `SAFE_THRESHOLD` and `MODERATE_THRESHOLD` at the top of `script.js`.
- **Color system**: adjust design tokens in `style.css` (`--accent`, `--green`, `--yellow`, `--red`, etc.).
- **Noise types**: edit the `NOISE_TYPES` array in `script.js` to add/remove categories or change emojis and source labels.
- **History density**: change `HISTORY_LENGTH` or how many samples per day are stored in `recordDailyHistory`.

🧪 Development Notes
--------------------

- **Tick loop**: 1‑second interval updates all visuals (`tick()` in `script.js`).
- **History persistence**: Aggregated per day under `localStorage["silenceosHistory"]`.
- **Mic fallback**: If microphone access fails or is denied, the app gracefully falls back to sample data.

To modify behavior:

- Adjust **risk thresholds** and constants at the top of `script.js`.
- Tweak **cards, layout, and theme** in `style.css`.
- Extend **Noise Events** rendering in `addEventRow` if you want richer chips.

🔮 Roadmap
-----------

- [ ] Mobile‑optimized layout and touch interactions.
- [ ] Exportable reports (PDF/CSV) for noise sessions.
- [ ] More realistic frequency‑band analysis.
- [ ] User‑configurable thresholds and alerts.
- [ ] PWA support for installable experience.

📝 License
----------

This project is licensed under the **MIT License**.  
You are free to use, modify, and distribute it with attribution.

👤 Contact
----------

- **Developer**: `@vrutimoradiya`
- **GitHub**: <https://github.com/vrutimoradiya>

If you use SilenceOS in a project, a star on the repo is appreciated!

