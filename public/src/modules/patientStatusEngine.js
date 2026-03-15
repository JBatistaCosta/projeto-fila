// patientStatusEngine.js v2
// Motor de status de pacientes com suporte a plugins de setores customizados.

import { db, state } from '../core/firebaseConfig.js';
import {
    doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc,
    collection, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ─── STATUS CONSTANTS ────────────────────────────────────────────────────────────
export const STATUS = {
    // Triagem
    AWAITING_TRIAGE:           'aguardando-triagem',
    CALLED_TRIAGE:             'chamado-triagem',
    IN_TRIAGE:                 'em-triagem',

    // Atendimento médico
    AWAITING_APPOINTMENT:      'aguardando-atendimento',
    CALLED_DOCTOR:             'chamado-medico',
    IN_APPOINTMENT:            'em-atendimento',

    // Retorno
    AWAITING_RETURN:           'aguardando-retorno',
    CALLED_RETURN:             'chamado-retorno',
    IN_RETURN:                 'em-retorno',

    // Radiologia ambulatorial
    AWAITING_RX_AMBULATORIAL:  'aguardando-rx-ambulatorial',
    CALLED_RX_AMBULATORIAL:    'chamado-rx-ambulatorial',
    IN_RX_AMBULATORIAL:        'em-rx-ambulatorial',

    // Radiologia hospitalar
    AWAITING_RX_HOSPITALAR:    'aguardando-rx-hospitalar',
    CALLED_RX_HOSPITALAR:      'chamado-rx-hospitalar',
    IN_RX_HOSPITALAR:          'em-rx-hospitalar',

    // Internamento e Enfermaria
    AWAITING_ADMISSION:        'aguardando-internamento',
    IN_NURSING:                'em-enfermaria',

    // Terminais
    DISCHARGED:                'atendido',
    EVASION:                   'evadido',
    DISCHARGED_RX:             'atendido-rx',
    ADMITTED:                  'internado',
    DISCHARGED_NURSING:        'alta-enfermaria',
    DISCHARGED_INPATIENT:      'alta-internamento',
    NO_SHOW_TRIAGE:            'nao-compareceu-triagem',
    NO_SHOW_DOCTOR:            'nao-compareceu-medico',
    NO_SHOW_RX:                'nao-compareceu-rx',
    CANCELLED_USER:            'cancelado-usuario',
};

// ─── CORE GRAPH (statuses e transitions fixos do sistema) ────────────────────────
const CORE_STATUSES = [
    { slug: STATUS.AWAITING_TRIAGE,          label: 'Aguardando Triagem',            isTerminal: false },
    { slug: STATUS.CALLED_TRIAGE,            label: 'Chamado para Triagem',          isTerminal: false },
    { slug: STATUS.IN_TRIAGE,                label: 'Em Triagem',                    isTerminal: false },
    { slug: STATUS.AWAITING_APPOINTMENT,     label: 'Aguardando Atendimento',        isTerminal: false },
    { slug: STATUS.CALLED_DOCTOR,            label: 'Chamado Médico',                isTerminal: false },
    { slug: STATUS.IN_APPOINTMENT,           label: 'Em Atendimento',                isTerminal: false },
    { slug: STATUS.AWAITING_RETURN,          label: 'Aguardando Retorno',            isTerminal: false },
    { slug: STATUS.CALLED_RETURN,            label: 'Chamado Retorno',               isTerminal: false },
    { slug: STATUS.IN_RETURN,                label: 'Em Retorno',                    isTerminal: false },
    { slug: STATUS.AWAITING_RX_AMBULATORIAL, label: 'Aguardando Radiologia',         isTerminal: false },
    { slug: STATUS.CALLED_RX_AMBULATORIAL,   label: 'Chamado Radiologia',            isTerminal: false },
    { slug: STATUS.IN_RX_AMBULATORIAL,       label: 'Em Radiologia',                 isTerminal: false },
    { slug: STATUS.AWAITING_RX_HOSPITALAR,   label: 'Aguardando Radiologia (Hosp.)', isTerminal: false },
    { slug: STATUS.CALLED_RX_HOSPITALAR,     label: 'Chamado Radiologia (Hosp.)',    isTerminal: false },
    { slug: STATUS.IN_RX_HOSPITALAR,         label: 'Em Radiologia (Hosp.)',         isTerminal: false },
    { slug: STATUS.AWAITING_ADMISSION,       label: 'Aguardando Internamento',       isTerminal: false },
    { slug: STATUS.IN_NURSING,               label: 'Em Enfermaria/Observação',      isTerminal: false },
    { slug: STATUS.DISCHARGED,               label: 'Alta Médica',                   isTerminal: true  },
    { slug: STATUS.EVASION,                  label: 'Evasão',                        isTerminal: true  },
    { slug: STATUS.DISCHARGED_RX,            label: 'Atendido Radiologia',           isTerminal: true  },
    { slug: STATUS.ADMITTED,                 label: 'Internado',                     isTerminal: true  },
    { slug: STATUS.DISCHARGED_NURSING,       label: 'Alta Enfermaria',               isTerminal: true  },
    { slug: STATUS.DISCHARGED_INPATIENT,     label: 'Alta Internamento',             isTerminal: true  },
    { slug: STATUS.NO_SHOW_TRIAGE,           label: 'Não Compareceu (Triagem)',      isTerminal: true  },
    { slug: STATUS.NO_SHOW_DOCTOR,           label: 'Não Compareceu (Médico)',       isTerminal: true  },
    { slug: STATUS.NO_SHOW_RX,               label: 'Não Compareceu (Radiologia)',   isTerminal: true  },
    { slug: STATUS.CANCELLED_USER,           label: 'Cancelado',                     isTerminal: true  },
];

const CORE_TRANSITIONS = [
    // Triagem
    { from: STATUS.AWAITING_TRIAGE,          to: STATUS.CALLED_TRIAGE },
    { from: STATUS.CALLED_TRIAGE,            to: STATUS.IN_TRIAGE },
    { from: STATUS.CALLED_TRIAGE,            to: STATUS.AWAITING_TRIAGE },
    { from: STATUS.IN_TRIAGE,                to: STATUS.AWAITING_APPOINTMENT },
    { from: STATUS.IN_TRIAGE,                to: STATUS.AWAITING_TRIAGE },
    // Médico
    { from: STATUS.AWAITING_APPOINTMENT,     to: STATUS.CALLED_DOCTOR },
    { from: STATUS.CALLED_DOCTOR,            to: STATUS.IN_APPOINTMENT },
    { from: STATUS.CALLED_DOCTOR,            to: STATUS.AWAITING_APPOINTMENT },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.DISCHARGED },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.EVASION },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.AWAITING_RX_HOSPITALAR },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.AWAITING_ADMISSION },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.IN_NURSING },
    { from: STATUS.IN_APPOINTMENT,           to: STATUS.AWAITING_APPOINTMENT },
    // Retorno
    { from: STATUS.AWAITING_RETURN,          to: STATUS.CALLED_RETURN },
    { from: STATUS.CALLED_RETURN,            to: STATUS.IN_RETURN },
    { from: STATUS.CALLED_RETURN,            to: STATUS.AWAITING_RETURN },
    { from: STATUS.IN_RETURN,                to: STATUS.DISCHARGED },
    { from: STATUS.IN_RETURN,                to: STATUS.EVASION },
    { from: STATUS.IN_RETURN,                to: STATUS.AWAITING_RX_HOSPITALAR },
    { from: STATUS.IN_RETURN,                to: STATUS.AWAITING_ADMISSION },
    { from: STATUS.IN_RETURN,                to: STATUS.IN_NURSING },
    { from: STATUS.IN_RETURN,                to: STATUS.AWAITING_RETURN },
    // Radiologia ambulatorial
    { from: STATUS.AWAITING_RX_AMBULATORIAL, to: STATUS.CALLED_RX_AMBULATORIAL },
    { from: STATUS.CALLED_RX_AMBULATORIAL,   to: STATUS.IN_RX_AMBULATORIAL },
    { from: STATUS.CALLED_RX_AMBULATORIAL,   to: STATUS.AWAITING_RX_AMBULATORIAL },
    { from: STATUS.IN_RX_AMBULATORIAL,       to: STATUS.DISCHARGED_RX },
    { from: STATUS.IN_RX_AMBULATORIAL,       to: STATUS.AWAITING_TRIAGE },
    { from: STATUS.IN_RX_AMBULATORIAL,       to: STATUS.AWAITING_RETURN },
    // Radiologia hospitalar
    { from: STATUS.AWAITING_RX_HOSPITALAR,   to: STATUS.CALLED_RX_HOSPITALAR },
    { from: STATUS.CALLED_RX_HOSPITALAR,     to: STATUS.IN_RX_HOSPITALAR },
    { from: STATUS.CALLED_RX_HOSPITALAR,     to: STATUS.AWAITING_RX_HOSPITALAR },
    { from: STATUS.IN_RX_HOSPITALAR,         to: STATUS.DISCHARGED_RX },
    { from: STATUS.IN_RX_HOSPITALAR,         to: STATUS.AWAITING_TRIAGE },
    { from: STATUS.IN_RX_HOSPITALAR,         to: STATUS.AWAITING_RETURN },
    // Enfermaria
    { from: STATUS.IN_NURSING,               to: STATUS.AWAITING_RETURN },
    { from: STATUS.IN_NURSING,               to: STATUS.DISCHARGED_NURSING },
    // Internamento
    { from: STATUS.AWAITING_ADMISSION,       to: STATUS.ADMITTED },
];

