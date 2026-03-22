// src/tv.js — Smart TV Pairing & Call Panel
import { app } from './config/firebase.js';
import {
    getFirestore, doc, getDoc, addDoc, collection,
    onSnapshot, updateDoc, serverTimestamp, query,
    where, orderBy, limit, Timestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const db = getFirestore(app);
const TV_CONFIG_KEY = 'tv_config';
const PAIRING_TTL_MS = 10 * 60 * 1000; // 10 minutes

// ─── Utilities ────────────────────────────────────────────────────────────────

function generateCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

function generateUUID() {
    return crypto.randomUUID?.() ??
        'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
}

function formatCodeDigits(code) {
    const digits = code.split('');
    return digits.map((d, i) => {
        const sep = i === 2 ? '<span class="digit-separator">·</span>' : '';
        return `${sep}<span class="digit-block">${d}</span>`;
    }).join('');
}

function formatTime(date) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(date) {
    return date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ─── Wake Lock ────────────────────────────────────────────────────────────────

let wakeLock = null;
async function requestWakeLock() {
    try {
        if ('wakeLock' in navigator) {
            wakeLock = await navigator.wakeLock.request('screen');
        }
    } catch (_) {}
}
document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') await requestWakeLock();
});

// ─── Clock ────────────────────────────────────────────────────────────────────

function startClock(clockId, dateId) {
    function tick() {
        const now = new Date();
        const clockEl = document.getElementById(clockId);
        if (clockEl) clockEl.textContent = formatTime(now);
        if (dateId) {
            const dateEl = document.getElementById(dateId);
            if (dateEl) dateEl.textContent = formatDate(now);
        }
    }
    tick();
    setInterval(tick, 1000);
}

// ─── PAIRING MODE ─────────────────────────────────────────────────────────────

let _pairingUnsubscribe = null;
let _countdownInterval = null;

async function initPairingMode() {
    document.getElementById('screen-pairing').classList.remove('hidden');
    await requestWakeLock();
    startClock('pair-clock');
    await startNewPairing();
}

async function startNewPairing() {
    // Clear previous listener
    if (_pairingUnsubscribe) { _pairingUnsubscribe(); _pairingUnsubscribe = null; }
    if (_countdownInterval) { clearInterval(_countdownInterval); }

    const code = generateCode();
    const deviceId = generateUUID();
    const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);

    // Render code digits
    document.getElementById('code-display').innerHTML = formatCodeDigits(code);

    // Generate QR code pointing to admin pairing page
    const pairUrl = `${location.origin}/institution_dashboard.html#pair:${code}`;
    const canvas = document.getElementById('qr-canvas');
    QRCode.toCanvas(canvas, pairUrl, { width: 160, margin: 1, color: { dark: '#000', light: '#fff' } });

    // Reset countdown bar animation
    const bar = document.getElementById('countdown-bar');
    bar.style.animation = 'none';
    bar.offsetHeight; // reflow
    bar.style.animation = 'countdown-tick 600s linear forwards';

    // Countdown timer display
    let remaining = PAIRING_TTL_MS;
    _countdownInterval = setInterval(() => {
        remaining -= 1000;
        if (remaining <= 0) {
            clearInterval(_countdownInterval);
            startNewPairing(); // regenerate
            return;
        }
        const m = Math.floor(remaining / 60000);
        const s = Math.floor((remaining % 60000) / 1000);
        const el = document.getElementById('countdown-seconds');
        if (el) el.textContent = `${m}:${String(s).padStart(2, '0')}`;
    }, 1000);

    // Create Firestore pairing doc
    try {
        const pairingRef = await addDoc(collection(db, 'tv_pairings'), {
            code,
            deviceId,
            status: 'PENDING',
            createdAt: serverTimestamp(),
            expiresAt: Timestamp.fromDate(expiresAt),
        });

        // Listen for LINKED status
        _pairingUnsubscribe = onSnapshot(doc(db, 'tv_pairings', pairingRef.id), async (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            if (data.status === 'LINKED') {
                clearInterval(_countdownInterval);
                _pairingUnsubscribe();
                await handleLinked(data, deviceId);
            }
        });

    } catch (err) {
        console.error('Erro ao criar pareamento:', err);
    }
}

async function handleLinked(data, deviceId) {
    // Fetch location name
    let locationName = 'Local de Atendimento';
    try {
        const locSnap = await getDoc(doc(db, 'hospital_locations', data.location_id));
        if (locSnap.exists()) locationName = locSnap.data().name || locationName;
    } catch (_) {}

    // Show linking animation
    document.getElementById('screen-pairing').classList.add('hidden');
    document.getElementById('screen-linking').classList.remove('hidden');
    document.getElementById('linking-location-name').textContent = locationName;

    // Save config
    const tvConfig = {
        deviceId,
        institutionId: data.institution_id,
        locationId: data.location_id,
        locationName,
        linkedAt: Date.now(),
    };
    localStorage.setItem(TV_CONFIG_KEY, JSON.stringify(tvConfig));

    // Transition to panel after 2.5s
    setTimeout(() => {
        document.getElementById('screen-linking').classList.add('hidden');
        initPanelMode(tvConfig);
    }, 2500);
}

// ─── PANEL MODE ───────────────────────────────────────────────────────────────

