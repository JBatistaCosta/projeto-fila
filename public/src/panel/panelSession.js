// src/panel/panelSession.js
// Estratégias para obter um `panelConfig` (e meta inst/local) para o motor de painel.
//   • PairedSession  → standalone TV: pareamento via tv_pairings/{deviceId}
//   • SpaSession     → modal Painel embutido no SPA: lê doc panels/{panelId}

import {
    doc, getDoc, setDoc, updateDoc, onSnapshot, serverTimestamp,
    collection, query, where, getDocs, limit,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const CODE_TTL_MS = 5 * 60 * 1000;
const CODE_GEN_MAX_ATTEMPTS = 5;

function generateDeviceId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
function generateCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

// Sorteia um código de 6 dígitos garantindo que nenhum OUTRO dispositivo o esteja
// usando como PENDING no momento. Sem isso, duas TVs podiam coincidentemente gerar
// o mesmo código; como o pareamento busca por code+status==PENDING com limit(1), o
// admin podia acabar vinculando o painel errado sem nenhum aviso.
async function _generateUniqueCode(db, deviceId) {
    for (let attempt = 0; attempt < CODE_GEN_MAX_ATTEMPTS; attempt++) {
        const code = generateCode();
        try {
            const snap = await getDocs(query(
                collection(db, 'tv_pairings'),
                where('code', '==', code),
                where('status', '==', 'PENDING'),
                limit(2),
            ));
            const collides = snap.docs.some((d) => d.id !== deviceId);
            if (!collides) return code;
        } catch (e) {
            console.warn('[PairedSession] collision check failed, using code anyway:', e);
            return code;
        }
    }
    return generateCode();
}

// ─── Sintetiza um panelConfig "model2" a partir de linked_location_ids legados ──
function _legacyConfig(pairData) {
    return {
        layout: 'model2',
        name: pairData.locationName || 'Painel',
        queueIds: [],
        _legacyLocationIds: pairData.linked_location_ids || [],
        historyLimit: 5,
        showTicker: true,
        showClock: true,
        audioEnabled: false,
        listenCommands: true,
    };
}

async function _loadPanelDoc(db, instId, panelId) {
    if (!panelId || !instId) return null;
    try {
        const snap = await getDoc(doc(db, `institutions/${instId}/panels`, panelId));
        if (!snap.exists()) return null;
        return { id: snap.id, ...snap.data() };
    } catch (e) {
        console.warn('[PanelSession] _loadPanelDoc:', e);
        return null;
    }
}

// ════════════════════════════════════════════════════════════════════════════
// PairedSession — TV standalone
// ════════════════════════════════════════════════════════════════════════════
export class PairedSession {
    constructor({ db, ui } = {}) {
        this.db = db;
        // { showCode(code, deviceId), showQR(payload), onLinked(), onCountdown(remainingMs) }
        this.ui = ui || {};
        this.deviceId = null;
        this.pairingCode = null;
        this._unsubPair = null;
        this._countdownInterval = null;
    }

    /** Stop countdown interval and snapshot listener. */
    stop() {
        if (this._countdownInterval) { clearInterval(this._countdownInterval); this._countdownInterval = null; }
        if (this._unsubPair) { this._unsubPair(); this._unsubPair = null; }
    }

    /** Resolve com { instId, panelConfig, meta } quando o pareamento estiver LINKED. */
    async getConfig() {
        // Tenta usar config persistida primeiro
        const savedDeviceId = localStorage.getItem('tv_device_id');
        if (savedDeviceId) {
            this.deviceId = savedDeviceId;
            try {
                const pairSnap = await getDoc(doc(this.db, 'tv_pairings', this.deviceId));
                if (pairSnap.exists() && pairSnap.data().status === 'LINKED') {
                    return await this._buildFromPairData(pairSnap.data());
                }
            } catch (_) { /* fall through to pairing */ }
        }

        // Caminho de pareamento — bloqueia até LINKED
        return await this._startPairing();
    }

    async _buildFromPairData(data) {
        const instId = data.institution_id;
        let panelConfig = null;
        if (data.panelId) {
            panelConfig = await _loadPanelDoc(this.db, instId, data.panelId);
        }

        if (!panelConfig) {
            panelConfig = _legacyConfig(data);
        } else {
            panelConfig = {
                ...panelConfig,
                listenCommands: true,
                _legacyLocationIds: data.linked_location_ids || []
            };  // INJEÇÃO CRÍTICA: Garante que as salas vinculadas à TV no pareamento
            // sejam repassadas para o Core, mesmo usando um layout moderno.
        }

        // Logos: lê direto de configurations/main (dados sempre atuais).
        // Fallback para os campos snapshot no doc de pareamento (retrocompat).
        let logo1 = data.logo1_url || '';
        let logo2 = data.logo2_url || '';
        try {
            const cfgSnap = await getDoc(doc(this.db, `institutions/${instId}/configurations/main`));
            if (cfgSnap.exists()) {
                logo1 = cfgSnap.data().logo1_url || logo1;
                logo2 = cfgSnap.data().logo2_url || logo2;
            }
        } catch (_) { /* regra pode negar antes do auth propagar — fallback garante resiliência */ }

        return {
            instId,
            panelConfig,
            meta: {
                instName: data.instName || 'Clínica',
                locationName: data.locationName || panelConfig.name || '',
                logo1,
                logo2,
            },
        };
    }

    async _startPairing() {
        // Persiste deviceId
        this.deviceId = localStorage.getItem('tv_device_id');
        if (!this.deviceId) {
            this.deviceId = generateDeviceId();
            localStorage.setItem('tv_device_id', this.deviceId);
        }

        // Reaproveita código válido ou gera novo
        const stored = JSON.parse(localStorage.getItem('tv_pairing_code') || 'null');
        const now = Date.now();
        if (stored && stored.code && (now - stored.createdAt) < CODE_TTL_MS) {
            this.pairingCode = stored.code;
        } else {
            this.pairingCode = await _generateUniqueCode(this.db, this.deviceId);
            localStorage.setItem('tv_pairing_code', JSON.stringify({ code: this.pairingCode, createdAt: now }));
        }

        // Notifica a UI para mostrar o código
        if (typeof this.ui.showCode === 'function') {
            this.ui.showCode(this.pairingCode, this.deviceId);
        }
        if (typeof this.ui.showQR === 'function') {
            await Promise.resolve(this.ui.showQR(`${location.origin}/pair.html?code=${this.pairingCode}`));
        }

        // Grava doc PENDING — verifica existência antes para respeitar regras Firestore:
        // CREATE só aceita todos os campos; UPDATE (Caminho 1) só aceita code+updatedAt.
        try {
            const ref = doc(this.db, 'tv_pairings', this.deviceId);
            const existing = await getDoc(ref);
            if (!existing.exists()) {
                await setDoc(ref, {
                    code: this.pairingCode,
                    deviceId: this.deviceId,
                    status: 'PENDING',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                });
            } else {
                // Documento já existe (PENDING de sessão anterior) — apenas atualiza o código
                await updateDoc(ref, { code: this.pairingCode, updatedAt: serverTimestamp() });
            }
        } catch (e) {
            console.warn('[PairedSession] write pending failed:', e);
        }

        // ── Countdown + auto-renew ────────────────────────────────────────────
        // Variável mutável para que _refreshCode() atualize o ponto de referência do timer
        let codeCreatedAt = JSON.parse(localStorage.getItem('tv_pairing_code') || 'null')?.createdAt || Date.now();
        let _refreshing = false;

        const _refreshCode = async () => {
            this.pairingCode = await _generateUniqueCode(this.db, this.deviceId);
            codeCreatedAt = Date.now(); // reinicia o temporizador no closure
            localStorage.setItem('tv_pairing_code', JSON.stringify({ code: this.pairingCode, createdAt: codeCreatedAt }));
            try {
                // Apenas atualiza code + updatedAt (permitido pela regra UPDATE Caminho 1)
                await updateDoc(doc(this.db, 'tv_pairings', this.deviceId), {
                    code: this.pairingCode,
                    updatedAt: serverTimestamp(),
                });
            } catch (e) { console.warn('[PairedSession] refresh code write failed:', e); }
            if (typeof this.ui.showCode === 'function') this.ui.showCode(this.pairingCode, this.deviceId);
            if (typeof this.ui.showQR === 'function') {
                await Promise.resolve(this.ui.showQR(`${location.origin}/pair.html?code=${this.pairingCode}`));
            }
        };

        if (this._countdownInterval) clearInterval(this._countdownInterval);
        this._countdownInterval = setInterval(async () => {
            const remaining = codeCreatedAt + CODE_TTL_MS - Date.now();
            if (typeof this.ui.onCountdown === 'function') this.ui.onCountdown(Math.max(0, remaining));
            if (remaining <= 0 && !_refreshing) {
                _refreshing = true;
                await _refreshCode();
                _refreshing = false;
            }
        }, 1000);

        // Aguarda LINKED
        return await new Promise((resolve) => {
            const ref = doc(this.db, 'tv_pairings', this.deviceId);
            this._unsubPair = onSnapshot(ref, async (snap) => {
                if (!snap.exists()) return;
                const data = snap.data();
                if (data.status === 'LINKED' && data.institution_id) {
                    this.stop(); // clear interval + unsub
                    if (typeof this.ui.onLinked === 'function') this.ui.onLinked();
                    resolve(await this._buildFromPairData(data));
                }
            });
        });
    }
}

// ════════════════════════════════════════════════════════════════════════════
// SpaSession — modal/preview dentro do SPA
// ════════════════════════════════════════════════════════════════════════════
export class SpaSession {
    constructor({ db, instId, panelId, fallbackName }) {
        this.db = db;
        this.instId = instId;
        this.panelId = panelId;
        this.fallbackName = fallbackName || 'Painel';
    }

    async getConfig() {
        let panelConfig = null;
        if (this.panelId) {
            panelConfig = await _loadPanelDoc(this.db, this.instId, this.panelId);
        }
        if (!panelConfig) {
            // Fallback: painel "aberto" com layout model1, sem filas (mostra todas as chamadas).
            panelConfig = {
                layout: 'model1',
                name: this.fallbackName,
                queueIds: [],
                historyLimit: 8,
                showTicker: false,
                showClock: true,
                audioEnabled: true,
                listenCommands: false,
            };
        }
        return {
            instId: this.instId,
            panelConfig,
            meta: {
                instName: window.state?.config?.nomeInstituicao || '',
                locationName: panelConfig.name || '',
                logo1: window.state?.config?.logo1_url || '',
                logo2: window.state?.config?.logo2_url || '',
            },
        };
    }
}
