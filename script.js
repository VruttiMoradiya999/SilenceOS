// ─── Constants ────────────────────────────────────────────────────────────────
const MIN_DB = 40, MAX_DB = 110, SAFE_THRESHOLD = 60, MODERATE_THRESHOLD = 85;
const HISTORY_LENGTH = 60;

// ─── State ────────────────────────────────────────────────────────────────────
let history = Array(HISTORY_LENGTH).fill(null);
let historyIndex = 0;
let peakDb = 0;
let exposureSeconds = 0;
let currentEventSeconds = 0;
let lastDb = null;
let aiTypingTimeout = null;
let aiTypingInterval = null;
let totalEvents = 0;

// microphone + monitoring state
let micEnabled = false;
let useMicInput = false;
let audioContext = null;
let analyser = null;
let micStream = null;
let micDataArray = null;
let monitorInterval = null;

// history (day-wise) state
let dailyHistory = {};

const NOISE_TYPES = [
    { type: "Traffic", icon: "🚗", source: "Road / Engine" },
    { type: "Construction", icon: "🏗️", source: "Heavy Machinery" },
    { type: "Human Crowd", icon: "👥", source: "Vocal / Social" },
    { type: "Machinery/Devices", icon: "⚙️", source: "Industrial / HVAC" },
];

// ─── DOM Refs ─────────────────────────────────────────────────────────────────
const decibelValueEl = document.getElementById("decibelValue");
const statusDotEl = document.getElementById("statusDot");
const statusTextEl = document.getElementById("statusText");
const riskBadgeInlineEl = document.getElementById("riskBadgeInline");
const peakDbStatEl = document.getElementById("peakDbStat");
const peakBadgeEl = document.getElementById("peakBadge");
const peakDbValueEl = document.getElementById("peakDbValue");
const exposureDurationEl = document.getElementById("exposureDuration");
const hearingStrainEl = document.getElementById("hearingStrain");
const riskCountdownEl = document.getElementById("riskCountdown");
const aiTypingIndicatorEl = document.getElementById("aiTypingIndicator");
const aiExplanationEl = document.getElementById("aiExplanation");
const alertBadgeEl = document.getElementById("alertBadge");
const alertMessageEl = document.getElementById("alertMessage");
const eventLogEl = document.getElementById("eventLog");
const feedListEl = document.getElementById("feedList");
const headerClockEl = document.getElementById("headerClock");
const totalEventsEl = document.getElementById("totalEventsCount");

const micGateEl = document.getElementById("micGate");
const appViewEl = document.getElementById("appView");
const liveViewEl = document.getElementById("liveView");
const historyViewEl = document.getElementById("historyView");
const historyListEl = document.getElementById("historyList");
const enableMicBtn = document.getElementById("enableMicBtn");
const skipMicBtn = document.getElementById("skipMicBtn");
const micStatusTextEl = document.getElementById("micStatusText");
const micErrorTextEl = document.getElementById("micErrorText");
const tabLiveEl = document.getElementById("tabLive");
const tabHistoryEl = document.getElementById("tabHistory");
const inlineTotalEventsEl = document.getElementById("inlineTotalEvents");
const inlinePeakDbEl = document.getElementById("inlinePeakDb");
const inlineHistoryDaysEl = document.getElementById("inlineHistoryDays");

// left-nav buttons
const navDashboardEl = document.getElementById("navDashboard");
const navScanEl = document.getElementById("navScan");
const navAlertsEl = document.getElementById("navAlerts");
const navEventsEl = document.getElementById("navEvents");
const navAnalysisEl = document.getElementById("navAnalysis");
const navSettingsEl = document.getElementById("navSettings");

const waveBars = [1, 2, 3, 4, 5].map(i => document.getElementById(`waveBar${i}`));

// ─── Helpers ──────────────────────────────────────────────────────────────────
function pad(n) { return String(n).padStart(2, "0"); }
function formatDuration(s) {
    s = Math.floor(s);
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}
function getRiskLevel(db) {
    if (db < SAFE_THRESHOLD) return "safe";
    if (db < MODERATE_THRESHOLD) return "moderate";
    return "risky";
}
function randomInRange(a, b) { return Math.random() * (b - a) + a; }

