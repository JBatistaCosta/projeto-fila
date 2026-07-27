// src/panel/panelCore.js
// Motor de assinaturas Firestore para um painel de chamadas.
// Carrega filas (queues) → assina patients → emite onUpdate({...}, deltas).
// Emite também o anúncio atual e comandos remotos (REFRESH/globalAlert).

import {
    collection, doc, onSnapshot, getDocs, query, where,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { getQueueIdForPatient, buildCallDest } from './roomResolver.js';

const MAX_HISTORY_DEFAULT = 8;

// Firestore Timestamp só tem resolução de segundos em `.seconds` — duas chamadas
// no mesmo segundo (comum quando mais de um atendente chama pacientes quase ao
// mesmo tempo) empatam na comparação e o desempate por nanossegundos é perdido.
// Usa milissegundos completos (seconds*1000 + nanoseconds/1e6) para comparar/
// ordenar chamados com precisão real, evitando que uma chamada mais nova deixe
// de ser detectada como "nova" (e portanto nunca seja anunciada/exibida).
function _tsMs(ts) {
    if (!ts) return 0;
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000 + (ts.nanoseconds || 0) / 1e6;
    return 0;
}

export class PanelCore {
    /**
     * @param {object} args
     * @param {import('firebase/firestore').Firestore} args.db
     * @param {string} args.instId
     * @param {object} args.panelConfig - { queueIds[], historyLimit, listenCommands? }
     * @param {(state, deltas) => void} args.onUpdate
     */
    constructor({ db, instId, panelConfig, onUpdate }) {
        this.db = db;
        this.instId = instId;
        this.cfg = panelConfig || {};
        this.onUpdate = onUpdate || (() => { });
        this._unsubs = [];
        this._queues = [];     // [{ id, callerLocationIds, _legacyLocationIds }]
        this._lastCallId = null;
        this._history = [];
        this._currentCall = null;
        this._announcement = null;
        this._waitingCount = 0;
        this._lastCommandTs = null;
        this._callDisplayTimer = null; // timer de auto-reset do display
    }

    async start() {
        if (!this.db || !this.instId) {
            console.warn('[PanelCore] missing db or instId');
            return;
        }
        await this._loadQueues();
        this._subscribePatients();
        this._subscribeAnnouncement();
        if (this.cfg.listenCommands) this._subscribeCommands();
    }

    stop() {
        for (const u of this._unsubs) { try { u(); } catch (_) { } }
        this._unsubs = [];
        if (this._callDisplayTimer) { clearTimeout(this._callDisplayTimer); this._callDisplayTimer = null; }
    }

    // ── Filas (snapshot único na boot — refresh periódico opcional) ─────────
    async _loadQueues() {
        const queueIds = Array.isArray(this.cfg.queueIds) ? this.cfg.queueIds : [];

        // Modo retrocompat: a TV antiga não tem queueIds, mas tem _legacyLocationIds
        // já injetado pelo PanelSession.
        if (queueIds.length === 0 && Array.isArray(this.cfg._legacyLocationIds) && this.cfg._legacyLocationIds.length > 0) {
            this._queues = [{
                id: '__legacy__',
                callerLocationIds: [],
                _legacyLocationIds: this.cfg._legacyLocationIds,
            }];
            return;
        }

        if (queueIds.length === 0) {
            // Sem filas configuradas → painel "aberto" (mostra todas as chamadas).
            this._queues = [{ id: '__all__', callerLocationIds: [] }];
            return;
        }

        try {
            const snap = await getDocs(collection(this.db, `institutions/${this.instId}/queues`));
            const matched = snap.docs
                .filter(d => queueIds.includes(d.id))
                .map(d => ({ id: d.id, ...d.data() }));

            if (matched.length === 0) {
                // queueIds configurados, mas NENHUM bateu com filas existentes (ex: fila
                // renomeada/excluída após a configuração do painel). Sem este fallback,
                // getQueueIdForPatient() retorna null para TODO paciente (this._queues
                // vazio) e o painel fica mudo/parado — sem chamado, sem áudio, sem erro
                // visível — em vez de cair para "painel aberto" como no caso sem config.
                console.warn(
                    `[PanelCore] queueIds configurados (${queueIds.join(', ')}) não correspondem a nenhuma fila existente em institutions/${this.instId}/queues — caindo para painel aberto (mostra todas as chamadas).`
                );
                this._queues = [{ id: '__all__', callerLocationIds: [] }];
                return;
            }

            this._queues = matched;
        } catch (e) {
            console.warn('[PanelCore] failed to load queues:', e);
            this._queues = [{ id: '__all__', callerLocationIds: [] }];
        }
    }

    // ── Patients (current call + history + waiting count) ───────────────────
    _subscribePatients() {
        // TTL do display: chamado fica visível na TV por no máximo CALL_DISPLAY_TTL_MS.
        // Após esse tempo o painel volta ao estado idle — sem alterar o Firestore.
        // Configurável via panelConfig.callDisplayTtlSec (default 30s).
        const CALL_DISPLAY_TTL_MS = (this.cfg.callDisplayTtlSec ?? 30) * 1000;

        // Subscription: chamadas ativas — filtra por prefixo de status, sem limit
        // nem orderBy extra (evita índice composto). Ordenação feita client-side.
        // Isso garante que um chamado ativo NUNCA seja perdido por causa de limit.
        const qActive = query(
            collection(this.db, `institutions/${this.instId}/patients`),
            where('status', '>=', 'chamado-'),
            where('status', '<=', 'chamado-\uf8ff')
        );

        const unsub = onSnapshot(qActive, (snap) => {
            const called = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(p => !p.isDeleted)
                .filter(p => getQueueIdForPatient(p, this._queues) !== null)
                // Ordenação client-side por callTimestamp desc (mais recente primeiro)
                .sort((a, b) => _tsMs(b.callTimestamp) - _tsMs(a.callTimestamp));

            // Sem chamados ativos → limpa display e cancela timer
            if (called.length === 0) {
                if (this._callDisplayTimer) { clearTimeout(this._callDisplayTimer); this._callDisplayTimer = null; }
                if (this._currentCall !== null) { this._currentCall = null; this._emit({}); }
                return;
            }

            const top = called[0];

            // ── TTL check ──────────────────────────────────────────────────────
            // Calcula quanto tempo falta para o display expirar.
            // Se callTimestamp não estiver disponível (serverTimestamp pendente),
            // assume chamada recentíssima e usa o TTL completo.
            const topAgeMs = top.callTimestamp
                ? (Date.now() - _tsMs(top.callTimestamp))
                : 0;
            const displayRemainingMs = CALL_DISPLAY_TTL_MS - topAgeMs;

            if (displayRemainingMs <= 0) {
                // Chamada já expirou (TV reiniciou após o TTL, ou chegou tarde)
                if (this._callDisplayTimer) { clearTimeout(this._callDisplayTimer); this._callDisplayTimer = null; }
                if (this._currentCall !== null) { this._currentCall = null; this._emit({}); }
                return;
            }

            const isNew = top.id !== this._lastCallId
                || _tsMs(top.callTimestamp) > _tsMs(this._currentCall?.callTimestamp);

            this._currentCall = top;

            // Renova o timer sempre que chega uma atualização do snapshot
            if (this._callDisplayTimer) clearTimeout(this._callDisplayTimer);
            this._callDisplayTimer = setTimeout(() => {
                // Só limpa se ainda for o mesmo chamado (não foi substituído)
                if (this._currentCall?.id === top.id) {
                    this._currentCall = null;
                    this._emit({});
                }
                this._callDisplayTimer = null;
            }, displayRemainingMs);

            if (isNew) {
                this._lastCallId = top.id;
                this._pushHistory(top);
                this._emit({ newCall: top });
            } else {
                this._emit({});
            }
        }, (err) => console.warn('[PanelCore] patients onSnapshot error:', err));
        this._unsubs.push(unsub);

        // Contagem de espera (todos da instituição com status aguardando-*)
        const qAll = collection(this.db, `institutions/${this.instId}/patients`);
        const unsubAll = onSnapshot(qAll, (snap) => {
            this._waitingCount = snap.docs.filter(d => {
                const data = d.data();
                return (data.status || '').startsWith('aguardando-') && !data.isDeleted;
            }).length;
            this._emit({});
            // Reavalia janela de reload seguro sempre que a fila mudar
            this._scheduleTVReload();
        }, () => { });
        this._unsubs.push(unsubAll);

        // Verificador de versão para painel TV (Opção A — reload na janela de silêncio)
        this._tvVersion    = null;
        this._tvHasUpdate  = false;
        this._tvIdleTimer  = null;
        this._checkTVVersion();
        setInterval(() => this._checkTVVersion(), 5 * 60 * 1000);
    }

    async _checkTVVersion() {
        try {
            const r = await fetch(`/version.json?_=${Date.now()}`);
            if (!r.ok) return;
            const { version } = await r.json();
            if (!this._tvVersion) { this._tvVersion = version; return; }
            if (version === this._tvVersion) return;
            this._tvHasUpdate = true;
            this._scheduleTVReload();
        } catch (_) { /* rede indisponível — tenta no próximo ciclo */ }
    }

    _scheduleTVReload() {
        if (!this._tvHasUpdate) return;
        clearTimeout(this._tvIdleTimer);

        if (this._waitingCount > 0) {
            // Fila ocupada — aguarda próxima mudança da fila para reavaliação
            return;
        }

        // Fila vazia: agenda reload após 3 min de silêncio
        this._tvIdleTimer = setTimeout(() => {
            if (this._waitingCount === 0) location.reload();
        }, 3 * 60 * 1000);
    }

    _pushHistory(patient) {
        const limit = this.cfg.historyLimit || MAX_HISTORY_DEFAULT;
        const dest = buildCallDest(patient);
        const now = new Date();
        const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const ticket = patient.queueTicket || patient.ticket || (patient.id || '').slice(-4).toUpperCase();
        // evita duplicar item se o mesmo ticket for re-disparado em sequência
        if (this._history.length > 0 && this._history[0].id === patient.id) return;
        this._history.unshift({
            id: patient.id,
            name: patient.name || '—',
            destination: dest,
            ticket,
            time,
        });
        if (this._history.length > limit) this._history.pop();
    }

    // ── Anúncio institucional em tempo real ─────────────────────────────────
    _subscribeAnnouncement() {
        const ANNOUNCEMENT_TTL_MS = 60_000; // 60s — documento mais antigo que isso é ignorado
        const ref = doc(this.db, `institutions/${this.instId}/currentAnnouncement/latest`);
        const unsub = onSnapshot(ref, (snap) => {
            if (!snap.exists()) { this._announcement = null; this._emit({}); return; }
            const data = snap.data();
            // Verificação de TTL: se createdAt existir e o aviso já tiver mais de 60s,
            // trata como expirado (defensivo — main.js já deleta após 30s, mas cobre
            // o caso de reboot da TV ou aviso gerado por versão anterior do SPA).
            const createdSec = data.createdAt?.seconds ?? 0;
            const ageSec = createdSec > 0 ? (Date.now() / 1000 - createdSec) : 0;
            if (ageSec > ANNOUNCEMENT_TTL_MS / 1000) {
                if (this._announcement !== null) { this._announcement = null; this._emit({}); }
                return;
            }
            this._announcement = data;
            this._emit({ newAnnouncement: this._announcement });
        }, () => { });
        this._unsubs.push(unsub);
    }

    // ── Comandos remotos (opcional) ─────────────────────────────────────────
    _subscribeCommands() {
        const ref = doc(this.db, `institutions/${this.instId}/configurations/tv_commands`);
        const unsub = onSnapshot(ref, (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            const ts = data.timestamp?.seconds ?? 0;
            if (data.lastCommand === 'REFRESH') {
                if (this._lastCommandTs !== null && ts > this._lastCommandTs) {
                    this._emit({ command: { type: 'REFRESH' } });
                }
                this._lastCommandTs = ts;
            } else if (data.lastCommand === 'AUDIO_PROMPT') {
                if (this._lastCommandTs !== null && ts > this._lastCommandTs) {
                    this._emit({ command: { type: 'AUDIO_PROMPT' } });
                }
                this._lastCommandTs = ts;
            } else if (this._lastCommandTs === null) {
                this._lastCommandTs = ts;
            }
            const alertText = (data.globalAlert || '').trim();
            const alertTs = data.alertTimestamp?.seconds ?? 0;
            if (alertText && alertTs) {
                this._emit({ command: { type: 'GLOBAL_ALERT', text: alertText, ts: alertTs } });
            }
        }, () => { });
        this._unsubs.push(unsub);
    }

    _emit(deltas) {
        this.onUpdate({
            currentCall: this._currentCall,
            history: this._history.slice(),
            announcement: this._announcement,
            waitingCount: this._waitingCount,
        }, deltas || {});
    }
}
