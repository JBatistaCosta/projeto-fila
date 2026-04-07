// src/tv.js — Smart TV Pairing & Panel Controller (shell unificado)
// Toda a lógica de painel/render/áudio/listeners agora vive em src/panel/*.
// Este arquivo só orquestra: pareamento → instancia PanelCore + PanelView + PanelAudio.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { firebaseConfig } from './config/firebase.js';

import { PairedSession }   from './panel/panelSession.js';
import { PanelCore }       from './panel/panelCore.js';
import { mountPanelView }  from './panel/panelView.js';
import { PanelAudio }      from './panel/panelAudio.js';

const app = initializeApp(firebaseConfig, 'tv-panel');
const db  = getFirestore(app);

const ALERT_TTL_MS = 30 * 1000;
let alertTimer = null;

// ── UI helpers ──────────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }
function showScreen(name) {
    ['pairing-screen', 'panel-screen'].forEach(id => {
        const node = $(id);
        if (node) node.classList.add('hidden');
    });
    const target = $(name);
    if (target) {
        target.classList.remove('hidden');
        target.classList.add('flex');
    }
}

async function renderQR(text) {
    const container = $('qrcode-container');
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

async function requestWakeLock() {
    if ('wakeLock' in navigator) {
        try { await navigator.wakeLock.request('screen'); } catch (_) {}
    }
}

function showGlobalAlert(message) {
    const overlay  = $('alert-overlay');
    const textNode = $('alert-text');
    if (!overlay || !textNode) return;
    textNode.textContent = message;
    overlay.classList.add('active');
    if (alertTimer) clearTimeout(alertTimer);
    alertTimer = setTimeout(() => window.dismissAlert(), ALERT_TTL_MS);
}

window.dismissAlert = function () {
    const overlay = $('alert-overlay');
    if (overlay) overlay.classList.remove('active');
    if (alertTimer) { clearTimeout(alertTimer); alertTimer = null; }
};

// ── Boot ────────────────────────────────────────────────────────────────────
async function boot() {
    showScreen('pairing-screen');

    const session = new PairedSession({
        db,
        ui: {
            showCode: (code, deviceId) => {
                const codeEl = $('pairing-code');
                if (codeEl) codeEl.textContent = code;
                const idEl = $('device-id-label');
                if (idEl) idEl.textContent = `ID: ${deviceId.slice(0, 12)}…`;
            },
            showQR: (payload) => renderQR(payload),
            onLinked: () => showScreen('panel-screen'),
        },
    });

    const { instId, panelConfig, meta } = await session.getConfig();
    showScreen('panel-screen');
    requestWakeLock();

    // Audio (opcional, conforme config do painel)
    const audio = panelConfig.audioEnabled ? new PanelAudio({ enabled: true }) : null;

    // View
    const host = $('panel-root');
    const view = await mountPanelView(host, { panelConfig, meta });

    // Core
    const core = new PanelCore({
        db, instId, panelConfig,
        onUpdate: (state, deltas) => {
            view.update(state);
            if (audio && deltas.newCall) audio.enqueueCall(deltas.newCall);
            if (deltas.command) {
                if (deltas.command.type === 'REFRESH') window.location.reload();
                if (deltas.command.type === 'GLOBAL_ALERT') showGlobalAlert(deltas.command.text);
            }
        },
    });
    await core.start();
}

boot();
