// src/tv.js — Smart TV Pairing & Panel Controller (shell unificado)
// Toda a lógica de painel/render/áudio/listeners agora vive em src/panel/*.
// Este arquivo só orquestra: pareamento → instancia PanelCore + PanelView + PanelAudio.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { getAuth, signInAnonymously, onAuthStateChanged, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { firebaseConfig } from './config/firebase.js';

import { PairedSession }   from './panel/panelSession.js';
import { PanelCore }       from './panel/panelCore.js';
import { mountPanelView }  from './panel/panelView.js';
import { PanelAudio }      from './panel/panelAudio.js';

const app  = initializeApp(firebaseConfig, 'tv-panel');
const db   = getFirestore(app);
const auth = getAuth(app);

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

function renderQR(text) {
    const container = $('qrcode-container');
    if (!container || typeof QRCode === 'undefined') {
        console.warn('[tv.js] renderQR: container ou QRCode indisponível');
        return;
    }
    container.innerHTML = ''; // limpa QR anterior
    try {
        new QRCode(container, {
            text,
            width: 200,
            height: 200,
            colorDark: '#a5b4fc',
            colorLight: '#0f172a',
            correctLevel: QRCode.CorrectLevel.M,
        });
    } catch (e) {
        console.warn('[tv.js] renderQR error:', e);
    }
}

function updateCountdown(remainingMs) {
    const el = $('code-timer');
    if (!el) return;
    if (remainingMs <= 0) {
        el.textContent = 'A renovar…';
        return;
    }
    const totalSec = Math.ceil(remainingMs / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    el.innerHTML = `Renova em <span class="font-mono text-indigo-400">${m}:${s}</span>`;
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

// ── Desparear TV (do lado do dispositivo) ───────────────────────────────────
// Limpa o vínculo local e recarrega para voltar ao QR Code.
// O doc `tv_pairings/{oldDeviceId}` fica LINKED em Firestore (o ADM pode
// remover pelo painel de administração de TVs). Um novo deviceId é gerado
// no próximo boot, iniciando novo pareamento.
window.unpairTvDevice = async function () {
    const ok = window.confirm(
        'Desparear esta TV?\n\n' +
        'O painel voltará à tela de QR Code e será necessário parear novamente no painel administrativo.'
    );
    if (!ok) return;
    try {
        localStorage.removeItem('tv_device_id');
        localStorage.removeItem('tv_pairing_code');
    } catch (_) { /* ignore */ }
    window.location.reload();
};

// ── Boot ────────────────────────────────────────────────────────────────────
async function boot() {
    showScreen('pairing-screen');

    // ── Autenticação anônima persistente ────────────────────────────────────
    // A TV recebe um auth.uid para passar pelas regras Firestore
    // (patients, currentAnnouncement exigem request.auth != null).
    // - browserLocalPersistence: mantém a sessão anônima entre reloads/reboots
    //   do browser, sem que o token expire ou seja descartado por inatividade.
    // - Guard no onAuthStateChanged: se por qualquer motivo o auth.currentUser
    //   virar null (token revogado, limpeza de storage, etc.), re-autentica
    //   automaticamente sem intervenção humana. A TV nunca perde o acesso ao
    //   Firestore por inatividade.
    try {
        await setPersistence(auth, browserLocalPersistence);
        await signInAnonymously(auth);
        // Aguarda o auth state propagar antes de tocar em Firestore
        await new Promise((resolve) => {
            const unsub = onAuthStateChanged(auth, (user) => {
                if (user) { unsub(); resolve(); }
            });
        });
    } catch (err) {
        console.error('[tv.js] signInAnonymously failed:', err);
        const idEl = $('device-id-label');
        if (idEl) idEl.textContent = 'Erro de autenticação — contate o suporte.';
    }

    // Guard permanente: re-autentica silenciosamente se o auth state cair.
    // Garante que a TV funcione 24/7 sem logout por inatividade.
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            console.warn('[tv.js] auth state perdido — re-autenticando anonimamente…');
            try { await signInAnonymously(auth); } catch (_) { /* sem-op */ }
        }
    });

    const session = new PairedSession({
        db,
        ui: {
            showCode: (code, deviceId) => {
                const codeEl = $('pairing-code');
                if (codeEl) codeEl.textContent = code;
                const idEl = $('device-id-label');
                if (idEl) idEl.textContent = `ID: ${deviceId.slice(0, 12)}…`;
            },
            showQR: (payload) => {
                renderQR(payload);
                const linkEl = $('pair-link-label');
                if (linkEl) linkEl.textContent = payload;
            },
            onCountdown: (remainingMs) => updateCountdown(remainingMs),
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