// ─── ENGINE CLASS ────────────────────────────────────────────────────────────────
class _StatusEngine {
    constructor() {
        this._statusMap = new Map();    // slug → { label, isTerminal }
        this._transitionMap = new Map(); // fromSlug → Set<toSlug>
        this._plugins = [];

        for (const s of CORE_STATUSES) {
            this._statusMap.set(s.slug, { label: s.label, isTerminal: s.isTerminal });
        }
        for (const t of CORE_TRANSITIONS) {
            if (!this._transitionMap.has(t.from)) {
                this._transitionMap.set(t.from, new Set());
            }
            this._transitionMap.get(t.from).add(t.to);
        }
    }

    // ── Plugin loading ──────────────────────────────────────────────────────────
    async loadAllPlugins() {
        if (!state.establishmentId) return;
        try {
            const col = collection(db, `institutions/${state.establishmentId}/custom_workflows`);
            const snap = await getDocs(col);
            for (const pluginDoc of snap.docs) {
                const data = pluginDoc.data();
                if (!data.enabled) continue;
                this._loadPlugin(data);
            }
            console.log(`[StatusEngine] Carregados ${snap.size} workflow(s) customizado(s).`);
        } catch (e) {
            console.warn('[StatusEngine] Falha ao carregar plugins (custom_workflows):', e);
        }
    }

