// src/tv.js — Smart TV Pairing & Panel Controller (shell unificado)
// Toda a lógica de painel/render/áudio/listeners agora vive em src/panel/*.
// Este arquivo só orquestra: pareamento → instancia PanelCore + PanelView + PanelAudio.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
    getFirestore, doc, updateDoc, deleteDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import {
    getAuth, signInAnonymously, onAuthStateChanged,
    setPersistence, browserLocalPersistence, deleteUser,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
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
        el.classList.remove('code-timer-warning');
        return;
    }
    const totalSec = Math.ceil(remainingMs / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    // Últimos 60s: destaca em âmbar para deixar claro que o código está prestes a
    // renovar — antes o contador ficava discreto o tempo todo e passava
    // despercebido enquanto alguém preenchia o formulário de pareamento.
    el.classList.toggle('code-timer-warning', totalSec <= 60);
    const colorClass = totalSec <= 60 ? 'text-amber-400' : 'text-indigo-400';
    el.innerHTML = `Renova em <span class="font-mono ${colorClass}">${m}:${s}</span>`;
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
// 1. Apaga o doc tv_pairings/{deviceId} do Firestore (remove do painel admin)
// 2. Deleta o usuário anônimo do Firebase Auth (evita acúmulo)
// 3. Limpa localStorage e recarrega → novo boot gera novo deviceId + novo anônimo
window.unpairTvDevice = async function () {
    const ok = window.confirm(
        'Desparear esta TV?\n\n' +
        'O painel voltará à tela de QR Code e será necessário parear novamente no painel administrativo.'
    );
    if (!ok) return;

    const deviceId = localStorage.getItem('tv_device_id');

    // 1. Remove o documento de pareamento do Firestore
    if (deviceId) {
        try {
            await deleteDoc(doc(db, 'tv_pairings', deviceId));
        } catch (e) {
            console.warn('[tv.js] unpair: deleteDoc failed:', e.message);
        }
    }

    // 2. Deleta o usuário anônimo (libera quota no Firebase Auth)
    if (auth.currentUser) {
        try {
            await deleteUser(auth.currentUser);
        } catch (e) {
            console.warn('[tv.js] unpair: deleteUser failed:', e.message);
        }
    }

    // 3. Limpa estado local e reinicia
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

    // ── Registrar anonUid no doc de pareamento ──────────────────────────────
    // Permite que a TV apague o próprio doc no despareamento (regra Firestore
    // valida request.auth.uid == resource.data.anonUid).
    // Também serve como heartbeat de "última vez que a TV esteve ativa".
    const _deviceId = localStorage.getItem('tv_device_id');
    if (_deviceId && auth.currentUser) {
        updateDoc(doc(db, 'tv_pairings', _deviceId), {
            anonUid:  auth.currentUser.uid,
            lastSeen: serverTimestamp(),
        }).catch(() => { /* non-critical */ });
    }
    requestWakeLock();

    // Audio (opcional, conforme config do painel)
    const audio = panelConfig.audioEnabled ? new PanelAudio({ enabled: true }) : null;

    // ── Overlay de ativação de áudio ─────────────────────────────────────────
    // Navegadores bloqueiam autoplay até o primeiro gesto do usuário.
    // Exibimos um botão translúcido para desbloquear AudioContext + SpeechSynthesis.
    if (audio) {
        const overlay = $('audio-unlock-overlay');
        if (overlay) {
            overlay.classList.remove('hidden');

            window.unlockPanelAudio = function () {
                // 1. Desbloqueia Web Audio API (para o sino mp3)
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) {
                    try { const ctx = new AudioCtx(); ctx.resume(); } catch (_) {}
                }
                // 2. Desbloqueia SpeechSynthesis (TTS — especialmente Safari/iOS)
                if (window.speechSynthesis) {
                    const u = new SpeechSynthesisUtterance('');
                    u.volume = 0;
                    window.speechSynthesis.speak(u);
                }
                // 3. Esconde o overlay
                overlay.classList.add('hidden');
                console.log('[tv.js] Áudio desbloqueado pelo usuário.');
            };
        }
    }

    // View
    const host = $('panel-root');
    const view = await mountPanelView(host, { panelConfig, meta });

    // Core
    const core = new PanelCore({
        db, instId, panelConfig,
        onUpdate: (state, deltas) => {
            view.update(state);
            if (audio && deltas.newCall) audio.enqueueCall(deltas.newCall);
            // Avisos institucionais (currentAnnouncement) já eram exibidos visualmente
            // via view.update(), mas nunca eram falados — PanelAudio.enqueueAnnouncement()
            // existe desde sempre, só nunca era chamado aqui.
            if (audio && deltas.newAnnouncement?.text) {
                audio.enqueueAnnouncement(deltas.newAnnouncement.text);
            }
            if (deltas.command) {
                if (deltas.command.type === 'REFRESH') {
                    // Hard-reload: cache-bust param forces browser to re-download all assets
                    const base = window.location.pathname + window.location.search.replace(/[?&]r=\d+/, '');
                    const sep  = base.includes('?') ? '&' : '?';
                    window.location.href = base + sep + 'r=' + Date.now();
                }
                if (deltas.command.type === 'GLOBAL_ALERT') showGlobalAlert(deltas.command.text);
                if (deltas.command.type === 'AUDIO_PROMPT') {
                    const overlay = $('audio-unlock-overlay');
                    if (overlay) overlay.classList.remove('hidden');
                }
            }
        },
    });
    await core.start();
}

boot();