window.tvUnlink = function () {
    if (confirm('Desvincular este dispositivo? O código de pareamento será exibido novamente.')) {
        localStorage.removeItem(TV_CONFIG_KEY);
        location.reload();
    }
};

let _recentCalls = [];

async function initPanelMode(config) {
    document.getElementById('screen-panel').classList.remove('hidden');
    await requestWakeLock();
    startClock('panel-clock', 'panel-date');

    // Load institution info (with real-time location name update)
    setupInstitutionListener(config.institutionId);
    setupLocationListener(config.locationId);
    setupCallsListener(config.institutionId, config.locationId);
}

function setupInstitutionListener(instId) {
    onSnapshot(doc(db, 'institutions', instId), (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const nameEl = document.getElementById('panel-inst-name');
        if (nameEl) nameEl.textContent = data.name || 'Instituição';

        // Logo
        const logoUrl = data.logoUrl || data.logo1_url;
        if (logoUrl) {
            const logoContainer = document.getElementById('panel-inst-logo');
            const logoImg = document.getElementById('panel-inst-logo-img');
            if (logoContainer && logoImg) {
                logoImg.src = logoUrl;
                logoContainer.classList.remove('hidden');
                logoContainer.classList.add('flex');
            }
        }
    });
}

function setupLocationListener(locationId) {
    onSnapshot(doc(db, 'hospital_locations', locationId), (snap) => {
        if (!snap.exists()) return;
        const el = document.getElementById('panel-location-name');
        if (el) el.textContent = snap.data().name || 'Local';

        // Update localStorage with new name
        const config = JSON.parse(localStorage.getItem(TV_CONFIG_KEY) || '{}');
        config.locationName = snap.data().name || config.locationName;
        localStorage.setItem(TV_CONFIG_KEY, JSON.stringify(config));
    });
}

function setupCallsListener(instId, locationId) {
    // Listen to the currentAnnouncement/latest doc used by the main panel
    const refLatest = doc(db, `institutions/${instId}/currentAnnouncement/latest`);
    let lastTimestamp = null;

    onSnapshot(refLatest, (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();

        // Only process new announcements
        const ts = data.createdAt?.seconds;
        if (ts && ts === lastTimestamp) return;
        lastTimestamp = ts;

        showCurrentCall(data);
    });
}

function showCurrentCall(announcement) {
    const idleEl = document.getElementById('panel-idle');
    const callEl = document.getElementById('panel-call');
    const recentEl = document.getElementById('panel-recent');

    if (!announcement || !announcement.patientName) {
        // No call — idle state
        if (idleEl) idleEl.classList.remove('hidden');
        if (callEl) callEl.classList.add('hidden');
        return;
    }

    // Update call display
    const ticketEl = document.getElementById('panel-call-ticket');
    const nameEl = document.getElementById('panel-call-name');
    const roomEl = document.getElementById('panel-call-room');

    if (ticketEl) ticketEl.textContent = announcement.ticket || '';
    if (nameEl) nameEl.textContent = (announcement.patientName || '').toUpperCase();
    if (roomEl) roomEl.textContent = announcement.roomName ? `Dirija-se a: ${announcement.roomName}` : '';

    // Show call, hide idle
    if (idleEl) idleEl.classList.add('hidden');
    if (callEl) {
        callEl.classList.remove('hidden');
        callEl.classList.remove('call-in');
        void callEl.offsetWidth; // reflow for re-trigger animation
        callEl.classList.add('call-in');
    }

    // Add to recent calls
    _recentCalls.unshift({
        name: announcement.patientName,
        ticket: announcement.ticket || '',
        room: announcement.roomName || '',
        time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    });
    if (_recentCalls.length > 5) _recentCalls = _recentCalls.slice(0, 5);
    renderRecentCalls(recentEl);

    // Auto-clear after 30s
    setTimeout(() => {
        if (callEl) callEl.classList.add('hidden');
        if (idleEl) idleEl.classList.remove('hidden');
    }, 30000);
}

function renderRecentCalls(recentEl) {
    if (!recentEl || _recentCalls.length < 2) return;
    recentEl.classList.remove('hidden');
    const listEl = document.getElementById('panel-recent-list');
    if (!listEl) return;
    // Show from index 1 (0 is the current one)
    listEl.innerHTML = _recentCalls.slice(1).map(c => `
        <div class="flex items-center justify-between px-5 py-3 bg-slate-900/60 border border-slate-800 rounded-xl">
            <div class="flex items-center gap-3">
                <span class="text-slate-600 text-xs font-mono">${c.ticket}</span>
                <span class="text-slate-400 text-sm font-semibold">${c.name}</span>
            </div>
            <div class="flex items-center gap-4">
                ${c.room ? `<span class="text-slate-600 text-xs">${c.room}</span>` : ''}
                <span class="text-slate-700 text-xs font-mono">${c.time}</span>
            </div>
        </div>
    `).join('');
}

// ─── Entry Point ──────────────────────────────────────────────────────────────

const savedConfig = JSON.parse(localStorage.getItem(TV_CONFIG_KEY) || 'null');
if (savedConfig && savedConfig.institutionId && savedConfig.locationId) {
    initPanelMode(savedConfig);
} else {
    initPairingMode();
}
