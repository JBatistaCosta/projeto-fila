// src/tv.js — Smart TV Pairing & Panel Controller
// Flow: generate code → admin pairs → onSnapshot activates panel
// Command receiver: listens to institutions/{instId}/configurations/tv_commands

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
    getFirestore, doc, setDoc, getDoc, onSnapshot,
    collection, query, orderBy, limit,
    serverTimestamp, getDocs
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { firebaseConfig } from './config/firebase.js';

// ─────────────────────────────────────────────────────────────────────────────
// Firebase init (tv.html is a standalone page outside the main SPA)
// ─────────────────────────────────────────────────────────────────────────────
const app = initializeApp(firebaseConfig, 'tv-panel');
const db  = getFirestore(app);

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const CODE_LENGTH      = 6;
const CODE_TTL_MS      = 10 * 60 * 1000;   // 10 min
const ALERT_TTL_MS     = 30 * 1000;        // 30 s auto-dismiss
const RATE_LIMIT_COUNT = 5;
const RATE_LIMIT_MS    = 5 * 60 * 1000;    // 5 min window
const MAX_HISTORY      = 5;

// ─────────────────────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────────────────────
let deviceId    = null;
let pairingCode = null;
let tvConfig    = null;   // { institution_id, location_id, locationName, instName }
let unsubPairing  = null;
let unsubQueue    = null;
let unsubCommands = null;
let alertTimer    = null;
let callHistory   = [];
let clockInterval = null;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function generateDeviceId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function generateCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

function el(id) { return document.getElementById(id); }