    _loadPlugin(pluginData) {
        for (const s of (pluginData.statuses || [])) {
            if (!this._statusMap.has(s.slug)) {
                this._statusMap.set(s.slug, { label: s.label, isTerminal: !!s.isTerminal });
            }
        }
        for (const t of (pluginData.transitions || [])) {
            if (!this._transitionMap.has(t.from)) this._transitionMap.set(t.from, new Set());
            this._transitionMap.get(t.from).add(t.to);
        }
        for (const ep of (pluginData.entryPoints || [])) {
            if (!this._transitionMap.has(ep.from)) this._transitionMap.set(ep.from, new Set());
            this._transitionMap.get(ep.from).add(ep.to);
        }
        this._plugins.push({
            sectorCode: pluginData.sectorCode,
            sectorName: pluginData.sectorName,
        });
    }

    // ── Graph queries ───────────────────────────────────────────────────────────
    isTerminal(slug) {
        const info = this._statusMap.get(slug);
        return info ? info.isTerminal : false;
    }

    canTransition(from, to) {
        const targets = this._transitionMap.get(from);
        return targets ? targets.has(to) : false;
    }

    getAllowedTransitions(fromStatus) {
        const targets = this._transitionMap.get(fromStatus);
        return targets ? [...targets] : [];
    }