function todayKey() {
    const d = new Date();
    return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

function loadDailyHistory() {
    try {
        const raw = localStorage.getItem("silenceosHistory");
        if (raw) dailyHistory = JSON.parse(raw);
    } catch {
        dailyHistory = {};
    }
}

function saveDailyHistory() {
    try {
        localStorage.setItem("silenceosHistory", JSON.stringify(dailyHistory));
    } catch {
        // ignore quota / private mode errors
    }
}

function simulateDecibels() {
    const t = Date.now() / 1000;
    let v = 70 + 10 * Math.sin(t / 4) + 6 * Math.sin(t / 1.7) + randomInRange(-8, 8);
    if (Math.random() < 0.08) v += randomInRange(10, 25);
    return Math.round(Math.max(MIN_DB, Math.min(MAX_DB, v)));
}

function setupMicStream(stream) {
    micStream = stream;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioContext = new Ctx();
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    const bufferLength = analyser.fftSize;
    micDataArray = new Uint8Array(bufferLength);
    source.connect(analyser);
    useMicInput = true;
}

function getMicDecibels() {
    if (!analyser || !micDataArray) return simulateDecibels();
    analyser.getByteTimeDomainData(micDataArray);

    // convert from [0,255] to [-1,1] and compute RMS
    let sumSquares = 0;
    for (let i = 0; i < micDataArray.length; i++) {
        const v = (micDataArray[i] - 128) / 128;
        sumSquares += v * v;
    }
    const rms = Math.sqrt(sumSquares / micDataArray.length) || 0.00001;

    // approximate mapping to dB range usable for UI
    let db = 20 * Math.log10(rms) + 90; // shift into 40–110ish range
    db = Math.max(MIN_DB, Math.min(MAX_DB, db));
    return Math.round(db);
}

function deriveDominantBand(db) {
    if (db < 55) return "Low";
    if (db < 80) return "Mid";
    return "High";
}

function classifyNoise(db) {
    let type;
    if (db > 95) type = Math.random() < 0.6 ? "Construction" : "Machinery/Devices";
    else if (db > 80) { const r = Math.random(); type = r < 0.4 ? "Traffic" : r < 0.7 ? "Human Crowd" : "Construction"; }
    else if (db > 65) type = Math.random() < 0.5 ? "Traffic" : "Human Crowd";
    else type = Math.random() < 0.6 ? "Human Crowd" : "Traffic";
    const meta = NOISE_TYPES.find(n => n.type === type) || NOISE_TYPES[0];
    const confidence = Math.max(55, Math.min(98, Math.round((db < 60 ? 60 : db < 85 ? 72 : 84) + randomInRange(-6, 10))));
    return { ...meta, confidence };
}

// ─── Charts ───────────────────────────────────────────────────────────────────
let exposureChart, barChart;

function setupLineChart() {
    const ctx = document.getElementById("exposureChart").getContext("2d");
    const gStroke = ctx.createLinearGradient(0, 0, 0, 130);
    gStroke.addColorStop(0, "rgba(99,102,241,0.9)");
    gStroke.addColorStop(0.5, "rgba(168,85,247,0.8)");
    gStroke.addColorStop(1, "rgba(236,72,153,0.3)");
    const gFill = ctx.createLinearGradient(0, 0, 0, 130);
    gFill.addColorStop(0, "rgba(99,102,241,0.3)");
    gFill.addColorStop(1, "rgba(99,102,241,0)");

    // Safe threshold fill (yellow band)
    const gSafe = ctx.createLinearGradient(0, 0, 0, 130);
    gSafe.addColorStop(0, "rgba(234,179,8,0.12)");
    gSafe.addColorStop(1, "rgba(234,179,8,0)");

    exposureChart = new Chart(ctx, {
        type: "line",
        data: {
            labels: Array.from({ length: HISTORY_LENGTH }, () => ""),
            datasets: [
                {
                    label: "dB",
                    data: Array.from({ length: HISTORY_LENGTH }, () => null),
                    borderColor: gStroke,
                    backgroundColor: gFill,
                    borderWidth: 2.2,
                    pointRadius: ctx => {
                        const v = ctx.raw;
                        if (v == null) return 0;
                        return v >= 85 ? 3.5 : 0;
                    },
                    pointBackgroundColor: ctx => ctx.raw >= 95 ? "rgba(239,68,68,0.95)" : "rgba(168,85,247,0.85)",
                    tension: 0.42,
                    fill: true,
                },
                {
                    // Safe zone line at 60 dB
                    label: "Safe",
                    data: Array.from({ length: HISTORY_LENGTH }, () => SAFE_THRESHOLD),
                    borderColor: "rgba(34,197,94,0.35)",
                    backgroundColor: "transparent",
                    borderWidth: 1,
                    borderDash: [4, 4],
                    pointRadius: 0,
                    tension: 0,
                    fill: false,
                },
                {
                    // Moderate line at 85 dB
                    label: "Moderate",
                    data: Array.from({ length: HISTORY_LENGTH }, () => MODERATE_THRESHOLD),
                    borderColor: "rgba(239,68,68,0.28)",
                    backgroundColor: "transparent",
                    borderWidth: 1,
                    borderDash: [4, 4],
                    pointRadius: 0,
                    tension: 0,
                    fill: false,
                },
            ],
        },
        options: {
            animation: { duration: 350 },
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: "index",
                    intersect: false,
                    filter: item => item.datasetIndex === 0,
                    callbacks: { label: ctx => `${ctx.parsed.y} dB` },
                },
            },
            scales: {
                x: { display: false },
                y: {
                    display: true,
                    grid: { color: "rgba(255,255,255,0.05)" },
                    ticks: { color: "#6b7280", stepSize: 20, font: { size: 10 } },
                    min: 40, max: 115,
                },
            },
        },
    });
}