function showScreen(name) {
    ['pairing-screen', 'panel-screen'].forEach(id => {
        const node = el(id);
        if (node) node.classList.add('hidden');
    });
    const target = el(name);
    if (target) {
        target.classList.remove('hidden');
        target.classList.add('flex');
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Clock
// ─────────────────────────────────────────────────────────────────────────────
function startClock() {
    function tick() {
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        const clockEl = el('clock-display');
        if (clockEl) clockEl.textContent = `${h}:${m}`;
    }
    tick();
    clockInterval = setInterval(tick, 15000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Wake Lock — prevents TV from sleeping
// ─────────────────────────────────────────────────────────────────────────────
async function requestWakeLock() {
    if ('wakeLock' in navigator) {
        try {
            await navigator.wakeLock.request('screen');
        } catch (_) { /* not critical */ }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// QR Code generation
// ─────────────────────────────────────────────────────────────────────────────
async function renderQR(text) {
    const container = el('qrcode-container');
    if (!container || typeof QRCode === 'undefined') return;
    container.innerHTML = '';
    try {
        const canvas = document.createElement('canvas');
        await QRCode.toCanvas(canvas, text, {
            width: 120,
            color: { dark: '#6366f1', light: '#0f172a' }
        });
        container.appendChild(canvas);
    } catch (_) { /* silent */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// PAIRING SCREEN — generate or reuse code
// ─────────────────────────────────────────────────────────────────────────────
async function initPairing() {
    showScreen('pairing-screen');

    // Persist device ID across reloads
    deviceId = localStorage.getItem('tv_device_id');
    if (!deviceId) {
        deviceId = generateDeviceId();
        localStorage.setItem('tv_device_id', deviceId);
    }

    if (el('device-id-label')) {
        el('device-id-label').textContent = `ID: ${deviceId.slice(0, 12)}…`;
    }

    // Reuse existing valid code or create new one
    const stored = JSON.parse(localStorage.getItem('tv_pairing_code') || 'null');
    const now = Date.now();

    if (stored && stored.code && (now - stored.createdAt) < CODE_TTL_MS) {
        pairingCode = stored.code;
    } else {
        pairingCode = generateCode();
        localStorage.setItem('tv_pairing_code', JSON.stringify({
            code: pairingCode,
            createdAt: now
        }));
    }

    // Show code in UI
    if (el('pairing-code')) el('pairing-code').textContent = pairingCode;

    // Render QR linking to tv.html?code={code} (for admin mobile use)
    const qrPayload = `${location.origin}/tv.html?code=${pairingCode}`;
    await renderQR(qrPayload);

    // Write/refresh the Firestore pairing document (allows admin to find by code)
    try {
        await setDoc(doc(db, 'tv_pairings', deviceId), {
            code: pairingCode,
            deviceId,
            status: 'PENDING',
            institution_id: null,
            location_id: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
    } catch (e) {
        console.warn('[TV] Could not write pairing doc:', e);
    }

    // Listen for admin pairing
    listenForPairing();
}

// ─────────────────────────────────────────────────────────────────────────────
// Listen for pairing status change
// ─────────────────────────────────────────────────────────────────────────────
function listenForPairing() {
    if (unsubPairing) unsubPairing();
    unsubPairing = onSnapshot(doc(db, 'tv_pairings', deviceId), (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.status === 'LINKED' && data.institution_id) {
            // Save config locally
            tvConfig = {
                institution_id:      data.institution_id,
                linked_location_ids: data.linked_location_ids || [],
                locationName:        data.locationName        || '',
                instName:            data.instName            || 'Clínica'
            };
            localStorage.setItem('tv_config', JSON.stringify(tvConfig));

            unsubPairing();
            initPanel();
        }
    });

    // Auto-expire: regenerate code after TTL
    setTimeout(() => {
        if (!tvConfig) {
            localStorage.removeItem('tv_pairing_code');
            initPairing(); // restart with fresh code
        }
    }, CODE_TTL_MS);
}

// ─────────────────────────────────────────────────────────────────────────────
// PANEL — live queue + command receiver
// ─────────────────────────────────────────────────────────────────────────────
function initPanel() {
    showScreen('panel-screen');
    requestWakeLock();
    startClock();

    const instName = tvConfig.instName    || 'Clínica';
    const locName  = tvConfig.locationName || 'Geral';

    if (el('panel-inst-name'))     el('panel-inst-name').textContent   = instName;
    if (el('panel-location-name')) el('panel-location-name').textContent = locName;

    listenToQueue();
    listenToCommands();
}

// ─────────────────────────────────────────────────────────────────────────────
// Queue listener — real-time patient call updates
// ─────────────────────────────────────────────────────────────────────────────
function listenToQueue() {
    if (unsubQueue) unsubQueue();
    const instId = tvConfig.institution_id;

    // Query patients ordered by callTimestamp desc (most recently called first).
    // Only docs WITH callTimestamp are returned by Firestore when orderBy is used,
    // which naturally filters to patients that have been called at some point.
    // Client-side we further narrow to status 'chamado-*' and exclude soft-deletes.
    const q = query(
        collection(db, `institutions/${instId}/patients`),
        orderBy('callTimestamp', 'desc'),
        limit(10)
    );

    unsubQueue = onSnapshot(q, (snap) => {
        const calledPatients = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(p => (p.status || '').startsWith('chamado-') && !p.isDeleted);

        if (calledPatients.length === 0) return;
        const p = calledPatients[0];

        // Client-side filter: only show calls from monitored rooms (if configured)
        const linkedIds = tvConfig.linked_location_ids || [];
        if (linkedIds.length > 0) {
            const originId = p.origin_location_id || p.location_id || null;
            if (originId && !linkedIds.includes(originId)) return;
        }

        updateCurrentCall(p);
    });

    // Also listen for waiting count — all patients, filter client-side
    const qAll = collection(db, `institutions/${instId}/patients`);
    onSnapshot(qAll, (snap) => {
        const count = snap.docs.filter(d => {
            const data = d.data();
            return (data.status || '').startsWith('aguardando-') && !data.isDeleted;
        }).length;
        if (el('waiting-count')) el('waiting-count').textContent = count;
    });
}

// Extract only the first two words of a name (LGPD — avoid full name on display)
function _firstTwoNames(fullName) {
    return (fullName || '').trim().split(/\s+/).slice(0, 2).join(' ').toUpperCase();
}

/** Resolves destination text from patient object (mirrors buildCallDest in main.js). */
function _resolveDestination(patient) {
    if (patient.calledByRoom) return patient.calledByRoom;
    const s = patient.status || '';
    if (s.includes('triagem'))                            return 'Sala de Triagem';
    if (s.includes('medico') || s.includes('retorno'))    return 'Consultório Médico';
    if (s.includes('rx'))                                 return 'Sala de Radiologia';
    return 'Atendimento';
}

function updateCurrentCall(patient) {
    const ticket = patient.queueTicket || patient.ticket || (patient.id || '').slice(-4).toUpperCase() || '—';
    const name   = _firstTwoNames(patient.name || '—');
    const dest   = _resolveDestination(patient);

    if (el('current-ticket')) el('current-ticket').textContent = ticket;
    if (el('current-name'))   el('current-name').textContent   = name;
    if (el('current-room'))   el('current-room').textContent   = `→ ${dest}`;

    // Update history with LGPD-friendly truncated name
    updateHistory({ ticket, name, room: dest });

    // Brief highlight
    const ticketEl = el('current-ticket');
    if (ticketEl) {
        ticketEl.classList.add('text-white');
        setTimeout(() => ticketEl.classList.replace('text-white', 'text-indigo-400'), 3000);
    }
}

function updateHistory(callData) {
    const ticket = callData.ticket || '—';
    const name   = _firstTwoNames(callData.name);
    const room   = callData.room   || '—';
    const time   = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    // Avoid duplicate entry for rapid re-fires of same ticket
    if (callHistory.length > 0 && callHistory[0].ticket === ticket) return;

    callHistory.unshift({ ticket, name, room, time });
    if (callHistory.length > MAX_HISTORY) callHistory.pop();
    renderHistory();
}

function renderHistory() {
    const container = el('history-container');
    if (!container) return;
    if (callHistory.length === 0) {
        container.innerHTML = '<div class="col-span-5 text-center text-slate-700 text-xs py-1">Nenhuma chamada ainda.</div>';
        return;
    }
    container.innerHTML = callHistory.map((c, i) => `
        <div class="call-row bg-slate-950/80 border-l-4 ${i === 0 ? 'border-indigo-500' : 'border-slate-700/50'} pl-3 pr-2 py-2 rounded-r-xl shadow-md min-w-0 overflow-hidden">
            <p class="text-xs font-mono font-black ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} truncate leading-tight">${c.ticket}</p>
            <p class="text-sm font-bold text-white truncate leading-tight">${c.name}</p>
            <p class="text-[11px] ${i === 0 ? 'text-indigo-400' : 'text-slate-500'} font-semibold uppercase tracking-tight truncate">${c.room}</p>
            <p class="text-[10px] text-slate-600 mt-0.5">${c.time}</p>
        </div>`
    ).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// ★ COMMAND RECEIVER — onSnapshot on tv_commands document
// ─────────────────────────────────────────────────────────────────────────────
function listenToCommands() {
    if (unsubCommands) unsubCommands();
    const instId = tvConfig.institution_id;
    const cmdRef = doc(db, `institutions/${instId}/configurations/tv_commands`);

    let lastCommandTs = null;  // avoid re-firing on first load

    unsubCommands = onSnapshot(cmdRef, (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();

        // ── REFRESH ──────────────────────────────────────────────────────────
        if (data.lastCommand === 'REFRESH') {
            const ts = data.timestamp?.seconds ?? 0;
            if (lastCommandTs !== null && ts > lastCommandTs) {
                window.location.reload();
            }
            lastCommandTs = ts;
        } else if (lastCommandTs === null) {
            lastCommandTs = data.timestamp?.seconds ?? 0;
        }

        // ── GLOBAL ALERT ─────────────────────────────────────────────────────
        const alertText = (data.globalAlert || '').trim();
        const alertTs   = data.alertTimestamp?.seconds ?? 0;

        if (alertText) {
            const alertKey = `tv_last_alert_${instId}`;
            const seenTs   = parseInt(localStorage.getItem(alertKey) || '0', 10);

            // Only show if this is a NEW alert (timestamp > last seen)
            if (alertTs > seenTs) {
                localStorage.setItem(alertKey, String(alertTs));
                showGlobalAlert(alertText);
            }
        }
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Alert Modal
// ─────────────────────────────────────────────────────────────────────────────
function showGlobalAlert(message) {
    const overlay  = el('alert-overlay');
    const textNode = el('alert-text');
    if (!overlay || !textNode) return;

    textNode.textContent = message;
    overlay.classList.add('active');

    // Auto-dismiss after 30 s
    if (alertTimer) clearTimeout(alertTimer);
    alertTimer = setTimeout(dismissAlert, ALERT_TTL_MS);
}

window.dismissAlert = function () {
    const overlay = el('alert-overlay');
    if (overlay) overlay.classList.remove('active');
    if (alertTimer) { clearTimeout(alertTimer); alertTimer = null; }
};

// ─────────────────────────────────────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────────────────────────────────────
async function boot() {
    // Check for persisted config from a previous successful pairing
    const saved = localStorage.getItem('tv_config');
    if (saved) {
        try {
            tvConfig = JSON.parse(saved);

            // Verify the pairing is still LINKED in Firestore
            deviceId = localStorage.getItem('tv_device_id') || generateDeviceId();
            const pairSnap = await getDoc(doc(db, 'tv_pairings', deviceId));
            if (pairSnap.exists() && pairSnap.data().status === 'LINKED') {
                // Refresh meta in case admin renamed location or changed rooms
                const d = pairSnap.data();
                tvConfig.locationName        = d.locationName        || tvConfig.locationName;
                tvConfig.instName            = d.instName            || tvConfig.instName;
                tvConfig.linked_location_ids = d.linked_location_ids || tvConfig.linked_location_ids || [];
                localStorage.setItem('tv_config', JSON.stringify(tvConfig));

                initPanel();
                return;
            }
        } catch (_) { /* fall through to pairing */ }
    }

    // No valid config → show pairing screen
    await initPairing();
}

boot();