    getStatusLabel(slug) {
        const info = this._statusMap.get(slug);
        return info ? info.label : slug;
    }

    inspectGraph() {
        return {
            statuses: [...this._statusMap.entries()].map(([slug, info]) => ({ slug, ...info })),
            transitions: [...this._transitionMap.entries()].flatMap(([from, targets]) =>
                [...targets].map(to => ({ from, to }))
            ),
            plugins: [...this._plugins],
        };
    }

    // ── Core operations ─────────────────────────────────────────────────────────
    /**
     * Executa uma transição de status com audit log.
     * Se o novo status for terminal, arquiva o paciente em atendimentos_historico
     * e remove do collection patients.
     */
    async executeTransition(id, newStatus, userId, extraFields = {}, opts = {}) {
        if (!state.establishmentId) throw new Error('[StatusEngine] establishmentId não definido.');

        const patRef = doc(db, `institutions/${state.establishmentId}/patients`, id);
        const patSnap = await getDoc(patRef);

        if (!patSnap.exists()) {
            console.warn(`[StatusEngine] Paciente ${id} não encontrado na coleção live.`);
            return;
        }

        const currentData = patSnap.data();
        const oldStatus = currentData.status;

        const transitionEntry = {
            oldStatus,
            newStatus,
            timestamp: serverTimestamp(),
            userId: userId || null,
            reason: opts.reason || null,
        };

        const historyColPath = `institutions/${state.establishmentId}/patients/${id}/status_history`;

        if (this.isTerminal(newStatus)) {
            // Montar dados finais para arquivo
            const finalData = {
                ...currentData,
                ...extraFields,
                status: newStatus,
                _lastTransition: transitionEntry,
                finishTimestamp: serverTimestamp(),
            };

            const historicoRef = doc(db, `institutions/${state.establishmentId}/atendimentos_historico`, id);
            await setDoc(historicoRef, finalData);

            // Copiar status_history existente para o histórico arquivado
            const existingHistory = await getDocs(collection(db, historyColPath));
            const historicoHistoryCol = collection(
                db, `institutions/${state.establishmentId}/atendimentos_historico/${id}/status_history`
            );
            for (const histDoc of existingHistory.docs) {
                await setDoc(doc(historicoHistoryCol, histDoc.id), histDoc.data());
            }

            // Gravar entrada final de transição
            await addDoc(historicoHistoryCol, transitionEntry);

            // Remover da coleção live
            await deleteDoc(patRef);
        } else {
            // Gravar audit log
            await addDoc(collection(db, historyColPath), transitionEntry);

            // Atualizar status do paciente
            await updateDoc(patRef, {
                status: newStatus,
                ...extraFields,
                _lastTransition: transitionEntry,
            });
        }
    }

    /**
     * Reverte um paciente ao estado de "aguardando" baseado em convenção de prefixos:
     *   chamado-{setor} → aguardando-{setor}
     *   em-{setor}      → aguardando-{setor}
     */
    async revertToWaiting(id, currentStatus, userId) {
        let targetStatus;

        if (currentStatus.startsWith('chamado-')) {
            targetStatus = 'aguardando-' + currentStatus.slice('chamado-'.length);
        } else if (currentStatus.startsWith('em-')) {
            targetStatus = 'aguardando-' + currentStatus.slice('em-'.length);
        } else {
            targetStatus = STATUS.AWAITING_APPOINTMENT;
        }

        // Fallback se o status derivado não existe no grafo
        if (!this._statusMap.has(targetStatus)) {
            targetStatus = STATUS.AWAITING_APPOINTMENT;
        }

        await this.executeTransition(id, targetStatus, userId, { revertedFrom: currentStatus });
    }
}

// ─── SINGLETON EXPORTADO ─────────────────────────────────────────────────────────
export const StatusEngine = new _StatusEngine();

// Helpers nomeados (compatíveis com o guia: import { canTransition, isTerminal })
export function canTransition(from, to) {
    return StatusEngine.canTransition(from, to);
}

export function isTerminal(slug) {
    return StatusEngine.isTerminal(slug);
}
