// src/modules/patientStatusEngine.js
// ═══════════════════════════════════════════════════════════════════════════
// Motor de Máquina de Estados para Fluxo de Pacientes — v2 EXTENSÍVEL
// ═══════════════════════════════════════════════════════════════════════════
//
// ARQUITETURA:
//
//   ┌──────────────────────────────────────────────────────────────────┐
//   │  CORE (imutável)         │  PLUGINS (do Firestore)              │
//   │  - STATUS base           │  - custom_workflows/{sectorId}       │
//   │  - TRANSITIONS base      │  - { statuses: [], transitions: [] } │
//   │  - canTransition()       │  - Carregados via loadSectorPlugin() │
//   │  - executeTransition()   │  - Mesclados no grafo em runtime     │
//   └──────────────────────────────────────────────────────────────────┘
//
//   O SuperAdmin cria novos setores no painel (ex: "Laboratório", "Fisioterapia").
//   Cada setor define seus próprios estados e transições numa coleção Firestore.
//   O engine carrega e mescla esses plugins sem recompilar.
//
// ═══════════════════════════════════════════════════════════════════════════

import { db, state } from '../core/firebaseConfig.js';
import {
    doc, getDoc, updateDoc, setDoc, deleteDoc, addDoc,
    collection, getDocs, serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { Toast } from '../ui/toast.js';


// ─────────────────────────────────────────────────────────────────────────
// 1. DICIONÁRIO DE ESTADOS CORE (Single Source of Truth)
// ─────────────────────────────────────────────────────────────────────────
//   Toda string de status que já existe no sistema DEVE estar aqui.
//   Strings soltas como 'aguardando-triagem' ficam PROIBIDAS no resto do código.
//
//   Para setores novos criados via SuperAdmin, os status são adicionados
//   dinamicamente pelo plugin system (seção 7).

export const STATUS = Object.freeze({

    // ── Recepção ──────────────────────────
    AWAITING_TRIAGE: 'aguardando-triagem',
    AWAITING_RETURN: 'aguardando-retorno',

    // ── Triagem ──────────────────────────
    CALLED_TRIAGE: 'chamado-triagem',
    IN_TRIAGE: 'em-triagem',

    // ── Atendimento Médico ───────────────
    AWAITING_APPOINTMENT: 'aguardando-atendimento',
    CALLED_DOCTOR: 'chamado-medico',
    CALLED_RETURN: 'chamado-retorno',
    IN_APPOINTMENT: 'em-atendimento',
    IN_RETURN: 'em-retorno',

    // ── Radiologia Ambulatorial ──────────
    AWAITING_RX_AMBULATORIAL: 'aguardando-rx-ambulatorial',
    CALLED_RX_AMBULATORIAL: 'chamado-rx-ambulatorial',
    IN_RX_AMBULATORIAL: 'em-rx-ambulatorial',

    // ── Radiologia Hospitalar ────────────
    AWAITING_RX_HOSPITALAR: 'aguardando-rx-hospitalar',
    CALLED_RX_HOSPITALAR: 'chamado-rx-hospitalar',
    IN_RX_HOSPITALAR: 'em-rx-hospitalar',

    // ── Enfermaria / Observação ──────────
    IN_NURSING: 'em-enfermaria',
    AWAITING_ADMISSION: 'aguardando-internamento',

    // ── Terminais (geram arquivamento) ───
    DISCHARGED: 'atendido',
    DISCHARGED_RX: 'atendido-rx',
    ADMITTED: 'internado',
    EVASION: 'evadido',
    CANCELED: 'cancelado-usuario',
    NO_SHOW_TRIAGE: 'nao-compareceu-triagem',
    NO_SHOW_DOCTOR: 'nao-compareceu-medico',
    NO_SHOW_RX: 'nao-compareceu-rx',
    DISCHARGED_NURSING: 'alta-enfermaria',
    DISCHARGED_ADMISSION: 'alta-internamento',
});


// ─────────────────────────────────────────────────────────────────────────
// 2. REGISTROS DINÂMICOS (mutáveis em runtime pelos plugins)
// ─────────────────────────────────────────────────────────────────────────

const _dynamicStatuses = new Map();     // slug → { label, sectorId, sectorCode, isTerminal }
const _dynamicTransitions = new Map();  // from-slug → Set<to-slug>
const _loadedPlugins = new Set();       // sectorIds já carregados


// ─────────────────────────────────────────────────────────────────────────
// 3. TABELAS DERIVADAS
// ─────────────────────────────────────────────────────────────────────────

function buildStatusLabel() {
    const labels = {};
    for (const [key, value] of Object.entries(STATUS)) {
        labels[value] = key;
    }
    for (const [slug, meta] of _dynamicStatuses) {
        labels[slug] = meta.label || slug.toUpperCase().replace(/-/g, '_');
    }
    return labels;
}

let _statusLabelCache = buildStatusLabel();

export function getStatusLabel(statusSlug) {
    return _statusLabelCache[statusSlug] || statusSlug;
}


// ─────────────────────────────────────────────────────────────────────────
// 4. TERMINAIS
// ─────────────────────────────────────────────────────────────────────────

const _terminalSet = new Set([
    STATUS.DISCHARGED,
    STATUS.DISCHARGED_RX,
    STATUS.ADMITTED,
    STATUS.EVASION,
    STATUS.CANCELED,
    STATUS.NO_SHOW_TRIAGE,
    STATUS.NO_SHOW_DOCTOR,
    STATUS.NO_SHOW_RX,
    STATUS.DISCHARGED_NURSING,
    STATUS.DISCHARGED_ADMISSION,
]);

export function isTerminal(status) {
    return _terminalSet.has(status);
}


// ─────────────────────────────────────────────────────────────────────────
// 5. GRAFO DE TRANSIÇÕES CORE
// ─────────────────────────────────────────────────────────────────────────

const _coreTransitions = new Map([

    // ── RECEPÇÃO → TRIAGEM ──
    [STATUS.AWAITING_TRIAGE, new Set([
        STATUS.CALLED_TRIAGE,
        STATUS.IN_TRIAGE,           // Atender direto sem chamar antes
        STATUS.AWAITING_RX_AMBULATORIAL,
        STATUS.CANCELED,
        STATUS.NO_SHOW_TRIAGE,
    ])],

    [STATUS.AWAITING_RETURN, new Set([
        STATUS.CALLED_RETURN,
        STATUS.IN_RETURN,
        STATUS.CALLED_DOCTOR,
        STATUS.CANCELED,
    ])],

    // ── TRIAGEM ──
    [STATUS.CALLED_TRIAGE, new Set([
        STATUS.IN_TRIAGE,
        STATUS.AWAITING_TRIAGE,
        STATUS.CANCELED,            // Excluir da fila quando chamado
        STATUS.NO_SHOW_TRIAGE,
    ])],

    [STATUS.IN_TRIAGE, new Set([
        STATUS.AWAITING_APPOINTMENT,
        STATUS.EVASION,
    ])],

    // ── ATENDIMENTO MÉDICO ──
    [STATUS.AWAITING_APPOINTMENT, new Set([
        STATUS.CALLED_DOCTOR,
        STATUS.IN_APPOINTMENT,
        STATUS.CANCELED,
        STATUS.NO_SHOW_DOCTOR,
    ])],

    [STATUS.CALLED_DOCTOR, new Set([
        STATUS.IN_APPOINTMENT,
        STATUS.AWAITING_APPOINTMENT,
        STATUS.CANCELED,            // Excluir da fila quando chamado
        STATUS.NO_SHOW_DOCTOR,
    ])],

    [STATUS.CALLED_RETURN, new Set([
        STATUS.IN_RETURN,
        STATUS.AWAITING_RETURN,
        STATUS.CANCELED,            // Excluir da fila quando chamado
        STATUS.NO_SHOW_DOCTOR,
    ])],

    [STATUS.IN_APPOINTMENT, new Set([
        STATUS.DISCHARGED,
        STATUS.EVASION,
        STATUS.AWAITING_RX_HOSPITALAR,
        STATUS.AWAITING_ADMISSION,
        STATUS.IN_NURSING,
        STATUS.AWAITING_APPOINTMENT, // cancelar atendimento → retorna à fila
    ])],

    [STATUS.IN_RETURN, new Set([
        STATUS.DISCHARGED,
        STATUS.EVASION,
        STATUS.AWAITING_RX_HOSPITALAR,
        STATUS.AWAITING_ADMISSION,
        STATUS.IN_NURSING,
        STATUS.AWAITING_RETURN, // cancelar retorno → retorna à fila
    ])],

    // ── RADIOLOGIA AMBULATORIAL ──
    [STATUS.AWAITING_RX_AMBULATORIAL, new Set([
        STATUS.CALLED_RX_AMBULATORIAL,
        STATUS.IN_RX_AMBULATORIAL,      // Atender direto sem chamar antes
        STATUS.CANCELED,
        STATUS.NO_SHOW_RX,
    ])],

    [STATUS.CALLED_RX_AMBULATORIAL, new Set([
        STATUS.IN_RX_AMBULATORIAL,
        STATUS.AWAITING_RX_AMBULATORIAL,
        STATUS.CANCELED,                // Excluir da fila quando chamado
        STATUS.NO_SHOW_RX,
    ])],

    [STATUS.IN_RX_AMBULATORIAL, new Set([
        STATUS.DISCHARGED_RX,
        STATUS.AWAITING_TRIAGE,
        STATUS.AWAITING_RETURN,
    ])],

    // ── RADIOLOGIA HOSPITALAR ──
    [STATUS.AWAITING_RX_HOSPITALAR, new Set([
        STATUS.CALLED_RX_HOSPITALAR,
        STATUS.IN_RX_HOSPITALAR,        // Atender direto sem chamar antes
        STATUS.CANCELED,
        STATUS.NO_SHOW_RX,
    ])],

    [STATUS.CALLED_RX_HOSPITALAR, new Set([
        STATUS.IN_RX_HOSPITALAR,
        STATUS.AWAITING_RX_HOSPITALAR,
        STATUS.CANCELED,                // Excluir da fila quando chamado
        STATUS.NO_SHOW_RX,
    ])],

    [STATUS.IN_RX_HOSPITALAR, new Set([
        STATUS.DISCHARGED_RX,
        STATUS.AWAITING_RETURN,
        STATUS.IN_NURSING,
    ])],

    // ── ENFERMARIA / OBSERVAÇÃO ──
    [STATUS.IN_NURSING, new Set([
        STATUS.AWAITING_RETURN,
        STATUS.DISCHARGED_NURSING,
        STATUS.AWAITING_ADMISSION,   // enfermagem confirma internamento de paciente com nursingType='internamento'
    ])],

    // ── INTERNAMENTO ──
    [STATUS.AWAITING_ADMISSION, new Set([
        STATUS.ADMITTED,
    ])],
]);


// ─────────────────────────────────────────────────────────────────────────
// 6. VALIDAÇÃO (CORE + plugins)
// ─────────────────────────────────────────────────────────────────────────

export function canTransition(currentStatus, nextStatus) {
    const coreSet = _coreTransitions.get(currentStatus);
    if (coreSet && coreSet.has(nextStatus)) return true;

    const dynSet = _dynamicTransitions.get(currentStatus);
    if (dynSet && dynSet.has(nextStatus)) return true;

    return false;
}

export function getAllowedTransitions(currentStatus) {
    const merged = new Set();
    const coreSet = _coreTransitions.get(currentStatus);
    if (coreSet) coreSet.forEach(s => merged.add(s));
    const dynSet = _dynamicTransitions.get(currentStatus);
    if (dynSet) dynSet.forEach(s => merged.add(s));
    return [...merged];
}

export function isKnownStatus(status) {
    return Object.values(STATUS).includes(status) || _dynamicStatuses.has(status);
}


// ─────────────────────────────────────────────────────────────────────────
// 7. SISTEMA DE PLUGINS (Setores do SuperAdmin)
// ─────────────────────────────────────────────────────────────────────────
//
//  Firestore Schema:
//
//    institutions/{establishmentId}/custom_workflows/{sectorId}
//    {
//      sectorName: "Laboratório de Análises",
//      sectorCode: "LAB",
//      enabled: true,
//      statuses: [
//        { slug: "aguardando-lab", label: "Aguardando Laboratório", isTerminal: false },
//        { slug: "chamado-lab",    label: "Chamado Laboratório",    isTerminal: false },
//        { slug: "em-lab",         label: "Em Coleta/Análise",      isTerminal: false },
//        { slug: "atendido-lab",   label: "Alta Laboratório",       isTerminal: true  },
//      ],
//      transitions: [
//        { from: "aguardando-lab",   to: "chamado-lab"       },
//        { from: "chamado-lab",      to: "em-lab"            },
//        { from: "chamado-lab",      to: "aguardando-lab"    },  // revert
//        { from: "em-lab",           to: "atendido-lab"      },  // terminal
//        { from: "em-lab",           to: "aguardando-retorno"},  // conecta ao core
//      ],
//      entryPoints: [
//        { from: "em-atendimento", to: "aguardando-lab" },
//        { from: "em-retorno",     to: "aguardando-lab" },
//      ]
//    }

export async function loadSectorPlugin(sectorId, force = false) {
    if (!state.establishmentId) {
        throw new Error('[StatusEngine] state.establishmentId não definido.');
    }

    if (_loadedPlugins.has(sectorId) && !force) {
        return { loaded: false, reason: 'already_loaded' };
    }

    const docRef = doc(db, `institutions/${state.establishmentId}/custom_workflows`, sectorId);
    const snap = await getDoc(docRef);

    if (!snap.exists()) {
        console.warn(`[StatusEngine] Plugin ${sectorId} não encontrado.`);
        return { loaded: false, reason: 'not_found' };
    }

    const data = snap.data();

    if (data.enabled === false) {
        console.log(`[StatusEngine] Plugin "${data.sectorName}" desabilitado.`);
        return { loaded: false, reason: 'disabled', sectorName: data.sectorName };
    }

    let statusCount = 0;
    let transitionCount = 0;

    // Registrar status
    if (Array.isArray(data.statuses)) {
        for (const s of data.statuses) {
            if (!s.slug) continue;
            _dynamicStatuses.set(s.slug, {
                label: s.label || s.slug,
                sectorId,
                sectorCode: data.sectorCode || sectorId,
                isTerminal: s.isTerminal === true,
            });
            if (s.isTerminal) _terminalSet.add(s.slug);
            statusCount++;
        }
    }

    // Transições internas
    if (Array.isArray(data.transitions)) {
        for (const t of data.transitions) {
            if (!t.from || !t.to) continue;
            if (!_dynamicTransitions.has(t.from)) _dynamicTransitions.set(t.from, new Set());
            _dynamicTransitions.get(t.from).add(t.to);
            transitionCount++;
        }
    }

    // Entry points (CORE → setor)
    if (Array.isArray(data.entryPoints)) {
        for (const ep of data.entryPoints) {
            if (!ep.from || !ep.to) continue;
            // Se o "from" é core, injeta a aresta direto no Set do core
            const coreSet = _coreTransitions.get(ep.from);
            if (coreSet) {
                coreSet.add(ep.to);
            } else {
                // Senão, vai pro dinâmico
                if (!_dynamicTransitions.has(ep.from)) _dynamicTransitions.set(ep.from, new Set());
                _dynamicTransitions.get(ep.from).add(ep.to);
            }
            transitionCount++;
        }
    }

    _statusLabelCache = buildStatusLabel();
    _loadedPlugins.add(sectorId);

    console.log(`[StatusEngine] Plugin "${data.sectorName}": +${statusCount} status, +${transitionCount} transições`);

    return { loaded: true, sectorName: data.sectorName, statusCount, transitionCount };
}

export async function loadAllPlugins() {
    if (!state.establishmentId) {
        console.warn('[StatusEngine] Sem establishmentId — plugins não carregados.');
        return { pluginsLoaded: 0 };
    }

    const colRef = collection(db, `institutions/${state.establishmentId}/custom_workflows`);
    const snap = await getDocs(colRef);

    let pluginsLoaded = 0;
    let totalStatuses = 0;
    let totalTransitions = 0;

    for (const docSnap of snap.docs) {
        const result = await loadSectorPlugin(docSnap.id);
        if (result.loaded) {
            pluginsLoaded++;
            totalStatuses += result.statusCount;
            totalTransitions += result.transitionCount;
        }
    }

    console.log(
        `[StatusEngine] Boot: ${pluginsLoaded} plugin(s), ` +
        `${Object.keys(STATUS).length + totalStatuses} status totais`
    );

    return { pluginsLoaded, totalStatuses, totalTransitions };
}

export function unloadPlugin(sectorId) {
    // Limpar status do setor
    for (const [slug, meta] of _dynamicStatuses) {
        if (meta.sectorId === sectorId) {
            _dynamicStatuses.delete(slug);
            _terminalSet.delete(slug);
        }
    }
    // Limpar transições que partem de status deste setor
    for (const [from] of _dynamicTransitions) {
        const meta = _dynamicStatuses.get(from);
        if (meta && meta.sectorId === sectorId) {
            _dynamicTransitions.delete(from);
        }
    }
    _loadedPlugins.delete(sectorId);
    _statusLabelCache = buildStatusLabel();
    console.log(`[StatusEngine] Plugin ${sectorId} descarregado.`);
}


// ─────────────────────────────────────────────────────────────────────────
// 8. EXECUÇÃO COM AUDIT LOG (TRANSAÇÃO ATÔMICA)
// ─────────────────────────────────────────────────────────────────────────

/**
 * @param {string} patientId
 * @param {string} nextStatus   - STATUS.* ou slug dinâmico
 * @param {string} userId
 * @param {Object} [extraFields={}]
 * @param {Object} [options={}]
 * @param {string} [options.reason]
 * @param {boolean} [options.skipArchive]
 * @param {string} [options.sectorCode]
 * @returns {Promise<{success, oldStatus, newStatus, auditId}>}
 */
export async function executeTransition(patientId, nextStatus, userId, extraFields = {}, options = {}) {

    if (!patientId || !nextStatus || !userId) {
        throw new Error('[StatusEngine] patientId, nextStatus e userId são obrigatórios.');
    }
    if (!state.establishmentId) {
        throw new Error('[StatusEngine] state.establishmentId não definido.');
    }

    const basePath = `institutions/${state.establishmentId}/patients`;
    const patRef = doc(db, basePath, patientId);
    const terminal = isTerminal(nextStatus);

    let result = { success: false, oldStatus: null, newStatus: nextStatus, auditId: null };

    try {
        await runTransaction(db, async (transaction) => {

            // ── Leitura atômica ──
            const patSnap = await transaction.get(patRef);
            if (!patSnap.exists()) {
                throw new Error(`[StatusEngine] Paciente ${patientId} não encontrado.`);
            }

            const patData = patSnap.data();
            const currentStatus = patData.status;
            result.oldStatus = currentStatus;

            // ── Validação ──
            if (!canTransition(currentStatus, nextStatus)) {
                const allowed = getAllowedTransitions(currentStatus).map(s => getStatusLabel(s));
                throw new Error(
                    `[StatusEngine] Transição PROIBIDA: ` +
                    `${getStatusLabel(currentStatus)} → ${getStatusLabel(nextStatus)}. ` +
                    `Permitidos: [${allowed.join(', ')}]`
                );
            }

            // ── Audit log ──
            const sectorMeta = _dynamicStatuses.get(nextStatus);
            const auditEntry = {
                oldStatus: currentStatus,
                newStatus: nextStatus,
                oldStatusLabel: getStatusLabel(currentStatus),
                newStatusLabel: getStatusLabel(nextStatus),
                timestamp: new Date().toISOString(),
                serverTimestamp: serverTimestamp(),
                userId,
                userName: state.userDisplayName || null,
                userRole: state.userTitle || null,
                sectorCode: options.sectorCode || sectorMeta?.sectorCode || null,
                reason: options.reason || null,
                extraFieldKeys: Object.keys(extraFields).length > 0
                    ? Object.keys(extraFields) : null,
            };

            // ── NÃO-TERMINAL ──
            if (!terminal || options.skipArchive) {
                transaction.update(patRef, {
                    status: nextStatus,
                    _lastTransition: auditEntry,
                    ...extraFields,
                });
                const histRef = doc(collection(db, basePath, patientId, 'status_history'));
                transaction.set(histRef, auditEntry);
                result.auditId = histRef.id;

                // care_timeline — FHIR AuditEvent for status transition
                const tlRef = doc(collection(db, basePath, patientId, 'care_timeline'));
                transaction.set(tlRef, {
                    fhirId:           tlRef.id,
                    fhirResourceType: 'AuditEvent',
                    eventType:        'status_change',
                    timestamp:        serverTimestamp(),
                    sector:           auditEntry.sectorCode || null,
                    author: {
                        id:      userId,
                        name:    state.userDisplayName  || null,
                        role:    state.userTitle        || null,
                        cns:     null,
                        cbo:     state.profissional_cbo || null,
                        cboDesc: null,
                    },
                    payload: {
                        oldStatus:      currentStatus,
                        newStatus:      nextStatus,
                        oldStatusLabel: auditEntry.oldStatusLabel,
                        newStatusLabel: auditEntry.newStatusLabel,
                        reason:         options.reason || null,
                    },
                });
            }

            // ── TERMINAL → Arquivamento ──
            if (terminal && !options.skipArchive) {
                const archivePath = `institutions/${state.establishmentId}/atendimentos_historico`;
                const archiveRef = doc(db, archivePath, patientId);

                transaction.set(archiveRef, {
                    ...patData,
                    ...extraFields,
                    status: nextStatus,
                    finishTimestamp: serverTimestamp(),
                    _lastTransition: auditEntry,
                    _archivedBy: userId,
                });

                const archiveHistRef = doc(collection(db, archivePath, patientId, 'status_history'));
                transaction.set(archiveHistRef, auditEntry);
                result.auditId = archiveHistRef.id;

                // care_timeline — write to patients (orphaned subcollection persists after deletion)
                // and to atendimentos_historico for clean historical access
                const termTlData = {
                    fhirResourceType: 'AuditEvent',
                    eventType:        'status_change',
                    timestamp:        serverTimestamp(),
                    sector:           auditEntry.sectorCode || null,
                    author: {
                        id:      userId,
                        name:    state.userDisplayName  || null,
                        role:    state.userTitle        || null,
                        cns:     null,
                        cbo:     state.profissional_cbo || null,
                        cboDesc: null,
                    },
                    payload: {
                        oldStatus:      currentStatus,
                        newStatus:      nextStatus,
                        oldStatusLabel: auditEntry.oldStatusLabel,
                        newStatusLabel: auditEntry.newStatusLabel,
                        reason:         options.reason || null,
                    },
                };
                const termTlRef = doc(collection(db, basePath,    patientId, 'care_timeline'));
                const histTlRef = doc(collection(db, archivePath, patientId, 'care_timeline'));
                transaction.set(termTlRef, { ...termTlData, fhirId: termTlRef.id });
                transaction.set(histTlRef, { ...termTlData, fhirId: histTlRef.id });

                transaction.delete(patRef);
            }

            result.success = true;
        });

        return result;

    } catch (error) {
        console.error('[StatusEngine] Falha:', error.message);

        if (error.message.includes('PROIBIDA')) {
            Toast.error('Transição não permitida nesta etapa do fluxo.');
        } else if (error.message.includes('não encontrado')) {
            Toast.error('Paciente não encontrado ou já arquivado.');
        } else {
            Toast.error('Erro ao atualizar status do paciente.');
        }

        throw error;
    }
}


// ─────────────────────────────────────────────────────────────────────────
// 9. REVERSÃO
// ─────────────────────────────────────────────────────────────────────────

const _coreRevertMap = new Map([
    [STATUS.CALLED_TRIAGE, STATUS.AWAITING_TRIAGE],
    [STATUS.CALLED_DOCTOR, STATUS.AWAITING_APPOINTMENT],
    [STATUS.CALLED_RETURN, STATUS.AWAITING_RETURN],
    [STATUS.CALLED_RX_AMBULATORIAL, STATUS.AWAITING_RX_AMBULATORIAL],
    [STATUS.CALLED_RX_HOSPITALAR, STATUS.AWAITING_RX_HOSPITALAR],
    [STATUS.IN_TRIAGE, STATUS.AWAITING_TRIAGE],
    [STATUS.IN_APPOINTMENT, STATUS.AWAITING_APPOINTMENT],
    [STATUS.IN_RETURN, STATUS.AWAITING_RETURN],
    [STATUS.IN_RX_AMBULATORIAL, STATUS.AWAITING_RX_AMBULATORIAL],
    [STATUS.IN_RX_HOSPITALAR, STATUS.AWAITING_RX_HOSPITALAR],
]);

export function getRevertTarget(currentStatus) {
    if (_coreRevertMap.has(currentStatus)) return _coreRevertMap.get(currentStatus);

    // Plugin: convenção chamado-X → aguardando-X, em-X → aguardando-X
    if (currentStatus.startsWith('chamado-') || currentStatus.startsWith('em-')) {
        const base = currentStatus.replace(/^(chamado-|em-)/, '');
        const candidate = `aguardando-${base}`;
        if (_dynamicStatuses.has(candidate)) return candidate;
    }

    return null;
}

export async function revertToWaiting(patientId, currentStatus, userId) {
    const target = getRevertTarget(currentStatus);
    if (!target) {
        Toast.error('Não é possível reverter a partir deste status.');
        throw new Error(`[StatusEngine] Sem revert para: ${currentStatus}`);
    }

    return executeTransition(patientId, target, userId, {
        attendedBy: null,
        triagedBy: null,
        callLockUntil: null,
        calledByRoom: null,
    }, { reason: 'Chamada cancelada pelo profissional' });
}


// ─────────────────────────────────────────────────────────────────────────
// 10. DEBUG / INTROSPECÇÃO
// ─────────────────────────────────────────────────────────────────────────

export function inspectGraph() {
    const statuses = [];

    for (const [key, slug] of Object.entries(STATUS)) {
        statuses.push({ slug, label: key, source: 'core', isTerminal: _terminalSet.has(slug) });
    }
    for (const [slug, meta] of _dynamicStatuses) {
        statuses.push({
            slug, label: meta.label, source: `plugin:${meta.sectorId}`,
            sectorCode: meta.sectorCode, isTerminal: meta.isTerminal,
        });
    }

    const transitions = [];
    for (const [from, toSet] of _coreTransitions) {
        for (const to of toSet) transitions.push({ from, to, source: 'core' });
    }
    for (const [from, toSet] of _dynamicTransitions) {
        for (const to of toSet) transitions.push({ from, to, source: 'plugin' });
    }

    return { statuses, transitions, plugins: [..._loadedPlugins] };
}


// ─────────────────────────────────────────────────────────────────────────
// 11. EXPORT CONSOLIDADO
// ─────────────────────────────────────────────────────────────────────────

export const StatusEngine = {
    STATUS,
    canTransition,
    getAllowedTransitions,
    isTerminal,
    isKnownStatus,
    getStatusLabel,
    executeTransition,
    revertToWaiting,
    getRevertTarget,
    loadSectorPlugin,
    loadAllPlugins,
    unloadPlugin,
    inspectGraph,
};
