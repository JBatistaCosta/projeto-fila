import { db, state } from '../core/firebaseConfig.js';
import { collection, query, where, getDocs, updateDoc, doc, runTransaction, writeBatch, Timestamp, arrayUnion, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { AudioService } from '../services/audioService.js';
import { Toast } from '../ui/toast.js';

// DOM Elements Context (To be injected / targeted by the module)
const DOM = {
    container: null,
    timelineList: null,
    sosList: null
};

/**
 * Módulo de Enfermagem - Beira do Leito
 * Responsável por: Timeline Viva, Validação de Medicações, SOS/PRN e Trava de Validade.
 */
export async function initNursingModule(containerId) {
    if (!containerId) {
        console.warn("NursingModule: Form container ID not provided.");
        return;
    }
    DOM.container = document.getElementById(containerId);
    if (!DOM.container) {
        console.warn(`NursingModule: Container #${containerId} not found in DOM.`);
        return;
    }

    console.log("Nursing Module Initialized.");
}

/**
 * Double-Check Administration Workflow
 */
export async function executeAdministration(patientId, prescIndex, medIndex) {
    const adminPat = state.patients.find(p => p.id === patientId);
    if (!adminPat) return;

    const prescs = [...(adminPat.hospitalPrescriptions || [])];
    if (!prescs[prescIndex] || !prescs[prescIndex].items[medIndex]) return;

    const item = prescs[prescIndex].items[medIndex];
    const medName = item.name;
    const medDose = item.dose || '';
    const medVia = item.via || '';
    const isSos = /sos|prn|acm|a critério/i.test(item.frequency || '');

    // Bloqueio de validade
    if (prescs[prescIndex].expires_at) {
        const exp = prescs[prescIndex].expires_at.seconds ? new Date(prescs[prescIndex].expires_at.seconds * 1000) : new Date(prescs[prescIndex].expires_at);
        if (new Date() > exp) {
            AudioService.playBuzz();
            Toast.error('A prescrição expirou! Solicite renovação.');
            return;
        }
    }

    if (isSos) {
        // Enforce SOS intervals Se item.min_interval_hours existir
        if (item.sos_history && item.sos_history.length > 0 && item.min_interval_hours) {
            const lastAdmin = new Date(item.sos_history[item.sos_history.length - 1].timestamp);
            const now = new Date();
            const diffHours = (now - lastAdmin) / (1000 * 60 * 60);
            if (diffHours < item.min_interval_hours) {
                const remaining = (item.min_interval_hours - diffHours).toFixed(1);
                AudioService.playBuzz();
                Swal.fire('Bloqueado', `Próxima dose permitida em: ${remaining}h`, 'error');
                return;
            }
        }
    }

    const { value: formValues } = await Swal.fire({
        title: `Double-Check (Beira-Leito)`,
        width: 500,
        html: `
            <div class="text-left space-y-3">
                <div class="p-3 bg-slate-50 rounded-lg border border-slate-200 mb-3">
                    <p class="text-sm text-slate-800 font-bold">${medName}</p>
                    <p class="text-xs text-slate-500">Dose: ${medDose} ${medVia}</p>
                </div>
                
                <div class="bg-sky-50 p-3 rounded-lg border border-sky-100 relative">
                   <label class="text-xs font-bold text-sky-800 block mb-1">Passo 1: Scanner da Pulseira (Paciente)</label>
                   <input id="swal-scan-patient" class="w-full text-sm border-2 border-sky-200 rounded p-2 focus:border-sky-500 outline-none" placeholder="Aguardando Bip da pulseira..." autofocus>
                </div>
                
                <div class="bg-blue-50 p-3 rounded-lg border border-blue-100 relative">
                   <label class="text-xs font-bold text-blue-800 block mb-1">Passo 2: Scanner da Medicação (Lote/EAN)</label>
                   <input id="swal-scan-med" class="w-full text-sm border-2 border-blue-200 rounded p-2 focus:border-blue-500 outline-none" placeholder="Aguardando Bip da caixa/ampola...">
                </div>

                ${isSos ? `
                <div class="bg-yellow-50 p-3 rounded-lg border border-yellow-200 mt-2">
                    <label class="text-xs font-bold text-yellow-800 block mb-1">Motivo / Retorno (SOS Obrigatório)</label>
                    <input id="swal-symptom-input" class="w-full text-sm border border-yellow-300 rounded p-2 focus:border-yellow-500 outline-none" placeholder="Sintoma que originou a administração">
                </div>` : ''}

                <div class="pt-3 border-t border-slate-200 mt-3">
                    <label class="text-xs font-bold text-slate-700 block mb-1">Desfecho da Administração</label>
                    <select id="swal-outcome" class="w-full text-sm border-2 border-slate-200 rounded p-2 focus:border-emerald-500 outline-none font-medium">
                        <option value="ADMINISTERED">✅ Administrado com Sucesso</option>
                        <option value="REFUSED_PATIENT">❌ Recusa do Paciente</option>
                        <option value="REFUSED_VOMIT">❌ Vômito / Perda da Dose</option>
                        <option value="REFUSED_MEDICAL">❌ Suspenso pelo Médico</option>
                        <option value="REFUSED_PHARMACY">⚠️ Erro de Dispensação (Devolver Farmácia)</option>
                    </select>
                </div>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Registrar Administração',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#10b981',
        didOpen: () => {
            const patInput = document.getElementById('swal-scan-patient');
            const medInput = document.getElementById('swal-scan-med');

            // Listeners para feedback visual/sonoro imediato
            patInput.addEventListener('change', (e) => {
                const val = e.target.value.trim();
                // Simulação Validação do Paciente. 
                // Assumimos que a pulseira tem o CPF ou patientId, para simular erro usamos um trigger:
                if (val && !val.includes(patientId) && val !== adminPat.cpf && val.toUpperCase().includes('ERR')) {
                    AudioService.playBuzz();
                    Swal.showValidationMessage(`❌ PACIENTE INCORRETO! Você está no leito do paciente X mas a medicação é para o paciente ${adminPat.nomeCompleto || adminPat.patientName}.`);
                    patInput.value = '';
                } else if (val) {
                    AudioService.playBeep();
                    medInput.focus(); // Autonext
                }
            });

            medInput.addEventListener('change', (e) => {
                const val = e.target.value.trim();
                if (val) {
                    // Simulação da validação do EAN ou Laboratório
                    if (val.toUpperCase().startsWith('ERR')) {
                        AudioService.playBuzz();
                        Swal.showValidationMessage(`⚠️ MEDICAMENTO DIVERGENTE! O item em mãos não corresponde ao dispensado pela farmácia.`);
                        medInput.value = '';
                    } else {
                        AudioService.playBeep();
                        if (isSos) {
                            const symp = document.getElementById('swal-symptom-input');
                            if (symp) symp.focus();
                        }
                    }
                }
            });
        },
        preConfirm: () => {
            const outcome = document.getElementById('swal-outcome').value;
            const scanPat = document.getElementById('swal-scan-patient').value.trim();
            const scanMed = document.getElementById('swal-scan-med').value.trim();
            const symptomEl = document.getElementById('swal-symptom-input');
            const symptom = symptomEl ? symptomEl.value.trim() : null;

            if (outcome === 'ADMINISTERED') {
                // Force scans for successful admin
                if (!scanPat) {
                    AudioService.playBuzz();
                    Swal.showValidationMessage('Leia a pulseira do paciente para confirmar a administração.');
                    return false;
                }
                if (!scanMed) {
                    AudioService.playBuzz();
                    Swal.showValidationMessage('Leia o medicamento para confirmar a administração.');
                    return false;
                }

                if (isSos && !symptom) {
                    AudioService.playBuzz();
                    Swal.showValidationMessage('Informe o sintoma para o uso do SOS');
                    return false;
                }
            }
            return { outcome, scanPat, scanMed, symptom };
        }
    });

    if (formValues) {
        const { outcome, scanPat, scanMed, symptom } = formValues;
        const isSuccess = outcome === 'ADMINISTERED';

        let outcomeLabel = '';
        switch (outcome) {
            case 'ADMINISTERED': outcomeLabel = 'Administrado com Sucesso'; break;
            case 'REFUSED_PATIENT': outcomeLabel = 'Recusa do Paciente'; break;
            case 'REFUSED_VOMIT': outcomeLabel = 'Vômito / Perda'; break;
            case 'REFUSED_MEDICAL': outcomeLabel = 'Suspenso'; break;
            case 'REFUSED_PHARMACY': outcomeLabel = 'Devolvido (Erro Farmácia)'; break;
        }

        const timelineContent = isSuccess
            ? `${isSos ? '[SOS] ' : ''}${medName} ${medDose} ${medVia} administrada.${symptom ? ` Motivo: ${symptom}` : ''}`.trim()
            : `❌ FALHA na administração de ${medName} ${medDose}. Motivo: ${outcomeLabel}`;

        const patRef = doc(db, `institutions/${state.establishmentId}/patients/${patientId}`);

        try {
            await runTransaction(db, async (transaction) => {
                const patDoc = await transaction.get(patRef);
                if (!patDoc.exists()) throw new Error("Paciente não encontrado!");

                const patData = patDoc.data();
                const updatedPrescs = [...(patData.hospitalPrescriptions || [])];
                const updatedItem = updatedPrescs[prescIndex].items[medIndex];

                if (isSuccess) updatedItem.administered = true;

                updatedItem.last_administered_at = new Date().toISOString();
                updatedItem.sos_history = updatedItem.sos_history || [];
                updatedItem.sos_history.push({
                    timestamp: updatedItem.last_administered_at,
                    symptom,
                    outcome,
                    nurse_id: auth.currentUser?.uid || 'unknown',
                    device_scan: { pulseira: scanPat, med: scanMed }
                });

                const autoEntry = {
                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                    type: 'medication',
                    timestamp: new Date().toISOString(),
                    authorName: state.userDisplayName || 'Enfermagem',
                    authorRole: 'enfermeiro',
                    content: timelineContent,
                    metadata: { prescIndex, medIndex, isSos, outcome, scanPat, scanMed }
                };

                const timelineUpdates = patData.timeline || [];
                timelineUpdates.push(autoEntry);

                transaction.update(patRef, {
                    hospitalPrescriptions: updatedPrescs,
                    timeline: timelineUpdates
                });

                // care_timeline — FHIR MedicationAdministration event
                const tlRef = doc(collection(db, `institutions/${state.establishmentId}/patients/${patientId}/care_timeline`));
                transaction.set(tlRef, {
                    fhirId:           tlRef.id,
                    fhirResourceType: 'MedicationAdministration',
                    eventType:        'medication_admin',
                    timestamp:        serverTimestamp(),
                    sector:           'enfermagem',
                    author: {
                        id:      state.user?.uid        || null,
                        name:    state.userDisplayName  || null,
                        role:    state.userTitle        || null,
                        cns:     null,
                        cbo:     state.profissional_cbo || null,
                        cboDesc: null,
                    },
                    payload: {
                        medicationName: medName,
                        dose:           medDose,
                        via:            medVia,
                        outcome,
                        isSuccess,
                        isSos,
                        symptom:        symptom || null,
                        scanValidated:  !!(scanPat && scanMed),
                        prescIndex,
                        medIndex,
                    },
                });

            });

            AudioService.playBeep(); // Success beep global
            if (isSuccess) {
                Toast.success(`${medName} registrada ✓`);
            } else {
                Toast.warning(`Desfecho: ${outcomeLabel} registrado.`);
            }

            // Calls a global refresh function if available
            if (window.render) window.render();

        } catch (error) {
            console.error("Nursing Admin Transaction failed: ", error);
            AudioService.playBuzz();
            Toast.error("Erro ao registrar administração.");
        }
    }
}

/**
 * Encerramento em Lote de Pacientes da Enfermaria
 *
 * Fluxo de segurança:
 *  1. Bloqueia se algum paciente selecionado tiver prescrições ativas com itens pendentes
 *     (medicações não administradas nem recusadas) — exige confirmação explícita.
 *  2. Confirmação geral antes de gravar.
 *  3. writeBatch atômico — define status 'alta-enfermaria' e adiciona entrada na timeline.
 *
 * @param {string[]} patientIds IDs dos pacientes selecionados
 */
export async function batchCloseAttendances(patientIds) {
    if (!patientIds || patientIds.length === 0) return;

    // ── 1. Bloquio: medicações pendentes ─────────────────────────────────
    const hasPendingMeds = (p) => {
        if (!p || !p.hospitalPrescriptions) return false;
        return p.hospitalPrescriptions.some(presc => {
            if (presc.expires_at) {
                const exp = presc.expires_at.seconds
                    ? new Date(presc.expires_at.seconds * 1000)
                    : new Date(presc.expires_at);
                if (new Date() > exp) return false; // Expirada — ignora
            }
            return (presc.items || []).some(item => !item.administered);
        });
    };

    const pendingNames = patientIds
        .map(id => state.patients.find(p => p.id === id))
        .filter(hasPendingMeds)
        .map(p => p?.name || p?.id);

    if (pendingNames.length > 0) {
        const { isConfirmed: force } = await Swal.fire({
            title: '⚠️ Medicações Pendentes',
            html: `Os pacientes abaixo têm prescrições com itens ainda não administrados:<br><br>
                   <strong>${pendingNames.join(', ')}</strong><br><br>
                   Encerrar sem administrar pode representar risco clínico. Deseja continuar mesmo assim?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ef4444',
            cancelButtonColor: '#64748b',
            confirmButtonText: 'Encerrar mesmo assim',
            cancelButtonText: '← Verificar medicações'
        });
        if (!force) return;
    }

    // ── 2. Confirmação geral ──────────────────────────────────────────────
    const { isConfirmed } = await Swal.fire({
        title: 'Encerrar Atendimentos?',
        text: `Confirmar alta de ${patientIds.length} paciente(s) da enfermaria?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Sim, Encerrar',
        cancelButtonText: 'Cancelar'
    });
    if (!isConfirmed) return;

    // ── 3. Batch atômico ──────────────────────────────────────────────────
    try {
        const batch = writeBatch(db);
        const now = new Date().toISOString();
        const actorName = state.userDisplayName || 'Enfermagem';

        patientIds.forEach(id => {
            const patRef = doc(db, `institutions/${state.establishmentId}/patients/${id}`);
            batch.update(patRef, {
                status: 'alta-enfermaria',          // STATUS.DISCHARGED_NURSING
                nursingAttendedBy: null,
                updatedAt: now,
                dischargedAt: now,
                dischargedBy: actorName,
                timeline: arrayUnion({
                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                    type: 'system',
                    timestamp: now,
                    authorName: actorName,
                    authorRole: 'enfermeiro',
                    content: 'Atendimento encerrado em lote pelo posto de enfermagem.'
                })
            });
        });

        await batch.commit();

        AudioService.playBeep();
        Toast.success(`${patientIds.length} atendimento(s) encerrado(s) com sucesso.`);

        // Limpa seleção na UI
        document.querySelectorAll('.patient-checkbox').forEach(cb => { cb.checked = false; });
        document.querySelectorAll('.section-select-all').forEach(cb => { cb.checked = false; });
        if (window.toggleBatchButton) window.toggleBatchButton();

        if (window.render) window.render();

    } catch (error) {
        console.error('Erro no encerramento em lote:', error);
        AudioService.playBuzz();
        Toast.error('Erro ao encerrar atendimentos. Tente novamente.');
    }
}

export const nursingModule = {
    init: initNursingModule,
    executeAdministration,
    batchCloseAttendances
};