function setupBarChart() {
    const canvas = document.getElementById("barChart");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    barChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: Array.from({ length: 12 }, (_, i) => `${i * 5}s`),
            datasets: [
                {
                    label: "dB",
                    data: Array(12).fill(0),
                    backgroundColor: ctx => {
                        const v = ctx.raw;
                        if (v >= MODERATE_THRESHOLD) return "rgba(168,85,247,0.85)";
                        if (v >= SAFE_THRESHOLD) return "rgba(99,102,241,0.6)";
                        return "rgba(55,65,81,0.55)";
                    },
                    borderRadius: 5,
                    borderSkipped: false,
                },
            ],
        },
        options: {
            animation: { duration: 300 },
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.parsed.y} dB` } } },
            scales: {
                x: { display: false },
                y: {
                    display: true,
                    grid: { color: "rgba(255,255,255,0.05)" },
                    ticks: { color: "#6b7280", stepSize: 20, font: { size: 10 } },
                    min: 40, max: 115,
                },
            },
        },
    });
}

// rolling 12-bucket bar (5s each → 60s window)
const barBuckets = Array(12).fill(0);
let barBucketIdx = 0;
let bucketTickCount = 0;

function updateBarBucket(db) {
    if (!barChart) return;
    bucketTickCount++;
    barBuckets[barBucketIdx] = Math.max(barBuckets[barBucketIdx], db);
    if (bucketTickCount >= 5) {
        bucketTickCount = 0;
        barBucketIdx = (barBucketIdx + 1) % 12;
        barBuckets[barBucketIdx] = 0;
    }
    barChart.data.datasets[0].data = [...barBuckets];
    barChart.update("active");
}

function updateLineChart(db) {
    history[historyIndex] = db;
    historyIndex = (historyIndex + 1) % HISTORY_LENGTH;
    exposureChart.data.datasets[0].data = [...history];
    exposureChart.update("active");
}

// ─── UI Updates ───────────────────────────────────────────────────────────────
function updateMeter(db) {
    decibelValueEl.textContent = `${db} dB`;
    const risk = getRiskLevel(db);

    let color, text, badgeClass;
    if (risk === "safe") { color = "#22c55e"; text = "Safe"; badgeClass = ""; }
    else if (risk === "moderate") { color = "#eab308"; text = "Moderate"; badgeClass = "badge-yellow-pill"; }
    else { color = "#ef4444"; text = "Risky"; badgeClass = "badge-red-pill"; }

    statusDotEl.style.background = color;
    statusDotEl.style.boxShadow = `0 0 8px ${color}`;
    statusTextEl.textContent = text;

    riskBadgeInlineEl.textContent = text;
    riskBadgeInlineEl.className = `stat-inline-badge ${badgeClass}`;

    const ARC = 377;
    const offset = ARC - ((db - MIN_DB) / (MAX_DB - MIN_DB)) * ARC;
    document.getElementById("meterArcValue").style.strokeDashoffset = offset;

    // peak
    if (db > peakDb) {
        peakDb = db;
        peakDbStatEl.textContent = `${peakDb} dB`;
        peakBadgeEl.textContent = getRiskLevel(peakDb);
        peakBadgeEl.className = `stat-item-badge ${risk === "risky" ? "badge-red" : risk === "moderate" ? "badge-yellow" : "badge-green"}`;
        if (peakDbValueEl) { peakDbValueEl.textContent = peakDb; }
    }
}

function updateWaveform(db) {
    const factor = (db - MIN_DB) / (MAX_DB - MIN_DB);
    waveBars.forEach((bar, i) => {
        const jitter = 0.2 * (Math.sin(Date.now() / 400 + i) + 1);
        bar.style.transform = `scaleY(${Math.max(0.3, Math.min(1.2, 0.3 + factor * 0.9 + jitter))})`;
    });
}

function updateExposure(db) {
    const risk = getRiskLevel(db);
    if (risk === "safe") exposureSeconds = 0;
    else exposureSeconds++;
    currentEventSeconds++;
    exposureDurationEl.textContent = formatDuration(exposureSeconds);
    exposureDurationEl.parentElement.querySelector(".stat-item-badge").textContent = risk === "safe" ? "safe" : "live";

    let strainStr, countdown;
    if (db < SAFE_THRESHOLD) {
        strainStr = "Low – negligible short-term risk";
        countdown = "N/A";
    } else if (db < MODERATE_THRESHOLD) {
        strainStr = "Moderate – strain after ~60 min";
        countdown = `${Math.max(0, 60 - Math.floor(exposureSeconds / 60))} min`;
    } else {
        strainStr = "High – strain after ~20 min";
        countdown = `${Math.max(0, 20 - Math.floor(exposureSeconds / 60))} min`;
    }
    hearingStrainEl.textContent = strainStr;
    riskCountdownEl.textContent = countdown;
}

function updateAlerts(db, classification) {
    const risk = getRiskLevel(db);
    alertBadgeEl.classList.remove("pulse-danger");

    if (risk === "safe") {
        alertBadgeEl.textContent = "Safe Environment";
        alertBadgeEl.style.background = "linear-gradient(120deg, #16a34a, #22c55e)";
        alertMessageEl.textContent = "Soundscape is within safe limits. SilenceOS passively monitoring.";
    } else if (risk === "moderate") {
        alertBadgeEl.textContent = "Moderate Noise";
        alertBadgeEl.style.background = "linear-gradient(120deg, #ca8a04, #eab308)";
        alertMessageEl.textContent = `${classification.type} detected. Consider limiting continuous exposure.`;
    } else {
        alertBadgeEl.textContent = "High Risk";
        alertBadgeEl.style.background = "linear-gradient(120deg, #f97316, #ef4444)";
        alertMessageEl.textContent = `High-intensity ${classification.type} — move indoors or use ear protection.`;
        alertBadgeEl.classList.add("pulse-danger");
    }
}

function generateExplanation(db, classification) {
    const risk = getRiskLevel(db);
    const band = deriveDominantBand(db);
    const dur = Math.floor(exposureSeconds / 60);

    const introMap = {
        "Construction": "Detected dominant construction noise with sharp mechanical impacts.",
        "Traffic": "Detected consistent traffic noise with broadband engine signatures.",
        "Human Crowd": "Detected crowd noise with fluctuating mid-frequency content.",
        "Machinery/Devices": "Detected steady machinery noise with tonal components.",
    };
    const intro = introMap[classification.type] || "Detected composite urban noise profile.";

    const mixMap = {
        "High": " Spectrum skewed to high-frequency — ear-fatiguing range.",
        "Mid": " Concentrated in mid-band, overlapping speech intelligibility.",
        "Low": " Low-frequency dominance — felt as pressure or vibration.",
    };

    let riskTxt, forecast;
    if (risk === "safe") {
        riskTxt = ` ${db} dB is acoustically safe for extended exposure.`;
        forecast = " Expect minimal hearing strain over the next hour.";
    } else if (risk === "moderate") {
        riskTxt = ` ${db} dB is moderate — prolonged exposure may cause fatigue.`;
        forecast = ` Fatigue expected in ~${Math.max(10, 60 - dur * 5)} min.`;
    } else {
        riskTxt = ` ${db} dB is high — risk of temporary threshold shifts.`;
        forecast = ` Significant fatigue in ~${Math.max(5, 25 - dur * 4)} min without protection.`;
    }
    return `${intro}${mixMap[band]}${riskTxt}${forecast}`;
}

function playTypingAnimation(text) {
    if (aiTypingTimeout) clearTimeout(aiTypingTimeout);
    if (aiTypingInterval) clearInterval(aiTypingInterval);
    aiExplanationEl.textContent = "";
    aiTypingIndicatorEl.style.opacity = "1";
    aiTypingIndicatorEl.style.transform = "translateY(0)";
    const chars = Array.from(text);
    let idx = 0;
    aiTypingInterval = setInterval(() => {
        if (idx >= chars.length) {
            clearInterval(aiTypingInterval);
            aiTypingIndicatorEl.style.opacity = "0";
            aiTypingIndicatorEl.style.transform = "translateY(3px)";
            return;
        }
        aiExplanationEl.textContent += chars[idx++];
    }, 18);
    aiTypingTimeout = setTimeout(() => {
        clearInterval(aiTypingInterval);
        aiTypingIndicatorEl.style.opacity = "0";
        aiTypingIndicatorEl.style.transform = "translateY(3px)";
    }, Math.max(3000, chars.length * 20));
}

// ─── Events Table Row ─────────────────────────────────────────────────────────
function addEventRow(db, classification) {
    const risk = getRiskLevel(db);

    const riskClass = risk === "risky" ? "risk-high" : risk === "moderate" ? "risk-medium" : "risk-low";
    const riskLabel = risk === "risky" ? "High" : risk === "moderate" ? "Med" : "Low";

    if (!eventLogEl) return;
    eventLogEl.innerHTML = "";

    const row = document.createElement("div");
    row.className = "event-row";
    row.innerHTML = `
        <div class="event-icon-orb">
            <svg viewBox="0 0 24 24" aria-hidden="true" class="event-svg">
                <path d="M4 9v6h4l5 4V5L8 9H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
                <path d="M16 9.5a3 3 0 010 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                <path d="M18.5 8a5 5 0 010 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
            </svg>
        </div>
        <div class="event-body">
            <div class="event-type-row">
                <span class="event-emoji">${classification.icon}</span>
                <span class="event-type">${classification.type}</span>
            </div>
            <div class="event-source">${classification.source}</div>
        </div>
        <span class="risk-pill ${riskClass}">${riskLabel}</span>
    `;
    eventLogEl.appendChild(row);

    totalEvents++;
    if (totalEventsEl) totalEventsEl.textContent = totalEvents;
    if (inlineTotalEventsEl) inlineTotalEventsEl.textContent = totalEvents;

    // also track in day-wise history for the History view
    recordDailyHistory(db, classification);
}

// ─── Feed List Item ───────────────────────────────────────────────────────────
function addFeedItem(db, classification) {
    const risk = getRiskLevel(db);
    const now = new Date();
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const dotClass = risk === "risky" ? "feed-dot-red" : risk === "moderate" ? "feed-dot-yellow" : "feed-dot-green";
    const msg = risk === "risky"
        ? `High-risk ${classification.type} at ${db} dB has been detected`
        : risk === "moderate"
            ? `Moderate ${classification.type} at ${db} dB — monitoring`
            : `${classification.type} at ${db} dB — within safe limits`;

    const item = document.createElement("div");
    item.className = "feed-item";
    item.innerHTML = `
        <div class="feed-dot ${dotClass}"></div>
        <div class="feed-content">
            <div class="feed-text">${msg}</div>
            <div class="feed-time">${timeStr}</div>
        </div>
    `;
    feedListEl.prepend(item);
    // keep ≤6 in feed
    while (feedListEl.children.length > 6) feedListEl.removeChild(feedListEl.lastChild);
}

// ─── Clock ────────────────────────────────────────────────────────────────────
function updateClock() {
    const n = new Date();
    if (headerClockEl) headerClockEl.textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
}

// ─── Toggle Buttons ───────────────────────────────────────────────────────────
function setupToggles() {
    const toggles = [
        { id: "toggleHigh", cls: "toggle-high", ds: 0, threshold: MODERATE_THRESHOLD },
        { id: "toggleMedium", cls: "toggle-medium", ds: 1, threshold: SAFE_THRESHOLD },
        { id: "toggleLow", cls: "toggle-low", ds: 2, threshold: 0 },
    ];
    toggles.forEach(t => {
        const btn = document.getElementById(t.id);
        if (!btn) return;
        btn.addEventListener("click", () => {
            btn.classList.toggle("active-toggle");
        });
    });
}

// ─── Main Tick ────────────────────────────────────────────────────────────────
let lastClassificationType = null;

function tick() {
    const db = useMicInput ? getMicDecibels() : simulateDecibels();
    const trendDir = lastDb == null ? 0 : db - lastDb;
    lastDb = db;

    updateMeter(db);
    updateWaveform(db);
    updateExposure(db);
    updateLineChart(db);
    updateBarBucket(db);

    const classification = classifyNoise(db);
    const changed = classification.type !== lastClassificationType;

    if (changed || Math.random() < 0.25) {
        lastClassificationType = classification.type;
        const explanation = generateExplanation(db, classification);
        playTypingAnimation(explanation);
        addEventRow(db, classification);
        addFeedItem(db, classification);
    } else if (Math.random() < 0.12) {
        addEventRow(db, classification);
    }

    updateAlerts(db, classification);
}

// ─── Daily history recording + rendering ──────────────────────────────────────
function recordDailyHistory(db, classification) {
    const risk = getRiskLevel(db);
    const key = todayKey();
    if (!dailyHistory[key]) {
        dailyHistory[key] = {
            date: key,
            totalEvents: 0,
            peakDb: db,
            riskCounts: { safe: 0, moderate: 0, risky: 0 },
            samples: [],
        };
    }
    const day = dailyHistory[key];
    day.totalEvents += 1;
    day.peakDb = Math.max(day.peakDb, db);
    day.riskCounts[risk] = (day.riskCounts[risk] || 0) + 1;
    if (day.samples.length < 40) {
        const now = new Date();
        const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
        day.samples.push({ time, db, risk, type: classification.type });
    }
    saveDailyHistory();

    // small summary in inline sidebar card
    if (inlinePeakDbEl) inlinePeakDbEl.textContent = `${day.peakDb} dB`;
    if (inlineHistoryDaysEl) inlineHistoryDaysEl.textContent = Object.keys(dailyHistory).length;
}

function renderHistoryView() {
    if (!historyListEl) return;
    historyListEl.innerHTML = "";

    const keys = Object.keys(dailyHistory).sort((a, b) => (a < b ? 1 : -1));
    if (keys.length === 0) {
        const empty = document.createElement("div");
        empty.className = "history-empty";
        empty.textContent = "No history yet. Start a live session with your microphone to see day-wise reports.";
        historyListEl.appendChild(empty);
        return;
    }

    keys.forEach(key => {
        const day = dailyHistory[key];
        const dateLabel = new Date(key).toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
        });
        const total = day.totalEvents;
        const safe = day.riskCounts.safe || 0;
        const moderate = day.riskCounts.moderate || 0;
        const risky = day.riskCounts.risky || 0;

        const card = document.createElement("div");
        card.className = "history-day-card";
        card.innerHTML = `
            <div class="history-day-header">
                <div>
                    <div class="history-date">${dateLabel}</div>
                    <div class="history-meta">${total} events • Peak ${day.peakDb} dB</div>
                </div>
                <div class="history-risk-pills">
                    <span class="history-pill pill-safe">Safe ${safe}</span>
                    <span class="history-pill pill-moderate">Moderate ${moderate}</span>
                    <span class="history-pill pill-risky">Risky ${risky}</span>
                </div>
            </div>
            <div class="history-samples">
                ${(day.samples || []).map(s => `
                    <div class="history-sample-row">
                        <span class="hs-time">${s.time}</span>
                        <span class="hs-type">${s.type}</span>
                        <span class="hs-db">${s.db} dB</span>
                        <span class="hs-risk hs-${s.risk}">${s.risk}</span>
                    </div>
                `).join("")}
            </div>
        `;
        historyListEl.appendChild(card);
    });
}

// ─── Navigation between Live and History ──────────────────────────────────────
function showLiveView() {
    // sync header tabs
    if (tabLiveEl && tabHistoryEl) {
        tabLiveEl.classList.add("view-tab-active");
        tabHistoryEl.classList.remove("view-tab-active");
    }
    if (liveViewEl) liveViewEl.classList.remove("hidden");
    if (historyViewEl) historyViewEl.classList.add("hidden");
}

function showHistoryView() {
    // sync header tabs
    if (tabLiveEl && tabHistoryEl) {
        tabHistoryEl.classList.add("view-tab-active");
        tabLiveEl.classList.remove("view-tab-active");
    }
    if (liveViewEl) liveViewEl.classList.add("hidden");
    if (historyViewEl) historyViewEl.classList.remove("hidden");
    renderHistoryView();
}

function setActiveNavButton(activeEl) {
    const all = [navDashboardEl, navScanEl, navAlertsEl, navEventsEl, navAnalysisEl, navSettingsEl];
    all.forEach(btn => {
        if (!btn) return;
        btn.classList.toggle("nav-icon-active", btn === activeEl);
    });
}

// ─── Monitoring control ───────────────────────────────────────────────────────
function startMonitoring() {
    if (monitorInterval) return;
    // reveal app views, hide mic gate
    if (micGateEl) micGateEl.classList.add("hidden");
    if (appViewEl) appViewEl.classList.remove("hidden");
    showLiveView();

    // kick off first tick and interval
    tick();
    monitorInterval = setInterval(tick, 1000);
}

async function handleEnableMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        micErrorTextEl.textContent = "Microphone access is not supported in this browser. You can still use the demo data.";
        return;
    }
    micErrorTextEl.textContent = "";
    micStatusTextEl.textContent = "Requesting microphone access…";
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setupMicStream(stream);
        micEnabled = true;
        micStatusTextEl.textContent = "Microphone is on. Tracking live noise.";
        startMonitoring();
    } catch (err) {
        micEnabled = false;
        micStatusTextEl.textContent = "Microphone permission was denied.";
        micErrorTextEl.textContent = "Please allow mic access in your browser settings, or use the demo mode instead.";
    }
}

function handleSkipMic() {
    useMicInput = false;
    micEnabled = false;
    micStatusTextEl.textContent = "Using sample data for demo.";
    micErrorTextEl.textContent = "";
    startMonitoring();
}

// ─── Init ─────────────────────────────────────────────────────────────────────
window.addEventListener("DOMContentLoaded", () => {
    loadDailyHistory();
    setupLineChart();
    setupBarChart();
    setupToggles();
    updateClock();
    setInterval(updateClock, 1000);

    // left-nav navigation
    if (navDashboardEl) {
        navDashboardEl.addEventListener("click", () => {
            setActiveNavButton(navDashboardEl);
            showLiveView();
            if (liveViewEl) liveViewEl.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }
    if (navScanEl) {
        navScanEl.addEventListener("click", () => {
            setActiveNavButton(navScanEl);
            // focus on live + scroll to chart for a "scan" feel
            showLiveView();
            const trend = document.getElementById("exposureChart");
            if (trend) trend.scrollIntoView({ behavior: "smooth", block: "center" });
        });
    }
    if (navEventsEl) {
        navEventsEl.addEventListener("click", () => {
            setActiveNavButton(navEventsEl);
            showHistoryView();
            if (historyListEl) historyListEl.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }
    if (navAlertsEl) {
        navAlertsEl.addEventListener("click", () => {
            setActiveNavButton(navAlertsEl);
            showLiveView();
            const strain = document.getElementById("alertBadge");
            if (strain) strain.scrollIntoView({ behavior: "smooth", block: "center" });
        });
    }
    if (navAnalysisEl) {
        navAnalysisEl.addEventListener("click", () => {
            setActiveNavButton(navAnalysisEl);
            showHistoryView();
            if (historyListEl) historyListEl.scrollIntoView({ behavior: "smooth", block: "center" });
        });
    }
    if (navSettingsEl) {
        navSettingsEl.addEventListener("click", () => {
            setActiveNavButton(navSettingsEl);
            // For now, settings just returns to live view; can expand later.
            showLiveView();
            if (liveViewEl) liveViewEl.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }

    if (enableMicBtn) enableMicBtn.addEventListener("click", handleEnableMic);
    if (skipMicBtn) skipMicBtn.addEventListener("click", handleSkipMic);
    if (tabLiveEl) tabLiveEl.addEventListener("click", showLiveView);
    if (tabHistoryEl) tabHistoryEl.addEventListener("click", showHistoryView);
});
