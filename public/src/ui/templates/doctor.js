import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { renderQueueTable, renderReturnTable, riskColors } from './queueTable.js';
import { ExamView } from '../ExamView.js';
import { qrBadgeHtml } from '../CancelQrDialog.js';
import { HospitalPrescriptionView } from '../HospitalPrescriptionView.js';

export const doctor = (patients, userUid, state) => {
    const config = state.config || {};
    const sorter = (a, b) => {
        const riskDifference = (a.priority || 99) - (b.priority || 99);
        if (riskDifference !== 0) return riskDifference;
        const priorityA = a.isPriority ? 1 : 0;
        const priorityB = b.isPriority ? 1 : 0;
        const legalPriorityDifference = priorityB - priorityA;
        if (legalPriorityDifference !== 0) return legalPriorityDifference;
        return (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0);
    };

    const waiting        = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter);
    const returning      = patients.filter(p => p.status === 'aguardando-retorno' || p.status === 'chamado-retorno').sort((a, b) => (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0));
    const attended       = patients.filter(p => (p.status === 'em-atendimento' || p.status === 'chamado-medico' || p.status === 'em-retorno') && p.attendedBy === userUid);
    const calledByOthers = patients.filter(p => p.status === 'chamado-medico' && p.attendedBy !== userUid).sort(sorter);
    const activePatient  = attended.find(p => p.status === 'em-atendimento' || p.status === 'em-retorno');
    const allQueuePatients = [...attended, ...waiting];

    const isCollapsed = state.doctorQueueCollapsed;

    const riskColors = {
        1: { bg: 'bg-red-100', border: 'border-red-500', text: 'text-red-700', label: 'EMERGÊNCIA' },
        2: { bg: 'bg-orange-100', border: 'border-orange-500', text: 'text-orange-700', label: 'MUITO URGENTE' },
        3: { bg: 'bg-yellow-100', border: 'border-yellow-500', text: 'text-yellow-700', label: 'URGENTE' },
        4: { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-700', label: 'POUCO URGENTE' },
        5: { bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-700', label: 'NÃO URGENTE' },
        6: { bg: 'bg-gray-100', border: 'border-gray-400', text: 'text-gray-600', label: 'ELETIVO' }
    };

    const getWaitInfo = (timestamp) => {
        if (!timestamp) return { time: '--:--', wait: '-' };
        const arrivalDate = new Date(timestamp.seconds * 1000);
        const timeStr = arrivalDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const diffMs = new Date() - arrivalDate;
        const diffMins = Math.floor(diffMs / 60000);
        let waitStr = diffMins < 60 ? `${diffMins} min` : `${Math.floor(diffMins / 60)}h ${diffMins % 60}m`;
        return { time: timeStr, wait: waitStr };
    };

    // ========================
    //  CONFIG PANEL (PRESERVED)
    // ========================
    // Badge de sala — verde se configurada, vermelho pulsante se não configurada
    const _drSaved   = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
    const _drRoomId  = _drSaved.room || '';
    const _drRoom    = (state.doctorRooms || []).find(r => r.id === _drRoomId);
    const _drRoomTxt = _drRoom?.name || '';
    const _drRoomBadge = _drRoomTxt
        ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-300">
               <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"/></svg>
               ${_drRoomTxt}
           </span>`
        : `<button onclick="document.getElementById('doctor-config-panel').classList.remove('hidden');document.getElementById('doctor-config-panel').scrollIntoView({behavior:'smooth',block:'nearest'})"
               class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-600 border border-red-300 animate-pulse hover:animate-none hover:bg-red-200 cursor-pointer">
               ⚠️ Consultório não configurado — clique aqui
           </button>`;

    let html = `
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-semibold text-gray-700 flex items-center gap-2 flex-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                Atendimento Médico
                ${_drRoomBadge}
            </h2>
            <div class="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                <button onclick="window.FinishedAttendancesModal.openModal()"
                        class="bg-blue-50 flex-1 sm:flex-none border border-blue-200 hover:bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition" title="Consultar histórico de atendimentos finalizados">
                    📋 <span class="hidden sm:inline">Finalizados</span>
                </button>
                <button onclick="document.getElementById('doctor-config-panel').classList.toggle('hidden')"
                        class="bg-gray-200 flex-1 sm:flex-none hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition mt-2 sm:mt-0">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                    <span class="hidden md:inline">Configurar Consultório</span>
                </button>
            </div>
        </div>

        <div id="doctor-config-panel" class="hidden bg-blue-50 border border-blue-200 p-4 rounded-lg mb-4 shadow-sm">
            <div class="flex items-center justify-between mb-3">
                <h3 class="font-bold text-blue-800 text-sm uppercase">Dados do Profissional (Salvos neste computador)</h3>
                <button onclick="document.getElementById('doctor-config-panel').classList.add('hidden')"
                    class="text-blue-400 hover:text-blue-700 hover:bg-blue-200 rounded-lg p-1 transition" title="Recolher painel">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
            </div>
            ${(() => { const _ds = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); const _u = window.state?.user || {}; const _v = (k, fb) => _ds[k] || _u[fb||k] || ''; return `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Sala de Atendimento</label>
                    <select id="local-room-select" onchange="window.saveDoctorLocalSettings()" class="w-full border rounded p-2 text-sm doctor-local-setting">
                        <option value="">— Selecione o Consultório —</option>
                        ${(state.doctorRooms||[]).map(r => `<option value="${r.id}" ${r.id === (_ds.room||'') ? 'selected' : ''}>${r.name}</option>`).join('')}
                    </select>
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Médico (Completo)</label>
                    <div class="relative">
                        <input type="text" id="local-doc-name" value="${_v('name','displayName')}"
                            onchange="window.saveDoctorLocalSettings()"
                            oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                            class="w-full border rounded p-2 pr-7 text-sm doctor-local-setting" placeholder="Ex: Dr. João Silva">
                        <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_v('name','displayName') ? '' : 'hidden'}"
                            onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));window.saveDoctorLocalSettings()">×</button>
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">CRM</label>
                    <div class="relative">
                        <input type="text" id="local-doc-crm" value="${_v('crm')}"
                            onchange="window.saveDoctorLocalSettings()"
                            oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                            class="w-full border rounded p-2 pr-7 text-sm doctor-local-setting" placeholder="Ex: 12345">
                        <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_v('crm') ? '' : 'hidden'}"
                            onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));window.saveDoctorLocalSettings()">×</button>
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1" title="Obrigatório na receita de anabolizantes (lista C5)">CPF do prescritor</label>
                    <input type="text" id="local-doc-cpf" value="${_v('cpf')}" onchange="window.saveDoctorLocalSettings()"
                        class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="000.000.000-00">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">UF CRM</label>
                    <select id="local-doc-uf" onchange="window.saveDoctorLocalSettings()" class="w-full border rounded p-2 text-sm doctor-local-setting">
                        <option value="">UF</option>
                        ${UFS.map(uf => `<option value="${uf}" ${uf === (_v('uf')||config.uf||'') ? 'selected' : ''}>${uf}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">CNS (Opcional)</label>
                    <div class="relative">
                        <input type="text" id="local-doc-cns" value="${_v('cns')}"
                            onchange="window.saveDoctorLocalSettings()"
                            oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                            class="w-full border rounded p-2 pr-7 text-sm doctor-local-setting" placeholder="Cartão SUS">
                        <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_v('cns') ? '' : 'hidden'}"
                            onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));window.saveDoctorLocalSettings()">×</button>
                    </div>
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Sigla Customizada do Conselho</label>
                    <div class="relative">
                        <input type="text" id="local-doc-council-custom" value="${_v('councilCustomAcronym')}"
                            onchange="window.saveDoctorLocalSettings()"
                            oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                            class="w-full border rounded p-2 pr-7 text-sm doctor-local-setting" placeholder="Ex: CREMEC (se diferente de CRM-UF)">
                        <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_v('councilCustomAcronym') ? '' : 'hidden'}"
                            onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));window.saveDoctorLocalSettings()">×</button>
                    </div>
                    <p class="mt-1 text-[10px] text-gray-400 italic">Preencha apenas se a sigla do seu conselho for diferente do padrão (Ex: CREMEC em vez de CRM-CE). Se vazio, será usado CRM-UF.</p>
                </div>
            </div>`; })()}
            <div class="mt-4 flex justify-end gap-2">
                <button onclick="window.clearDoctorLocalSettings()" class="border border-gray-300 text-gray-600 hover:bg-gray-50 font-bold py-2 px-4 rounded-lg text-sm transition">🗑️ Limpar campos</button>
                <button onclick="window.saveDoctorLocalSettings()" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">💾 Salvar Dados</button>
            </div>
            <p class="text-xs text-blue-600 mt-2">* Estes dados serão usados automaticamente nas impressões de receitas e atestados.</p>
        </div>
    `;

    // ========================
    //  MAIN 2-COLUMN LAYOUT
    // ========================
    html += `<div class="flex flex-col lg:flex-row gap-4 min-h-[calc(100vh-12rem)]">`;

    // COLUMN 1: Patient Queue (cards)
    if (isCollapsed) {
        html += `
            <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center py-4 cursor-pointer hover:bg-slate-50 transition border border-blue-200 shrink-0" onclick="window.toggleDoctorQueue()" title="Expandir Fila">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                <span class="text-blue-800 font-bold tracking-widest text-xs" style="writing-mode: vertical-rl; text-orientation: mixed;">FILA MÉDICA (${allQueuePatients.length})</span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-blue-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md overflow-hidden flex flex-col max-h-[80vh] shrink-0 transition-all duration-300" style="min-width:0; flex: 0 0 auto; width:100%;">
                <div class="p-3 border-b bg-blue-50 border-blue-100 flex justify-between items-center">
                    <h2 class="text-sm font-bold text-blue-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                        Fila Médica (${allQueuePatients.length})
                    </h2>
                    <button onclick="window.toggleDoctorQueue()" class="p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-100 rounded-md transition-colors" title="Recolher Fila">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg>
                    </button>
                </div>
                <div id="doctor-queue-scroll" class="overflow-y-auto flex-1">
                    ${returning.length > 0 ? renderReturnTable(returning) : ''}
                    ${calledByOthers.length > 0 ? renderCalledByOthersSection(calledByOthers, riskColors) : ''}
                    ${renderQueueTable(allQueuePatients, 'doctor', 'Fila Médica', 'bg-blue-50/50')}
                </div>
            </div>
        `;
    }

    // ============================
    //  COLUMN 2: Consultation Area
    // ============================
    html += `<div class="flex-1 flex flex-col h-full min-h-[500px] w-full lg:w-auto transition-all duration-300">`;

    if (activePatient) {
        const tD = activePatient.triageData || {};
        const gcs = tD.glasgow || {};
        const dn = activePatient.doctorNotes || {};

        // Lê o rascunho uma única vez — acessível em todo o bloco activePatient
        const _earlyDraft = (() => {
            try {
                const raw = localStorage.getItem(`draft_doctor_${state.establishmentId || 'x'}_${activePatient.id}`);
                return raw ? JSON.parse(raw) : null;
            } catch (_) { return null; }
        })();

        // Inject globals for prescriptions/certificates/diagnoses
        if (typeof window !== 'undefined') {
            window.savedPrescriptions = activePatient.receitas || [];
            window.savedCertificates = activePatient.atestados || [];
            // Pre-populate CID-10 state: prioriza rascunho local sobre Firestore
            const savedDiagnoses = dn.diagnoses && dn.diagnoses.length
                ? dn.diagnoses
                : (dn.cid ? [{ code: dn.cid, name: dn.diagnosis || '' }] : []);
            // Restaurar diagnósticos CID-10
            if (!window._cid10State) window._cid10State = { diagnoses: [], lastDoc: null, searchTerm: '' };
            window._cid10State.diagnoses =
                (_earlyDraft?.cid10Diagnoses?.length ? _earlyDraft.cid10Diagnoses : null) || savedDiagnoses;
            if (typeof window._renderCid10List === 'function') {
                setTimeout(() => window._renderCid10List(), 0);
            }
            // Restaurar itens de urgência (v2 traz objetos {text,raw,...}; v1 traz strings)
            window._urgencyItems =
                (_earlyDraft?.urgencyItems?.length ? _earlyDraft.urgencyItems : null)
                || activePatient.doctorNotes?.urgencyPrescriptions
                || [];
            if (typeof window._renderUrgencyList === 'function') {
                setTimeout(() => window._renderUrgencyList(), 0);
            }
        }

        // Permissão de gestão de modelos (admin/diretor)
        const _isTemplateAdmin = (() => {
            if (state.permissions?.is_sys_admin) return true;
            const role = (window._ctxSelectedRole?.name || '').toLowerCase();
            return ['admin','diretor','gestor','gerente','clinical_director','unit_admin'].some(r => role.includes(r));
        })();

        // SOAP: reutiliza _earlyDraft (já lido acima) ou lê se activePatient não tinha dados de urgência
        const _draftData = (() => {
            const d = _earlyDraft ?? null;
            if (!d) return null;
            // Migração v1→v2: 'evolution' texto puro → 'subjective'
            if (d.evolution && !d.subjective && d._version !== 2) {
                return { subjective: d.evolution, objective: '', assessment: d.assessment || '', _migrated: true };
            }
            return d;
        })();
        // Valores iniciais para os editores Quill (HTML ou texto puro — Quill aceita ambos)
        const _defaultSubjective = _draftData?.subjective ?? dn.subjective ?? dn.evolution ?? '';
        const _defaultObjective  = _draftData?.objective  ?? dn.objective  ?? '';
        const _draftAssess       = _draftData?.assessment ?? null;
        // Persistência de estado dos painéis inline (desfecho, encaminhamento)
        const _outcome      = _draftData?.outcome      || 'permanencia';
        const _permDest     = _draftData?.permDest    || 'medicacao';
        const _faFinalized  = _draftData?.faFinalized || false;
        const _ref          = _draftData?.referralData || null;
        const _refManPri = _ref?.manchesterPriority  ?? 4;
        const _aihDocTipo   = _draftData?.aihData?.doctorTipoDoc || 'CNS';
        const _fa           = _draftData?.faData || {};  // FA patient data for AIH read-only display
        const _faP          = (v) => (v || '—').toUpperCase(); // uppercase helper for read-only fields

        // Render prescriptions
        const receitasList = activePatient.receitas || [];
        const receitasHtml = receitasList.length > 0 ? receitasList.map((receita, index) => { const qr = qrBadgeHtml(receita, index, { compact: true }); return `
            <div class="flex justify-between items-center bg-white p-3 border border-slate-200 rounded-xl shadow-sm hover:shadow-md transition mb-2 border-l-4 border-l-blue-500">
                <div class="flex items-center gap-3">
                    <span class="text-xl bg-blue-100 p-2 rounded-xl text-blue-600">📄</span>
                    <div>
                        <div class="text-[10px] text-slate-400 font-bold">${receita.date} às ${receita.time} ${qr.badge}</div>
                        <div class="font-bold text-sm text-slate-800 line-clamp-1">${receita.summary || 'Receita Médica'}</div>
                    </div>
                </div>
                <div class="flex gap-1.5">
                    <button onclick="window.printSavedPrescription(${index})" class="text-purple-600 hover:text-purple-800 p-1.5 bg-purple-100 hover:bg-purple-200 rounded-lg transition text-xs" title="Imprimir">🖨️</button>
                    <button onclick="window.viewPrescription(${index})" class="text-blue-500 hover:text-blue-700 p-1.5 bg-blue-100 rounded-lg text-xs" title="Visualizar">👁️</button>
                    <button onclick="window.editPrescription(${index})" class="text-yellow-600 hover:text-yellow-700 p-1.5 bg-yellow-100 rounded-lg text-xs" title="Editar">✏️</button>
                    ${qr.btn}
                    <button onclick="window.deletePrescription(${index})" class="text-red-500 hover:text-red-700 p-1.5 bg-red-100 rounded-lg text-xs" title="Excluir">🗑️</button>
                </div>
            </div>
        `; }).join('') : '<p class="text-sm text-slate-500 italic">Nenhuma receita gerada ainda.</p>';

        // Render certificates
        const atestadosList = activePatient.atestados || [];
        const atestadosHtml = atestadosList.length > 0 ? atestadosList.map((atestado, index) => `
            <div class="flex justify-between items-center bg-white p-3 border border-slate-200 rounded-xl shadow-sm hover:shadow-md transition mb-2 border-l-4 border-l-green-500">
                <div class="flex items-center gap-3">
                    <span class="text-xl bg-green-100 p-2 rounded-xl text-green-600">📝</span>
                    <div>
                        <div class="text-[10px] text-slate-400 font-bold">${atestado.date} às ${atestado.time}</div>
                        <div class="font-bold text-sm text-slate-800 line-clamp-1">${atestado.summary || 'Atestado Médico'}</div>
                    </div>
                </div>
                <div class="flex gap-1.5">
                    <button onclick="window.printSavedCertificate(${index})" class="text-purple-600 hover:text-purple-800 p-1.5 bg-purple-100 hover:bg-purple-200 rounded-lg transition text-xs" title="Imprimir">🖨️</button>
                    <button onclick="window.viewCertificate(${index})" class="text-blue-500 hover:text-blue-700 p-1.5 bg-blue-100 rounded-lg text-xs" title="Visualizar">👁️</button>
                    <button onclick="window.editCertificate(${index})" class="text-yellow-600 hover:text-yellow-700 p-1.5 bg-yellow-100 rounded-lg text-xs" title="Editar">✏️</button>
                    <button onclick="window.deleteCertificate(${index})" class="text-red-500 hover:text-red-700 p-1.5 bg-red-100 rounded-lg text-xs" title="Excluir">🗑️</button>
                </div>
            </div>
        `).join('') : '<p class="text-sm text-slate-500 italic">Nenhum atestado gerado ainda.</p>';

        const prio = getPriorityClass(activePatient.priority);
        const riskStyle = riskColors[activePatient.priority] || riskColors[6];

        html += `
            <div id="doctor-form-container" class="bg-white p-4 sm:p-6 rounded-lg shadow-md flex-1 flex flex-col overflow-y-auto">

                <!-- TARJETA PERSISTENTE: aparece quando o cabeçalho sai da tela ao rolar -->
                <div id="doctor-sticky-header"
                     class="hidden sticky top-0 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 mb-3
                            bg-white border-b border-gray-200 shadow-sm
                            flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="shrink-0 px-2 py-0.5 rounded text-xs font-bold ${riskStyle.bg} ${riskStyle.text} border ${riskStyle.border}">
                            ${riskStyle.label}
                        </span>
                        <span class="font-bold text-gray-800 text-sm truncate">${activePatient.name}</span>
                        <span class="text-xs text-gray-400 shrink-0">${activePatient.age} · #${activePatient.visitId || 'N/A'}</span>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button onclick="window.recallCurrentPatient('doctor')"
                                class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-bold hover:bg-blue-200 transition"
                                title="Chamar novamente">
                            🔊 Chamar
                        </button>
                        <div id="doctor-sticky-timer"
                             class="bg-blue-50 text-blue-800 px-2 py-1 rounded font-mono font-bold text-sm border border-blue-200">
                            00:00
                        </div>
                    </div>
                </div>

                <!-- HEADER: Patient info + Timer -->
                <div id="doctor-patient-header" class="flex justify-between items-start border-b pb-4 mb-4">
                    <div class="flex-1">
                        <h1 class="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            ${activePatient.name}
                            <span class="text-sm text-gray-500 font-normal">#${activePatient.visitId || 'N/A'}</span>
                        </h1>
                        <div class="text-sm text-gray-500 mt-1 flex gap-3 flex-wrap">
                            <span>${activePatient.age}</span><span>•</span>
                            <span>${activePatient.gender === 'M' ? 'Masculino' : (activePatient.gender === 'F' ? 'Feminino' : 'Indeterminado')}</span><span>•</span>
                            <span>DN: ${formatBirthdateString(activePatient.birthdate)}</span><span>•</span>
                            <span class="font-bold ${riskStyle.text}">${riskStyle.label}</span>
                        </div>
                        ${(activePatient.cpf || activePatient.cns) ? `<div class="text-xs text-gray-400 mt-0.5 flex gap-3 flex-wrap">${activePatient.cpf ? `<span>🪪 CPF: <span class="font-mono">${activePatient.cpf}</span></span>` : ''}${activePatient.cns ? `<span>🏥 CNS: <span class="font-mono">${activePatient.cns}</span></span>` : ''}</div>` : ''}
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                        <button onclick="window.recallCurrentPatient('doctor')"
                            class="px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-xs font-bold transition flex items-center gap-1"
                            title="Chamar novamente (tocar som + anúncio)">
                            🔊 Chamar
                        </button>
                        <div id="doctor-consultation-timer" class="bg-blue-50 text-blue-800 px-3 py-1.5 rounded font-mono font-bold text-lg border border-blue-200">00:00</div>
                    </div>
                </div>

                <!-- QR SCANNER SEGURO — leitura da pulseira/ficha criptografada -->
                <div id="doctor-qr-scanner-panel" class="mb-4">
                    <button onclick="document.getElementById('doctor-qr-scanner-inner').classList.toggle('hidden')"
                        class="w-full flex items-center justify-between px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 transition">
                        <span class="flex items-center gap-1.5">🔒 Verificar Pulseira / QR Seguro</span>
                        <span class="text-slate-400 text-[10px]">▼</span>
                    </button>
                    <div id="doctor-qr-scanner-inner" class="hidden mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                        <p class="text-[10px] text-slate-500">Mire o leitor na Pulseira ou Ficha de Atendimento para verificar a identidade do paciente.</p>
                        <div class="flex gap-2">
                            <input id="doctor-qr-scan-input"
                                type="text"
                                class="flex-1 text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-300 bg-white"
                                placeholder="Aguardando leitura do scanner…"
                                autocomplete="off"
                                spellcheck="false">
                            <button onclick="window.processDoctorQRScan()"
                                class="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition shrink-0">
                                Verificar
                            </button>
                            <button onclick="document.getElementById('doctor-qr-scan-input').value='';document.getElementById('doctor-qr-scan-result').innerHTML=''"
                                class="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-600 text-xs font-bold rounded-lg transition shrink-0">
                                Limpar
                            </button>
                        </div>
                        <div id="doctor-qr-scan-result"></div>
                    </div>
                </div>

                <!-- TRIAGE VITALS GRID -->
                <div class="bg-gray-50 p-4 rounded-lg border border-gray-200 mb-4">
                    <div class="flex justify-between items-center mb-3">
                        <h3 class="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                            Dados da Triagem
                        </h3>
                        <button onclick="window.importVitalsToNotes()" class="text-xs text-blue-600 hover:underline flex items-center gap-1 font-bold">⬇ Importar Sinais</button>
                    </div>
                    <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2 mb-3 text-xs">
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">Peso</span><b>${tD.peso || '-'} kg</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">PA</span><b>${tD.pressao || '-'}</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">Temp</span><b>${tD.temp || '-'} °C</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">FC</span><b>${tD.fc || '-'} bpm</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">FR</span><b>${tD.fr || '-'} irpm</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">HGT</span><b>${tD.hgt || '-'}</b></div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">SpO2</span><b class="text-blue-600">${tD.spo2 || '-'}%</b>${tD.spo2_comp ? `<span class="block text-[10px] text-gray-500">(${tD.spo2_comp})</span>` : ''}</div>
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">Glasgow</span><b>${tD.glasgowTotal || '-'}</b>${(gcs.ao || gcs.rv || gcs.rm) ? `<span class="block text-[10px] text-gray-500">AO:${gcs.ao || '?'} RV:${gcs.rv || '?'} RM:${gcs.rm || '?'}</span>` : ''}</div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm mb-2">
                        <div>
                            <span class="text-xs font-bold text-gray-500 block">Queixa Principal:</span>
                            <p class="text-gray-800 font-medium">${tD.queixaPrincipal || 'Não informado'}</p>
                        </div>
                        <div class="space-y-1">
                            <div class="text-xs"><span class="font-bold text-gray-500">Comorbidades:</span> <span class="ml-1 text-gray-700">${tD.comorbidades || 'Nega'}</span></div>
                            <div class="text-xs"><span class="font-bold text-red-500">⚠ Alergias:</span> <span class="ml-1 font-bold text-red-700 ${(tD.alergias && tD.alergias !== 'Nega' && tD.alergias !== 'NEGA') ? 'px-2 py-0.5 rounded allergy-alert bg-red-50' : ''}">${tD.alergias || 'Nega'}</span></div>
                        </div>
                    </div>

                    ${tD.historico ? `
                    <div class="bg-white border border-gray-200 rounded p-2 mb-2 text-xs">
                        <span class="text-gray-400 font-bold block mb-0.5">📋 Anamnese (Enfermagem):</span>
                        <p class="text-gray-700 leading-relaxed whitespace-pre-wrap">${tD.historico}</p>
                    </div>` : ''}

                    ${(tD.dum || tD.ig || tD.gestacoes) ? `
                    <div class="bg-pink-50 border border-pink-200 rounded-lg p-2.5 text-xs mt-1">
                        <span class="text-pink-700 font-bold flex items-center gap-1 mb-1.5">🤰 Dados Obstétricos</span>
                        <div class="grid grid-cols-3 md:grid-cols-5 gap-2">
                            ${tD.dum ? `<div class="bg-white rounded p-1.5 border border-pink-100"><span class="block text-pink-400">DUM</span><b>${tD.dum}</b></div>` : ''}
                            ${tD.ig ? `<div class="bg-white rounded p-1.5 border border-pink-100"><span class="block text-pink-400">IG</span><b>${tD.ig}</b></div>` : ''}
                            ${tD.gestacoes ? `<div class="bg-white rounded p-1.5 border border-pink-100"><span class="block text-pink-400">G</span><b>${tD.gestacoes}</b></div>` : ''}
                            ${tD.partos ? `<div class="bg-white rounded p-1.5 border border-pink-100"><span class="block text-pink-400">P</span><b>${tD.partos}</b></div>` : ''}
                            ${tD.abortos ? `<div class="bg-white rounded p-1.5 border border-pink-100"><span class="block text-pink-400">A</span><b>${tD.abortos}</b></div>` : ''}
                        </div>
                    </div>` : ''}
                </div>

                <!-- SOAP NOTES -->
                <div class="space-y-3 mb-4">
                    <!-- Botão de Modelos de Atendimento (bundle) -->
                    <div class="flex justify-end gap-1.5">
                        <button onclick="window.saveEncounterAsTemplate()"
                            class="text-xs text-indigo-600 hover:text-indigo-800 font-bold px-3 py-1.5 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition flex items-center gap-1.5"
                            title="Salvar campos S+O+A atuais como modelo de atendimento">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/></svg>
                            Salvar como Modelo
                        </button>
                        <button onclick="window.openConsultationTemplates()"
                            class="text-xs text-indigo-600 hover:text-indigo-800 font-bold px-3 py-1.5 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition flex items-center gap-1.5">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
                            Modelos de Atendimento
                        </button>
                        ${_isTemplateAdmin ? `
                        <button onclick="window.openTemplatesAdmin()"
                            class="text-xs text-gray-500 hover:text-gray-700 px-2.5 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 transition flex items-center gap-1.5"
                            title="Gerenciar modelos e snippets">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                            Gerenciar
                        </button>` : ''}
                    </div>

                    <!-- S — Subjetivo (Anamnese) -->
                    <div>
                        <div class="flex justify-between items-center mb-1">
                            <label class="text-sm font-bold text-gray-700 flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/></svg>
                                <span class="text-blue-700">S</span> — Subjetivo (Anamnese)
                            </label>
                            <div class="flex items-center gap-1">
                                <button onclick="window.saveFieldAsTemplate('subjective')"
                                    class="text-xs text-blue-600 hover:text-blue-800 font-bold px-2 py-1 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition flex items-center gap-1"
                                    title="Salvar Subjetivo como modelo">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/></svg>
                                    Salvar
                                </button>
                                <button onclick="window.openSectionTemplates('subjective')"
                                    class="text-xs text-blue-600 hover:text-blue-800 font-bold px-2 py-1 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition flex items-center gap-1">
                                    📑 Modelos
                                </button>
                            </div>
                        </div>
                        <!-- Container Quill — inicializado em main.js após render() -->
                        <div id="doctor-subj-editor"
                             class="bg-white border border-gray-300 rounded-lg soap-quill-editor"
                             style="min-height:180px;"
                             data-draft="${encodeURIComponent(_defaultSubjective)}"></div>
                    </div>

                    <!-- O — Objetivo (Exame Físico) -->
                    <div>
                        <div class="flex justify-between items-center mb-1">
                            <label class="text-sm font-bold text-gray-700 flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-teal-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>
                                <span class="text-teal-700">O</span> — Objetivo (Exame Físico)
                            </label>
                            <div class="flex items-center gap-1">
                                <button onclick="window.saveFieldAsTemplate('objective')"
                                    class="text-xs text-teal-600 hover:text-teal-800 font-bold px-2 py-1 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 transition flex items-center gap-1"
                                    title="Salvar Objetivo como modelo">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/></svg>
                                    Salvar
                                </button>
                                <button onclick="window.openSectionTemplates('objective')"
                                    class="text-xs text-teal-600 hover:text-teal-800 font-bold px-2 py-1 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 transition flex items-center gap-1">
                                    📑 Modelos
                                </button>
                            </div>
                        </div>
                        <div id="doctor-obj-editor"
                             class="bg-white border border-gray-300 rounded-lg soap-quill-editor"
                             style="min-height:180px;"
                             data-draft="${encodeURIComponent(_defaultObjective)}"></div>
                    </div>

                    <!-- A — Avaliação / Conduta -->
                    <div>
                        <div class="flex justify-between items-center mb-1">
                            <label class="text-sm font-bold text-gray-700 flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
                                <span class="text-orange-700">A</span> — Avaliação / Conduta
                            </label>
                            <button onclick="window.saveFieldAsTemplate('assessment')"
                                class="text-xs text-orange-600 hover:text-orange-800 font-bold px-2 py-1 bg-orange-50 border border-orange-200 rounded hover:bg-orange-100 transition flex items-center gap-1"
                                title="Salvar Avaliação como modelo">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/></svg>
                                Salvar
                            </button>
                        </div>
                        <textarea id="doctor_assessment" data-snippet-enabled="true" class="w-full h-16 p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Impressão diagnóstica... (/ ou ; para snippets)">${_draftAssess ?? dn.assessment ?? ''}</textarea>
                    </div>
                    <!-- CID-10: Busca e Lista de Diagnósticos -->
                    <div class="border border-gray-200 rounded-lg p-3 bg-gray-50/50">
                        <label class="text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                            Diagnósticos CID-10
                        </label>
                        <div class="relative mb-2">
                            <input type="text" id="cid10-search-input"
                                class="w-full p-2 pr-8 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                                placeholder="Buscar CID-10 (ex: pneumonia, J18...)"
                                autocomplete="off"
                                oninput="window._cid10Search(this.value)">
                            <span id="cid10-search-spinner" class="hidden absolute right-2 top-2.5 text-blue-400 text-xs">⏳</span>
                            <div id="cid10-dropdown" class="hidden absolute z-50 w-full top-full left-0 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto text-sm mt-0.5"></div>
                        </div>
                        <div id="cid10-selected-list" class="space-y-1 mt-1"></div>
                        <!-- Hidden backward-compat inputs read by main.js finish consultation handler -->
                        <input type="hidden" id="doctor_cid" value="${dn.cid || ''}">
                        <input type="hidden" id="doctor_diagnosis" value="${dn.diagnosis || ''}">
                    </div>
                </div>

                <!-- PRESCRIÇÃO NA URGÊNCIA -->
                <div class="border border-orange-200 rounded-lg p-3 bg-orange-50/30 mb-4">
                    <div class="flex justify-between items-center mb-2">
                        <label class="text-sm font-bold text-orange-700 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                            🚨 Prescrição na Urgência
                        </label>
                        <div class="flex items-center gap-1">
                            <button onclick="window.saveUrgencyAsTemplate()"
                                class="text-xs text-orange-600 hover:text-orange-800 font-bold px-2 py-1 bg-white border border-orange-200 rounded hover:bg-orange-50 transition flex items-center gap-1"
                                title="Salvar itens de urgência como modelo">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/></svg>
                                Salvar
                            </button>
                            <button onclick="window.openUrgencyTemplates()" class="text-xs text-orange-600 hover:text-orange-800 font-bold px-2 py-1 bg-white border border-orange-200 rounded hover:bg-orange-50 transition flex items-center gap-1">📑 Modelos</button>
                        </div>
                    </div>
                    <div class="flex gap-2 mb-2">
                        <input type="text" id="urgency-presc-input"
                            class="flex-1 border border-orange-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-orange-400 outline-none bg-white"
                            placeholder="Ex: Dipirona @{peso*15}mg EV 6/6h, ECG, orientações..."
                            onkeydown="if(event.key==='Enter'){event.preventDefault(); window.addUrgencyItem();}"
                        >
                        <button onclick="window.addUrgencyItem()" class="bg-orange-500 hover:bg-orange-600 text-white font-bold px-4 py-2 rounded-lg text-sm transition shadow-sm">+</button>
                    </div>
                    <div id="urgency-presc-list" class="space-y-1 max-h-40 overflow-y-auto">
                        <p id="urgency-presc-empty" class="text-xs text-gray-400 italic text-center py-2">Nenhum item adicionado. Digite e pressione "+" ou Enter.</p>
                    </div>

                    <!-- CONDUTAS / ORIENTAÇÕES -->
                    <div class="mt-3 border-t border-orange-100 pt-3">
                        <label class="text-xs font-bold text-teal-700 flex items-center gap-1 mb-1">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                            Condutas / Orientações
                        </label>
                        <div class="flex gap-2 mb-1.5">
                            <input type="text" id="conduta-input"
                                class="flex-1 border border-teal-300 rounded-lg p-1.5 text-xs focus:ring-2 focus:ring-teal-400 outline-none bg-white"
                                placeholder="Ex: Repouso, retornar se piora, dieta líquida..."
                                onkeydown="if(event.key==='Enter'){event.preventDefault(); window.addConduta();}"
                            >
                            <button onclick="window.addConduta()" class="bg-teal-600 hover:bg-teal-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition shadow-sm">+</button>
                        </div>
                        <div id="conduta-list" class="space-y-1 max-h-32 overflow-y-auto">
                            <p id="conduta-empty" class="text-xs text-gray-400 italic text-center py-1">Nenhuma conduta adicionada.</p>
                        </div>
                    </div>
                </div>

                <!-- TABS: Receitas / Atestados / Exames / Encaminhamento -->
                <div class="bg-white border rounded shadow-sm overflow-hidden flex-1 flex flex-col mb-4">
                    <div class="bg-gray-50 border-b flex flex-wrap">
                        <button onclick="window.setDoctorActiveTab('prescriptions')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold bg-white text-blue-600 border-b-2 border-blue-600" data-tab="prescriptions">💊 Receitas</button>
                        <button onclick="window.setDoctorActiveTab('hosp-prescriptions')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="hosp-prescriptions">💉 Prescrição Hosp.</button>
                        <button onclick="window.setDoctorActiveTab('certificates')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="certificates">📝 Atestados</button>
                        <button onclick="window.setDoctorActiveTab('exams')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="exams">🩻 Radiologia e Imagem</button>
                        <button onclick="window.setDoctorActiveTab('lab-exams')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="lab-exams">🔬 Exames Laboratoriais</button>
                        <button onclick="window.setDoctorActiveTab('referral')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="referral">🔗 Encaminhamento</button>
                        <button onclick="window.setDoctorActiveTab('care-timeline')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="care-timeline">🕐 Linha do Tempo</button>
                    </div>
                    <div class="p-4 flex-1 bg-gray-50/30 overflow-y-auto">
                        <!-- Tab: Prescriptions -->
                        <div id="doctor-tab-prescriptions" class="doctor-tab-content">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-blue-800 flex items-center gap-2">📄 Receitas</h4>
                                <button type="button" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-id="${activePatient.id}" data-nome="${activePatient.name}" data-nasc="${activePatient.birthdate}" data-peso="${activePatient.weight || ''}" data-cpf="${activePatient.cpf || ''}" data-endereco="${activePatient.address || ''}" data-gender="${activePatient.gender || ''}" data-altura="${activePatient.triageData?.altura || ''}" data-alergias="${(activePatient.triageData?.alergias || '').replace(/"/g, '&quot;')}"
                                    onclick="window.abrirPrescricao(this)">
                                    <span>+ Nova Receita</span>
                                </button>
                            </div>
                            <div id="prescription-history-list" class="space-y-2">${receitasHtml}</div>
                        </div>
                        <!-- Tab: Hospital Prescriptions -->
                        <div id="doctor-tab-hosp-prescriptions" class="doctor-tab-content hidden">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-emerald-800 flex items-center gap-2">💉 Prescrição Hospitalar</h4>
                                <button type="button" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-action="open-hosp-presc-modal" data-id="${activePatient.id}">
                                    <span>+ Nova Prescrição</span>
                                </button>
                            </div>
                            <div id="hosp-presc-list" class="space-y-2">${HospitalPrescriptionView.getListHTML(activePatient.hospitalPrescriptions || [])}</div>
                        </div>
                        <!-- Tab: Certificates -->
                        <div id="doctor-tab-certificates" class="doctor-tab-content hidden">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-green-800 flex items-center gap-2">📝 Atestados</h4>
                                <button type="button" class="bg-green-600 hover:bg-green-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-id="${activePatient.id}" data-nome="${activePatient.name}" data-nasc="${activePatient.birthdate}" data-peso="${activePatient.weight || ''}" data-cpf="${activePatient.cpf || ''}" data-endereco="${activePatient.address || ''}" data-gender="${activePatient.gender || ''}" data-altura="${activePatient.triageData?.altura || ''}" data-alergias="${(activePatient.triageData?.alergias || '').replace(/"/g, '&quot;')}"
                                    onclick="window.openCertificate(this)">
                                    <span>+ Novo Atestado</span>
                                </button>
                            </div>
                            <div id="certificate-history-list" class="space-y-2">${atestadosHtml}</div>
                        </div>
                        <!-- Tab: Exams (Radiologia) -->
                        <div id="doctor-tab-exams" class="doctor-tab-content hidden">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-purple-800 flex items-center gap-2">🩻 Radiologia e Imagem</h4>
                                <button type="button" class="bg-purple-600 hover:bg-purple-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-action="open-exam-modal" data-id="${activePatient.id}">
                                    <span>+ Nova Solicitação</span>
                                </button>
                            </div>
                            <div id="exam-requests-list" class="space-y-2">${ExamView.getListHTML(activePatient.imagingRequests || [])}</div>
                        </div>
                        <!-- Tab: Lab Exams -->
                        <div id="doctor-tab-lab-exams" class="doctor-tab-content hidden">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-teal-800 flex items-center gap-2">🔬 Exames Laboratoriais</h4>
                                <button type="button" class="bg-teal-600 hover:bg-teal-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-action="open-lab-exam-modal" data-id="${activePatient.id}">
                                    <span>+ Nova Solicitação Lab</span>
                                </button>
                            </div>
                            <div id="lab-exam-requests-list" class="space-y-2">
                                ${(activePatient.labRequests || []).length === 0
                ? '<p class="text-sm text-slate-500 italic">Nenhuma solicitação laboratorial.</p>'
                : (activePatient.labRequests || []).map((req, idx) => `
                                    <div class="flex justify-between items-center bg-white p-3 border border-slate-200 rounded-xl shadow-sm mb-2 border-l-4 border-l-teal-500">
                                        <div class="flex items-center gap-3">
                                            <span class="text-xl bg-teal-100 p-2 rounded-xl text-teal-600">🔬</span>
                                            <div>
                                                <div class="text-[10px] text-slate-400 font-bold">${req.createdAt ? new Date(req.createdAt).toLocaleDateString('pt-BR') : ''}</div>
                                                <div class="font-bold text-sm text-slate-800">${req.exams?.map(e => e.name || e).join(', ') || 'Solicitação Lab.'}</div>
                                                <div class="text-[10px] text-teal-600 font-bold">${req.destination === 'interno' ? '🏥 Interno' : '📄 Externo/Impressão'}</div>
                                            </div>
                                        </div>
                                        <div class="flex gap-1.5">
                                            <button onclick="window.printLabRequest(${idx})" class="text-purple-600 hover:text-purple-800 p-1.5 bg-purple-100 hover:bg-purple-200 rounded-lg transition text-xs" title="Imprimir">🖨️</button>
                                            <button onclick="window.editLabRequest(${idx})" class="text-yellow-600 hover:text-yellow-700 p-1.5 bg-yellow-100 rounded-lg text-xs" title="Editar">✏️</button>
                                            <button onclick="window.deleteLabRequest(${idx})" class="text-red-500 hover:text-red-700 p-1.5 bg-red-100 rounded-lg text-xs" title="Excluir">🗑️</button>
                                        </div>
                                    </div>`).join('')
            }
                            </div>
                        </div>
                        <!-- Tab: Referral / Encaminhamento -->
                        <div id="doctor-tab-referral" class="doctor-tab-content hidden">
                            <div class="space-y-4">

                                <!-- Manchester Protocol Priority -->
                                <div class="bg-white border border-gray-200 rounded-xl p-3">
                                    <p class="text-xs font-bold text-gray-600 uppercase mb-3 flex items-center gap-1">🟡 Prioridade — Protocolo de Manchester</p>
                                    <div class="flex gap-2 flex-wrap">
                                        <label class="cursor-pointer">
                                            <input type="radio" name="ref-manchester" value="1" class="sr-only" ${_refManPri===1?'checked':''} onchange="window._setRefPriority(1,'Vermelho')">
                                            <div id="ref-man-btn-1" class="px-3 py-2 rounded-xl text-xs font-bold bg-red-600 text-white transition-all duration-200 text-center ${_refManPri===1?'scale-110 ring-2 ring-offset-2 ring-white':'scale-90 opacity-40 grayscale'}">
                                                🔴 Vermelho<br><span class="text-[10px] font-normal">Imediato</span>
                                            </div>
                                        </label>
                                        <label class="cursor-pointer">
                                            <input type="radio" name="ref-manchester" value="2" class="sr-only" ${_refManPri===2?'checked':''} onchange="window._setRefPriority(2,'Laranja')">
                                            <div id="ref-man-btn-2" class="px-3 py-2 rounded-xl text-xs font-bold bg-orange-500 text-white transition-all duration-200 text-center ${_refManPri===2?'scale-110 ring-2 ring-offset-2 ring-white':'scale-90 opacity-40 grayscale'}">
                                                🟠 Laranja<br><span class="text-[10px] font-normal">Muito Urgente</span>
                                            </div>
                                        </label>
                                        <label class="cursor-pointer">
                                            <input type="radio" name="ref-manchester" value="3" class="sr-only" ${_refManPri===3?'checked':''} onchange="window._setRefPriority(3,'Amarelo')">
                                            <div id="ref-man-btn-3" class="px-3 py-2 rounded-xl text-xs font-bold bg-yellow-400 text-gray-900 transition-all duration-200 text-center ${_refManPri===3?'scale-110 ring-2 ring-offset-2 ring-white':'scale-90 opacity-40 grayscale'}">
                                                🟡 Amarelo<br><span class="text-[10px] font-normal">Urgente</span>
                                            </div>
                                        </label>
                                        <label class="cursor-pointer">
                                            <input type="radio" name="ref-manchester" value="4" class="sr-only" ${_refManPri===4?'checked':''} onchange="window._setRefPriority(4,'Verde')">
                                            <div id="ref-man-btn-4" class="px-3 py-2 rounded-xl text-xs font-bold bg-green-500 text-white transition-all duration-200 text-center ${_refManPri===4?'scale-110 ring-2 ring-offset-2 ring-white':'scale-90 opacity-40 grayscale'}">
                                                🟢 Verde<br><span class="text-[10px] font-normal">Pouco Urgente</span>
                                            </div>
                                        </label>
                                        <label class="cursor-pointer">
                                            <input type="radio" name="ref-manchester" value="5" class="sr-only" ${_refManPri===5?'checked':''} onchange="window._setRefPriority(5,'Azul')">
                                            <div id="ref-man-btn-5" class="px-3 py-2 rounded-xl text-xs font-bold bg-blue-500 text-white transition-all duration-200 text-center ${_refManPri===5?'scale-110 ring-2 ring-offset-2 ring-white':'scale-90 opacity-40 grayscale'}">
                                                🔵 Azul<br><span class="text-[10px] font-normal">Não Urgente</span>
                                            </div>
                                        </label>
                                    </div>
                                </div>

                                <!-- Specialty + Target Facility -->
                                <div class="grid grid-cols-2 gap-3">
                                    <div>
                                        <label class="text-xs font-bold text-gray-600 block mb-1">Especialidade / Serviço</label>
                                        <select id="ref-specialty" onchange="window._autosaveRefDraft()" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-purple-400 outline-none bg-white">
                                            <option value="">Selecionar...</option>
                                            ${['Cardiologia','Neurologia','Ortopedia / Trauma','Pneumologia','Gastroenterologia','Nefrologia','Endocrinologia','Oncologia','Psiquiatria','Pediatria','Geriatria','Cirurgia Geral','Cirurgia Vascular','Cirurgia Torácica','Dermatologia','Oftalmologia','Otorrinolaringologia','Urologia','Ginecologia / Obstetrícia','Hematologia','Infectologia','Reumatologia','UTI Adulto','UTI Pediátrica','Hemodinâmica','Serviço Social','Fisioterapia','Outra'].map(s=>`<option ${s===(_ref?.specialty||'')?'selected':''}>${s}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div>
                                        <label class="text-xs font-bold text-gray-600 block mb-1">Unidade / Serviço Destino</label>
                                        <input type="text" id="ref-target-facility" placeholder="Ex: Hospital Regional..."
                                            value="${_ref?.targetFacility||''}"
                                            onchange="window._autosaveRefDraft()"
                                            class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-purple-400 outline-none">
                                    </div>
                                </div>

                                <!-- Justification -->
                                <div>
                                    <label class="text-xs font-bold text-gray-600 block mb-1">Justificativa Clínica</label>
                                    <textarea id="ref-justification" rows="3" placeholder="Descreva o motivo do encaminhamento..."
                                        oninput="window._autosaveRefDraft()"
                                        class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-purple-400 outline-none resize-none">${_ref?.justification||''}</textarea>
                                </div>

                                <!-- Cópia Padronizada buttons -->
                                <div class="border border-gray-200 rounded-xl p-3 bg-gray-50/60">
                                    <p class="text-xs font-bold text-gray-600 uppercase mb-2">📋 Cópia Padronizada para Área de Transferência</p>
                                    <div class="flex gap-2 flex-wrap">
                                        <button type="button" onclick="window._copySoapToClipboard()"
                                            class="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition shadow-sm">
                                            📄 Copiar SOAP
                                        </button>
                                        <button type="button"
                                            data-pressao="${tD.pressao || '-'}" data-temp="${tD.temp || '-'}"
                                            data-fc="${tD.fc || '-'}" data-fr="${tD.fr || '-'}"
                                            data-spo2="${tD.spo2 || '-'}" data-peso="${tD.peso || '-'}"
                                            data-altura="${tD.altura || '-'}" data-hgt="${tD.hgt || '-'}"
                                            onclick="window._copyVitalsToClipboard(this)"
                                            class="flex items-center gap-1.5 px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg transition shadow-sm">
                                            🩺 Copiar Vitais
                                        </button>
                                        <button type="button"
                                            data-pressao="${tD.pressao || '-'}" data-temp="${tD.temp || '-'}"
                                            data-fc="${tD.fc || '-'}" data-fr="${tD.fr || '-'}"
                                            data-spo2="${tD.spo2 || '-'}" data-peso="${tD.peso || '-'}"
                                            data-altura="${tD.altura || '-'}" data-hgt="${tD.hgt || '-'}"
                                            onclick="window._copyFullReferralToClipboard(this)"
                                            class="flex items-center gap-1.5 px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition shadow-sm">
                                            📎 Copiar Completo
                                        </button>
                                    </div>
                                </div>

                                <!-- Observações internas para a Regulação -->
                                <div>
                                    <label class="text-xs font-bold text-amber-700 block mb-1 flex items-center gap-1">
                                        📝 Observações Internas
                                        <span class="font-normal text-amber-600">(visíveis apenas para a equipe de Regulação)</span>
                                    </label>
                                    <textarea id="ref-internal-obs" rows="2"
                                        placeholder="Orientações para a equipe de regulação (urgência de contato, preferência de horário, detalhes logísticos...)..."
                                        class="w-full border border-amber-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none resize-none bg-amber-50/40"
                                        oninput="window._saveRefObsDraft()"></textarea>
                                </div>

                                <!-- Save referral -->
                                <button type="button" onclick="window._saveReferralData()"
                                    class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl transition shadow-md text-sm flex items-center justify-center gap-2">
                                    💾 Salvar Encaminhamento
                                </button>
                                <div id="ref-saved-indicator" class="hidden text-center text-xs text-green-600 font-bold">
                                    ✅ Encaminhamento salvo — será enviado à Regulação ao finalizar o atendimento.
                                </div>

                            </div>
                        </div>

                        <!-- Tab: Linha do Tempo (FHIR care_timeline) -->
                        <div id="doctor-tab-care-timeline" class="doctor-tab-content hidden h-full min-h-[400px]">
                            <div id="care-timeline-doctor"
                                 class="h-full"
                                 data-care-timeline
                                 data-sector="medico"
                                 data-patient-id="${activePatient?.id || ''}"
                                 data-inst-id="${state.establishmentId || ''}"></div>
                        </div>

                    </div>
                </div>

                <!-- ATTENDANCE OUTCOME -->
                <div class="bg-gradient-to-r from-gray-50 to-slate-50 border-2 border-gray-200 rounded-xl p-4 mb-4 shadow-sm">
                    <h3 class="text-sm font-bold text-gray-700 uppercase mb-3 flex items-center gap-2">
                        <span class="w-6 h-6 bg-gray-700 text-white rounded-lg flex items-center justify-center text-xs">📋</span>
                        Desfecho do Atendimento
                    </h3>
                    <div class="grid grid-cols-3 gap-3 mb-2">
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="alta-melhorada" class="peer sr-only" ${_outcome==='alta-melhorada'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-3 text-center transition-all peer-checked:border-green-500 peer-checked:bg-green-50 peer-checked:shadow-md group-hover:border-green-300">
                                <div class="text-2xl mb-1">🏠</div>
                                <div class="font-bold text-sm text-gray-700">Alta Melhorada</div>
                                <div class="text-[10px] text-gray-500 mt-0.5">Paciente recebe alta</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="evasao" class="peer sr-only" ${_outcome==='evasao'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-3 text-center transition-all peer-checked:border-yellow-500 peer-checked:bg-yellow-50 peer-checked:shadow-md group-hover:border-yellow-300">
                                <div class="text-2xl mb-1">🚶</div>
                                <div class="font-bold text-sm text-gray-700">Evasão</div>
                                <div class="text-[10px] text-gray-500 mt-0.5">Paciente evadiu</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="permanencia" class="peer sr-only" ${_outcome==='permanencia'?'checked':''} onchange="document.getElementById('permanencia-options').classList.remove('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-3 text-center transition-all peer-checked:border-blue-500 peer-checked:bg-blue-50 peer-checked:shadow-md group-hover:border-blue-300">
                                <div class="text-2xl mb-1">🏥</div>
                                <div class="font-bold text-sm text-gray-700">Permanência</div>
                                <div class="text-[10px] text-gray-500 mt-0.5">Mantém no setor</div>
                            </div>
                        </label>
                    </div>

                    <!-- Additional outcomes row -->
                    <div class="grid grid-cols-5 gap-2 mb-3">
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="alta-administrativa" class="peer sr-only" ${_outcome==='alta-administrativa'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-2 text-center transition-all peer-checked:border-indigo-500 peer-checked:bg-indigo-50 peer-checked:shadow-md group-hover:border-indigo-300">
                                <div class="text-lg mb-0.5">📋</div>
                                <div class="font-bold text-[10px] text-gray-700">Alta Admin.</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="obito" class="peer sr-only" ${_outcome==='obito'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-2 text-center transition-all peer-checked:border-gray-700 peer-checked:bg-gray-100 peer-checked:shadow-md group-hover:border-gray-500">
                                <div class="text-lg mb-0.5">🕊️</div>
                                <div class="font-bold text-[10px] text-gray-700">Óbito</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="transferencia" class="peer sr-only" ${_outcome==='transferencia'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-2 text-center transition-all peer-checked:border-orange-500 peer-checked:bg-orange-50 peer-checked:shadow-md group-hover:border-orange-300">
                                <div class="text-lg mb-0.5">🚑</div>
                                <div class="font-bold text-[10px] text-gray-700">Transferência</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="atendimento-concluido" class="peer sr-only" ${_outcome==='atendimento-concluido'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-2 text-center transition-all peer-checked:border-teal-500 peer-checked:bg-teal-50 peer-checked:shadow-md group-hover:border-teal-300">
                                <div class="text-lg mb-0.5">✅</div>
                                <div class="font-bold text-[10px] text-gray-700">Concluído</div>
                            </div>
                        </label>
                        <label class="relative cursor-pointer group">
                            <input type="radio" name="attendance-outcome" value="outro" class="peer sr-only" ${_outcome==='outro'?'checked':''} onchange="document.getElementById('permanencia-options').classList.add('hidden')">
                            <div class="border-2 border-gray-200 rounded-xl p-2 text-center transition-all peer-checked:border-purple-500 peer-checked:bg-purple-50 peer-checked:shadow-md group-hover:border-purple-300">
                                <div class="text-lg mb-0.5">📝</div>
                                <div class="font-bold text-[10px] text-gray-700">Outro</div>
                            </div>
                        </label>
                    </div>

                    <!-- Permanência sub-options -->
                    <div id="permanencia-options" class="${_outcome!=='permanencia'?'hidden':''} bg-blue-50/50 border border-blue-200 rounded-lg p-3 space-y-2 animate-fade-in flex flex-col">
                        <p class="text-xs font-bold text-blue-700 uppercase mb-1">Destino de Permanência:</p>
                        <div class="flex flex-wrap gap-2">
                            <label class="cursor-pointer">
                                <input type="radio" name="permanencia-dest" value="medicacao" class="peer sr-only" ${_permDest==='medicacao'?'checked':''}
                                    onchange="document.getElementById('aih-fields').classList.add('hidden');document.getElementById('folha-admissao-section').classList.add('hidden');">
                                <div class="border border-blue-200 rounded-lg px-3 py-2 text-xs font-bold transition peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600 text-blue-700 hover:bg-blue-100">
                                    💊 Medicação
                                </div>
                            </label>
                            <label class="cursor-pointer">
                                <input type="radio" name="permanencia-dest" value="observacao" class="peer sr-only" ${_permDest==='observacao'?'checked':''}
                                    onchange="document.getElementById('aih-fields').classList.add('hidden');document.getElementById('folha-admissao-section').classList.add('hidden');">
                                <div class="border border-blue-200 rounded-lg px-3 py-2 text-xs font-bold transition peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600 text-blue-700 hover:bg-blue-100">
                                    👁️ Observação
                                </div>
                            </label>
                            <label class="cursor-pointer">
                                <input type="radio" name="permanencia-dest" value="internamento" class="peer sr-only" ${_permDest==='internamento'?'checked':''}
                                    onchange="document.getElementById('folha-admissao-section').classList.remove('hidden');document.getElementById('aih-fields').classList.add('hidden');">
                                <div class="border border-blue-200 rounded-lg px-3 py-2 text-xs font-bold transition peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600 text-blue-700 hover:bg-blue-100">
                                    🛏️ Internamento
                                </div>
                            </label>
                            <label class="cursor-pointer">
                                <input type="radio" name="permanencia-dest" value="exame-interno" class="peer sr-only" ${_permDest==='exame-interno'?'checked':''}
                                    onchange="document.getElementById('aih-fields').classList.add('hidden');document.getElementById('folha-admissao-section').classList.add('hidden');">
                                <div class="border border-blue-200 rounded-lg px-3 py-2 text-xs font-bold transition peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600 text-blue-700 hover:bg-blue-100">
                                    🔬 Exame Interno (Radiologia)
                                </div>
                            </label>
                        </div>

                        <!-- ── Painel AIH — visível após salvar a Ficha de Admissão ── -->
                        <div id="aih-fields" class="${_permDest!=='internamento' || !_faFinalized ? 'hidden' : ''} mt-3 border-2 border-violet-300 bg-violet-50 rounded-xl p-4 space-y-3 order-2">
                            <!-- Header com botões de ação -->
                            <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
                                <h4 class="text-sm font-bold text-violet-800 flex items-center gap-2">
                                    <span class="bg-violet-600 text-white rounded px-2 py-0.5 text-xs font-black">SUS</span>
                                    Laudo para Solicitação de AIH
                                </h4>
                                <div class="flex gap-1 flex-wrap">
                                    <button type="button" onclick="window.openAihTemplates()"
                                        class="text-xs px-2 py-1 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition flex items-center gap-1">
                                        📑 Modelos
                                    </button>
                                    <button type="button" onclick="window.saveAihAsTemplate()"
                                        class="text-xs px-2 py-1 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition flex items-center gap-1">
                                        💾 Salvar modelo
                                    </button>
                                </div>
                            </div>

                            <!-- FORM FIELDS — acordeões -->
                            <div id="aih-form-fields" class="space-y-2">

                                <!-- Seção 0a: Estabelecimento -->
                                <details class="border border-violet-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-violet-800 cursor-pointer select-none hover:bg-violet-50 list-none">
                                        <span class="mr-1">🏢</span> Estabelecimento
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <!-- Solicitante -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Nome do Estabelecimento Solicitante</label>
                                                <input type="text" id="aih-estab-solicitante" placeholder="Nome da instituição solicitante"
                                                    class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">CNES Solicitante</label>
                                                <input type="text" id="aih-cnes-solicitante" placeholder="Ex: 1234567"
                                                    class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white font-mono">
                                            </div>
                                        </div>
                                        <!-- Executante -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Nome do Estabelecimento Executante</label>
                                                <input type="text" id="aih-estab-executante" placeholder="Nome da instituição executante"
                                                    class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">CNES Executante</label>
                                                <input type="text" id="aih-cnes-executante" placeholder="Ex: 1234567"
                                                    class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white font-mono">
                                            </div>
                                        </div>
                                        <p class="text-[9px] text-violet-400 mt-1">Solicitante e executante são a mesma instituição quando não há regulação externa.</p>
                                    </div>
                                </details>

                                <!-- Seção 0b: Dados do Paciente — Read-only, importado da FA -->
                                <details class="border border-violet-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-violet-800 cursor-pointer select-none hover:bg-violet-50 list-none">
                                        <span class="mr-1">👤</span> Dados do Paciente
                                        <span class="ml-auto text-[9px] font-normal text-violet-400 normal-case">Importado da Ficha de Admissão</span>
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <p class="text-[9px] text-violet-500 italic mb-1">Edite os dados na Ficha de Admissão para alterar estes campos.</p>
                                        <!-- Linha 1: Nome + Prontuário -->
                                        <div class="grid grid-cols-3 gap-2">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Nome Completo</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacNome)}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Prontuário</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacProntuario || '—'}</div>
                                            </div>
                                        </div>
                                        <!-- Linha 2: CNS + CPF + Nascimento + Sexo + Raça -->
                                        <div class="grid grid-cols-5 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">CNS</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacCns || '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">CPF</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacCpf || '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Nascimento</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px]">${_fa.pacNascimento || '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Sexo</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px]">${_fa.pacSexo === 'M' ? 'MASCULINO' : _fa.pacSexo === 'F' ? 'FEMININO' : '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Raça/Cor</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_fa.pacRaca || '—'}</div>
                                            </div>
                                        </div>
                                        <!-- Linha 3: Mãe + Pai + Tel -->
                                        <div class="grid grid-cols-3 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Nome da Mãe</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacMae)}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Nome do Pai</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacPai)}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Telefone</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacTel1 || '—'}</div>
                                            </div>
                                        </div>
                                        <!-- Linha 4: Responsável + Tel Resp + Tel 2 -->
                                        <div class="grid grid-cols-3 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Responsável</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacResponsavel)}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Tel. Responsável</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacResponsavelTel || '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Telefone 2</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacTel2 || '—'}</div>
                                            </div>
                                        </div>
                                        <!-- Linha 5: Endereço -->
                                        <div>
                                            <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Endereço</label>
                                            <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${[_fa.pacLogradouro, _fa.pacNumero, _fa.pacComplemento].filter(Boolean).join(', ').toUpperCase() || '—'}</div>
                                        </div>
                                        <!-- Linha 6: Bairro + Município + IBGE + UF + CEP -->
                                        <div class="grid grid-cols-5 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Bairro</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacBairro)}</div>
                                            </div>
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">Município</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 min-h-[28px] uppercase">${_faP(_fa.pacMunicipio)}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">UF / CEP</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px] uppercase">${_fa.pacUf || '—'} / ${_fa.pacCep || '—'}</div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-0.5">IBGE</label>
                                                <div class="bg-violet-50 border border-violet-200 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-700 min-h-[28px]">${_fa.pacIbge || '—'}</div>
                                            </div>
                                        </div>
                                    </div>
                                </details>

                                <!-- Seção 1: Informações Clínicas (unificada, aberta) -->
                                <details open class="border border-violet-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-violet-800 cursor-pointer select-none hover:bg-violet-50 list-none">
                                        <span class="mr-1">🩺</span> Informações Clínicas
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-3">

                                        <!-- Sinais e Sintomas -->
                                        <div>
                                            <div class="flex items-center justify-between mb-1">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide">Sinais e Sintomas Principais</label>
                                                <div class="flex gap-1">
                                                    <button type="button" onclick="window.importFaToAihSinais()"
                                                        class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition" title="Importar da Ficha de Admissão">⬇ FA</button>
                                                    <button type="button" onclick="window.importSoapToAihSinais()"
                                                        class="text-[9px] px-1.5 py-0.5 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition" title="Importar S/O do prontuário">⬇ S/O</button>
                                                </div>
                                            </div>
                                            <div class="relative">
                                                <textarea id="aih-sinais-sintomas" rows="6" maxlength="700"
                                                    placeholder="Descreva os principais sinais e sintomas que motivaram a solicitação de internamento..."
                                                    oninput="document.getElementById('aih-sinais-count').textContent=this.value.length+'/700';this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                    class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white resize-none"></textarea>
                                                <button type="button" tabindex="-1" class="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                    onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                            </div>
                                            <div class="text-right text-[9px] text-violet-400 mt-0.5"><span id="aih-sinais-count">0/700</span></div>
                                        </div>

                                        <!-- Condições (Justificativa) -->
                                        <div>
                                            <div class="flex items-center justify-between mb-1">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide">Condições que Justificam o Internamento <span class="text-red-500">*</span></label>
                                                <button type="button" onclick="window.importSoapToAih()"
                                                    class="text-[9px] px-1.5 py-0.5 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition" title="Importar S/Vitais/O">⬇ S/V/O</button>
                                            </div>
                                            <div class="relative">
                                                <textarea id="aih-justificativa" rows="3" maxlength="350"
                                                    placeholder="Descreva os motivos clínicos que justificam o internamento hospitalar..."
                                                    oninput="document.getElementById('aih-just-count').textContent=this.value.length+'/350';this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                    class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white resize-none"></textarea>
                                                <button type="button" tabindex="-1" class="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                    onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                            </div>
                                            <div class="text-right text-[9px] text-violet-400 mt-0.5"><span id="aih-just-count">0/350</span></div>
                                        </div>

                                        <!-- Resultados de Exames -->
                                        <div>
                                            <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Resultados de Exames Complementares <span class="text-violet-400 font-normal normal-case">(opcional)</span></label>
                                            <div class="relative">
                                                <textarea id="aih-exames-comp" rows="2" maxlength="270"
                                                    placeholder="Resultados de exames que fundamentam o pedido..."
                                                    oninput="document.getElementById('aih-exam-count').textContent=this.value.length+'/270';this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                    class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white resize-none"></textarea>
                                                <button type="button" tabindex="-1" class="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                    onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                            </div>
                                            <div class="text-right text-[9px] text-violet-400 mt-0.5"><span id="aih-exam-count">0/270</span></div>
                                        </div>

                                        <hr class="border-violet-100">

                                        <!-- Diagnóstico Inicial + CID Principal -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div>
                                                <div class="flex items-center justify-between mb-1">
                                                    <label class="text-[10px] font-bold text-violet-700 uppercase tracking-wide">CID-10 Principal</label>
                                                    <button type="button" onclick="window.importCidToAih('principal')"
                                                        class="text-[9px] px-1.5 py-0.5 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition">⬇ CID</button>
                                                </div>
                                                <div class="relative">
                                                    <input type="text" id="aih-cid-principal" placeholder="Ex: J18.0"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 uppercase bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                            <div class="col-span-2">
                                                <div class="flex items-center justify-between mb-1">
                                                    <label class="text-[10px] font-bold text-violet-700 uppercase tracking-wide">Diagnóstico Inicial</label>
                                                    <button type="button" onclick="window.importCidNomeToAih()"
                                                        class="text-[9px] px-1.5 py-0.5 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition" title="Importar nome do CID selecionado">⬇ Nome CID</button>
                                                </div>
                                                <div class="relative">
                                                    <input type="text" id="aih-diagnostico-nome" placeholder="Ex: Pneumonia bacteriana"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- CID Secundário -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div>
                                                <div class="flex items-center justify-between mb-1">
                                                    <label class="text-[10px] font-bold text-violet-700 uppercase tracking-wide">CID-10 Secundário <span class="text-violet-400 font-normal normal-case">(opc.)</span></label>
                                                    <button type="button" onclick="window.importCidToAih('secundario')"
                                                        class="text-[9px] px-1.5 py-0.5 bg-violet-100 border border-violet-300 text-violet-700 font-bold rounded hover:bg-violet-200 transition">⬇ CID</button>
                                                </div>
                                                <div class="relative">
                                                    <input type="text" id="aih-cid-secundario" placeholder="Ex: E11"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 uppercase bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Diagnóstico Secundário</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-diag-secundario-nome" placeholder="Ex: Diabetes mellitus tipo 2"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                        </div>

                                        <hr class="border-violet-100">

                                        <!-- Procedimento SIGTAP -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Código SIGTAP <span class="text-violet-400 font-normal normal-case">(em breve)</span></label>
                                                <div class="relative">
                                                    <input type="text" id="aih-proc-codigo" placeholder="Ex: 0303010018"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 font-mono bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Procedimento Principal Solicitado</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-proc-nome" placeholder="Ex: Tratamento de pneumonia"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- Clínica + Caráter -->
                                        <div class="grid grid-cols-2 gap-3">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Clínica</label>
                                                <select id="aih-clinica" class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <option value="clinica">03 – CLÍNICA MÉDICA</option>
                                                    <option value="cirurgica">01 – CIRÚRGICA</option>
                                                    <option value="obstetrica">02 – OBSTÉTRICA</option>
                                                    <option value="pediatrica">04 – PEDIÁTRICA</option>
                                                    <option value="psiquiatrica">05 – PSIQUIÁTRICA</option>
                                                    <option value="tisiologia">06 – TISIOLOGIA</option>
                                                    <option value="cr-cronica">07 – CR. CRÔNICA</option>
                                                    <option value="reabilitacao">08 – REABILITAÇÃO</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Caráter da Internação</label>
                                                <select id="aih-carater" class="w-full border border-violet-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <option value="urgencia">02 – URGÊNCIA / EMERGÊNCIA</option>
                                                    <option value="eletivo">01 – ELETIVO</option>
                                                    <option value="acid-trabalho-empregado">03 – ACID. TRABALHO (EMPREGADO)</option>
                                                    <option value="acid-trabalho-autonomo">04 – ACID. TRABALHO (AUTÔNOMO)</option>
                                                    <option value="acid-transito">05 – ACIDENTE DE TRÂNSITO</option>
                                                </select>
                                            </div>
                                        </div>

                                    </div>
                                </details>

                                <!-- Seção 2: Dados do Médico Solicitante -->
                                <details class="border border-violet-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-violet-800 cursor-pointer select-none hover:bg-violet-50 list-none">
                                        <span class="mr-1">👨‍⚕️</span> Dados do Médico Solicitante
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <!-- Linha 1: Nome + CRM -->
                                        <div class="grid grid-cols-3 gap-3">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Nome do Médico</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-doc-nome" placeholder="Nome completo do médico solicitante"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">CRM</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-doc-crm" placeholder="Ex: 123456"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                        </div>
                                        <!-- Linha 2: UF + Tipo Documento + Número Documento -->
                                        <div class="grid grid-cols-3 gap-3 items-end">
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">UF do CRM</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-doc-uf" placeholder="Ex: SP" maxlength="2"
                                                        oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white uppercase">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Tipo de Documento</label>
                                                <div class="flex rounded-lg overflow-hidden border border-violet-300">
                                                    <button type="button" id="aih-doc-tipo-cpf-btn"
                                                        onclick="window._setAihDocTipo('CPF')"
                                                        class="flex-1 text-xs py-2 font-bold transition cursor-pointer ${_aihDocTipo === 'CPF' ? 'bg-violet-600 text-white' : 'bg-white text-violet-700 hover:bg-violet-50'}">
                                                        CPF
                                                    </button>
                                                    <button type="button" id="aih-doc-tipo-cns-btn"
                                                        onclick="window._setAihDocTipo('CNS')"
                                                        class="flex-1 text-xs py-2 font-bold transition cursor-pointer border-l border-violet-300 ${_aihDocTipo === 'CNS' ? 'bg-violet-600 text-white' : 'bg-white text-violet-700 hover:bg-violet-50'}">
                                                        CNS
                                                    </button>
                                                </div>
                                                <input type="hidden" id="aih-doc-tipo-doc" value="${_aihDocTipo}">
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-violet-700 uppercase tracking-wide mb-1">Nº do Documento Profissional</label>
                                                <div class="relative">
                                                    <input type="text" id="aih-doc-documento"
                                                        placeholder="${_aihDocTipo === 'CPF' ? '000.000.000-00' : '000 0000 0000 0000'}"
                                                        oninput="window._applyDocMask(this,document.getElementById('aih-doc-tipo-doc')?.value);this.nextElementSibling.classList.toggle('hidden',!this.value)"
                                                        class="w-full border border-violet-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-violet-400 bg-white font-mono">
                                                    <button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none hidden"
                                                        onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </details>

                                <!-- Botão Finalizar AIH -->
                                <div class="flex justify-end pt-2 border-t border-violet-200 mt-2">
                                    <button type="button" onclick="window.finalizeAih()"
                                        class="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center gap-2">
                                        ✅ Finalizar AIH
                                    </button>
                                </div>
                            </div>

                            <!-- SUMMARY — visível após finalizar AIH -->
                            <div id="aih-finalized-summary" class="hidden">
                                <div class="bg-violet-100 border border-violet-300 rounded-lg p-3 flex flex-wrap justify-between items-center gap-2">
                                    <div class="min-w-0">
                                        <span class="text-[10px] font-bold text-violet-600 uppercase tracking-wide">AIH Finalizada</span>
                                        <p id="aih-sum-cid" class="text-sm font-bold text-slate-800 mt-0.5 truncate max-w-[280px]"></p>
                                    </div>
                                    <div class="flex gap-1.5 flex-wrap">
                                        <button type="button" onclick="window.handlePrintAIH(window.selectedDoctorPatientId)"
                                            class="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-lg transition">🖨️ Imprimir AIH</button>
                                        <button type="button" onclick="window.editAih()"
                                            class="px-3 py-1.5 border border-violet-300 bg-white text-violet-700 text-xs font-bold rounded-lg hover:bg-violet-50 transition">✏️ Editar</button>
                                        <button type="button" onclick="window.discardAih()"
                                            class="px-3 py-1.5 border border-red-300 bg-white text-red-600 text-xs font-bold rounded-lg hover:bg-red-50 transition">🗑️ Descartar</button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- ── Ficha de Admissão — aparece ao selecionar Internamento ── -->
                        <div id="folha-admissao-section" class="${_permDest!=='internamento'?'hidden':''} mt-3 border-2 border-teal-300 bg-teal-50 rounded-xl p-4 space-y-3 order-1">
                            <!-- Header -->
                            <div class="flex items-center justify-between flex-wrap gap-2 mb-1">
                                <h4 class="text-sm font-bold text-teal-800 flex items-center gap-2">
                                    <span class="bg-teal-600 text-white rounded px-2 py-0.5 text-xs font-black">FA</span>
                                    Ficha de Admissão
                                </h4>
                                <div class="flex gap-1">
                                    <button type="button" onclick="window.openFaTemplates()"
                                        class="text-xs px-2 py-1 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">
                                        📑 Modelos
                                    </button>
                                    <button type="button" onclick="window.saveFaAsTemplate()"
                                        class="text-xs px-2 py-1 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">
                                        💾 Salvar modelo
                                    </button>
                                </div>
                            </div>

                            <!-- FORM FIELDS -->
                            <div id="fa-form-fields" class="space-y-2">

                                <!-- FA: Identificação do Paciente (fechada) -->
                                ${(() => { const _fp = _draftData?.faData || {}; const _fv = (k) => _fp[k] || ''; return `
                                <details class="border border-teal-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-teal-800 cursor-pointer select-none hover:bg-teal-50 list-none">
                                        <span class="mr-1">🪪</span> Identificação do Paciente
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <!-- Nome + Prontuário -->
                                        <div class="grid grid-cols-3 gap-2">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Nome Completo</label>
                                                <div class="relative"><input type="text" id="fa-pac-nome" value="${_fv('pacNome')}" placeholder="Nome completo" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacNome')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Prontuário</label>
                                                <div class="relative"><input type="text" id="fa-pac-prontuario" value="${_fv('pacProntuario')}" placeholder="Nº prontuário" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacProntuario')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                        <!-- CPF + CNS + Nascimento + Sexo + Raça -->
                                        <div class="grid grid-cols-5 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">CPF</label>
                                                <div class="relative"><input type="text" id="fa-pac-cpf" value="${_fv('pacCpf')}" placeholder="000.000.000-00" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacCpf')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">CNS</label>
                                                <div class="relative"><input type="text" id="fa-pac-cns" value="${_fv('pacCns')}" placeholder="Cartão SUS" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacCns')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Nascimento</label>
                                                <div class="relative"><input type="text" id="fa-pac-nascimento" value="${_fv('pacNascimento')}" placeholder="DD/MM/AAAA" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacNascimento')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Sexo</label>
                                                <select id="fa-pac-sexo" class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white">
                                                    <option value="" ${!_fv('pacSexo')?'selected':''}>—</option>
                                                    <option value="M" ${_fv('pacSexo')==='M'?'selected':''}>M</option>
                                                    <option value="F" ${_fv('pacSexo')==='F'?'selected':''}>F</option>
                                                    <option value="I" ${_fv('pacSexo')==='I'?'selected':''}>Ignorado</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Raça/Cor</label>
                                                <div class="relative"><input type="text" id="fa-pac-raca" value="${_fv('pacRaca')}" placeholder="Ex: Parda" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacRaca')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                        <!-- Nome da Mãe + Nome do Pai -->
                                        <div class="grid grid-cols-2 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Nome da Mãe</label>
                                                <div class="relative"><input type="text" id="fa-pac-mae" value="${_fv('pacMae')}" placeholder="Nome completo da mãe" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacMae')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Nome do Pai</label>
                                                <div class="relative"><input type="text" id="fa-pac-pai" value="${_fv('pacPai')}" placeholder="Nome completo do pai" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacPai')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                    </div>
                                </details>

                                <!-- FA: Endereço (fechada) -->
                                <details class="border border-teal-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-teal-800 cursor-pointer select-none hover:bg-teal-50 list-none">
                                        <span class="mr-1">📍</span> Endereço
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <!-- CEP com botão ViaCEP -->
                                        <div class="flex gap-2 items-end">
                                            <div class="w-36">
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">CEP</label>
                                                <div class="relative"><input type="text" id="fa-pac-cep" value="${_fv('pacCep')}" placeholder="00000-000" maxlength="9" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value);window._faViaCep(this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacCep')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <span id="fa-cep-loading" class="hidden text-[10px] text-teal-600 pb-2">🔍 Buscando...</span>
                                        </div>
                                        <!-- Logradouro + Número + Complemento -->
                                        <div class="grid grid-cols-4 gap-2">
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Logradouro</label>
                                                <div class="relative"><input type="text" id="fa-pac-logradouro" value="${_fv('pacLogradouro')}" placeholder="Rua, Av., Travessa..." oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacLogradouro')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Número</label>
                                                <div class="relative"><input type="text" id="fa-pac-numero" value="${_fv('pacNumero')}" placeholder="Nº / S/N" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacNumero')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Complemento</label>
                                                <div class="relative"><input type="text" id="fa-pac-complemento" value="${_fv('pacComplemento')}" placeholder="Apto, Bloco..." oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacComplemento')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                        <!-- Bairro + Município + UF + IBGE -->
                                        <div class="grid grid-cols-4 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Bairro</label>
                                                <div class="relative"><input type="text" id="fa-pac-bairro" value="${_fv('pacBairro')}" placeholder="Bairro" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacBairro')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div class="col-span-2">
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Município</label>
                                                <div class="relative"><input type="text" id="fa-pac-municipio" value="${_fv('pacMunicipio')}" placeholder="Cidade" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacMunicipio')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div class="grid grid-cols-2 gap-1">
                                                <div>
                                                    <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">UF</label>
                                                    <div class="relative"><input type="text" id="fa-pac-uf" value="${_fv('pacUf')}" placeholder="UF" maxlength="2" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-5 text-xs focus:ring-2 focus:ring-teal-400 bg-white uppercase"><button type="button" tabindex="-1" class="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacUf')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                                </div>
                                                <div>
                                                    <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">IBGE</label>
                                                    <div class="relative"><input type="text" id="fa-pac-ibge" value="${_fv('pacIbge')}" placeholder="IBGE" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-5 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacIbge')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </details>

                                <!-- FA: Contato (fechada) -->
                                <details class="border border-teal-200 rounded-lg bg-white overflow-hidden">
                                    <summary class="flex items-center gap-2 px-3 py-2 text-xs font-bold text-teal-800 cursor-pointer select-none hover:bg-teal-50 list-none">
                                        <span class="mr-1">📞</span> Contato
                                    </summary>
                                    <div class="px-3 pb-3 pt-2 space-y-2">
                                        <!-- Tel1 + Tel2 -->
                                        <div class="grid grid-cols-2 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Telefone 1</label>
                                                <div class="relative"><input type="text" id="fa-pac-tel1" value="${_fv('pacTel1')}" placeholder="(00) 00000-0000" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacTel1')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Telefone 2</label>
                                                <div class="relative"><input type="text" id="fa-pac-tel2" value="${_fv('pacTel2')}" placeholder="(00) 00000-0000" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacTel2')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                        <!-- Responsável + Tel Responsável -->
                                        <div class="grid grid-cols-2 gap-2">
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Responsável <span class="text-teal-400 font-normal normal-case">(opcional)</span></label>
                                                <div class="relative"><input type="text" id="fa-pac-responsavel" value="${_fv('pacResponsavel')}" placeholder="Nome do responsável" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacResponsavel')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                            <div>
                                                <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Tel. Responsável</label>
                                                <div class="relative"><input type="text" id="fa-pac-responsavel-tel" value="${_fv('pacResponsavelTel')}" placeholder="(00) 00000-0000" oninput="this.nextElementSibling.classList.toggle('hidden',!this.value)" class="w-full border border-teal-300 rounded-lg p-2 pr-6 text-xs focus:ring-2 focus:ring-teal-400 bg-white font-mono"><button type="button" tabindex="-1" class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none ${_fv('pacResponsavelTel')?'':'hidden'}" onclick="const e=this.previousElementSibling;e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))">×</button></div>
                                            </div>
                                        </div>
                                    </div>
                                </details>
                                `; })()}

                                <!-- Motivo da Internação -->
                                <div class="border-b border-teal-100 pb-3 mb-3">
                                    <div class="flex items-center justify-between mb-1">
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide">Motivo da Internação</label>
                                        <button type="button" onclick="window.importFaMotivo()"
                                            class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">⬇ Importar QP</button>
                                    </div>
                                    <textarea id="fa-motivo" rows="2" placeholder="Motivo principal que levou à necessidade de internação..."
                                        class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                </div>
                                <!-- HDA -->
                                <div class="border-b border-teal-100 pb-3 mb-3">
                                    <div class="flex items-center justify-between mb-1">
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide">História da Doença Atual (HDA)</label>
                                        <button type="button" onclick="window.importFaHda()"
                                            class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">⬇ Importar S/O</button>
                                    </div>
                                    <textarea id="fa-hda" rows="3" placeholder="Descrição detalhada do quadro clínico atual..."
                                        class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                </div>
                                <!-- Comorbidades + Medicações em 2 colunas -->
                                <div class="grid grid-cols-2 gap-3 border-b border-teal-100 pb-3 mb-3">
                                    <!-- Comorbidades -->
                                    <div>
                                        <div class="flex items-center justify-between mb-1">
                                            <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide">Comorbidades</label>
                                            <button type="button" onclick="window.importFaComorbidades()"
                                                class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">⬇ Triagem</button>
                                        </div>
                                        <div class="flex gap-1 flex-wrap mb-1">
                                            ${['HAS','DM','Cardiopatia','DPOC','Epilepsia','Neoplasia','HIV','Tabagismo','Etilismo'].map(c =>
                                                `<button type="button" onclick="window.appendFaComorbidade('${c}')"
                                                    class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-200 rounded-full hover:bg-teal-200 font-bold text-teal-700 transition">+${c}</button>`
                                            ).join('')}
                                        </div>
                                        <textarea id="fa-comorbidades" rows="2" placeholder="Ex: HAS, DM tipo 2..."
                                            class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                    </div>
                                    <!-- Medicações em Uso Contínuo -->
                                    <div>
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Medicações em Uso Contínuo</label>
                                        <p class="text-[9px] text-teal-500 mb-1">Liste medicamentos, doses e frequências</p>
                                        <textarea id="fa-medicamentos" rows="3" placeholder="Ex: Metformina 850mg 2x/dia, Losartana 50mg 1x/dia..."
                                            class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                    </div>
                                </div>
                                <!-- Antecedentes Patológicos + Alergias em 2 colunas -->
                                <div class="grid grid-cols-2 gap-3 border-b border-teal-100 pb-3 mb-3">
                                    <div>
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Antecedentes Patológicos</label>
                                        <textarea id="fa-antecedentes" rows="2" placeholder="Cirurgias, internações anteriores, histórico familiar..."
                                            class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                    </div>
                                    <div>
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide mb-1">Alergias</label>
                                        <input type="text" id="fa-alergias" placeholder="Ex: Dipirona, Penicilina — ou NEGA"
                                            class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white">
                                    </div>
                                </div>
                                <!-- Exame Físico de Entrada -->
                                <div class="border-b border-teal-100 pb-3 mb-3">
                                    <div class="flex items-center justify-between mb-1">
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide">Exame Físico de Entrada</label>
                                        <button type="button" onclick="window.importFaExameFisico()"
                                            class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">⬇ Importar O</button>
                                    </div>
                                    <textarea id="fa-exame-fisico" rows="3" placeholder="Estado geral, sinais vitais, achados do exame físico..."
                                        class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                </div>
                                <!-- Hipóteses Diagnósticas -->
                                <div class="mb-3">
                                    <div class="flex items-center justify-between mb-1">
                                        <label class="block text-[10px] font-bold text-teal-700 uppercase tracking-wide">Hipóteses Diagnósticas</label>
                                        <button type="button" onclick="window.importFaHipoteses()"
                                            class="text-[9px] px-1.5 py-0.5 bg-teal-100 border border-teal-300 text-teal-700 font-bold rounded hover:bg-teal-200 transition">⬇ Importar CID</button>
                                    </div>
                                    <textarea id="fa-hipoteses" rows="2" placeholder="Hipóteses diagnósticas principais..."
                                        class="w-full border border-teal-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-400 bg-white resize-none"></textarea>
                                </div>
                                <!-- Botão Salvar Ficha -->
                                <div class="flex justify-end pt-2 border-t border-teal-200">
                                    <button type="button" onclick="window.finalizeFolhaAdmissao()"
                                        class="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center gap-2">
                                        💾 Salvar Ficha de Admissão
                                    </button>
                                </div>
                            </div>

                            <!-- SUMMARY — visível após salvar Ficha -->
                            <div id="fa-finalized-summary" class="hidden">
                                <div class="bg-teal-100 border border-teal-300 rounded-lg p-3 flex flex-wrap justify-between items-center gap-2">
                                    <div class="min-w-0">
                                        <span class="text-[10px] font-bold text-teal-600 uppercase tracking-wide">Ficha de Admissão Salva</span>
                                        <p id="fa-sum-text" class="text-xs text-slate-700 mt-0.5 truncate max-w-[280px]"></p>
                                    </div>
                                    <div class="flex gap-1.5 flex-wrap">
                                        <button type="button" onclick="window.handlePrintFolhaAdmissao(window.selectedDoctorPatientId)"
                                            class="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg transition">🖨️ Imprimir Ficha</button>
                                        <button type="button" onclick="window.editFolhaAdmissao()"
                                            class="px-3 py-1.5 border border-teal-300 bg-white text-teal-700 text-xs font-bold rounded-lg hover:bg-teal-50 transition">✏️ Editar</button>
                                        <button type="button" onclick="window.discardFolhaAdmissao()"
                                            class="px-3 py-1.5 border border-red-300 bg-white text-red-600 text-xs font-bold rounded-lg hover:bg-red-50 transition">🗑️ Descartar</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- FOOTER ACTIONS -->
                <div class="mt-auto flex justify-end gap-4 pt-4 border-t">
                    <button data-action="cancel-attendance" data-id="${activePatient.id}" class="px-6 py-2 border border-gray-300 text-gray-700 font-bold rounded-lg hover:bg-gray-100 flex items-center gap-2 transition">❌ Cancelar</button>
                    <button data-action="finish-consultation" data-id="${activePatient.id}" class="px-8 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md flex items-center gap-2 transition hover:-translate-y-0.5">✅ Finalizar Atendimento</button>
                </div>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-300 p-8 text-center min-h-[500px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-24 w-24 mb-4 opacity-30 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                <p class="text-xl font-medium text-gray-500">Selecione um paciente para iniciar o atendimento</p>
                <p class="text-sm mt-2">Clique em "Chamar" ou "Atender" na fila à esquerda.</p>
            </div>
        `;
    }

    html += `</div></div>`; // close column 2 + main flex


    return html;
};

/**
 * Renderiza seção read-only de pacientes chamados por outro consultório.
 * Nome em itálico/cinza, sem botões de ação, badge "CHAMADO EM OUTRO CONSULTÓRIO".
 */
function renderCalledByOthersSection(patients, colors) {
    const rc = colors || {
        1: { bg: 'bg-red-100', text: 'text-red-700', label: 'EMERGÊNCIA' },
        2: { bg: 'bg-orange-100', text: 'text-orange-700', label: 'MUITO URGENTE' },
        3: { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'URGENTE' },
        4: { bg: 'bg-green-100', text: 'text-green-700', label: 'POUCO URGENTE' },
        5: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'NÃO URGENTE' },
        6: { bg: 'bg-gray-100', text: 'text-gray-600', label: 'ELETIVO' }
    };

    const rows = patients.map(p => {
        const style = rc[p.priority] || rc[6];
        const sala = p.calledByRoom ? ` · ${p.calledByRoom}` : '';
        return `
        <tr class="bg-gray-50 border-b last:border-0">
            <td class="px-3 py-2 text-xs italic text-gray-400 max-w-[180px] truncate">${p.name || '—'}</td>
            <td class="px-2 py-2 text-center">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded opacity-60 ${style.bg} ${style.text}">${style.label}</span>
            </td>
            <td class="px-2 py-2 text-xs text-gray-400 italic">${p.age || '—'}</td>
            <td class="px-2 py-2">
                <span class="text-[9px] font-bold bg-yellow-50 text-yellow-700 border border-yellow-200 px-1.5 py-0.5 rounded whitespace-nowrap">
                    CHAMADO EM OUTRO CONSULTÓRIO${sala}
                </span>
            </td>
        </tr>`;
    }).join('');

    return `
    <div class="border-t-2 border-yellow-200">
        <div class="px-3 py-1.5 bg-yellow-50 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 text-yellow-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
            </svg>
            <span class="text-[10px] font-bold text-yellow-700 uppercase">Em outro consultório (${patients.length})</span>
        </div>
        <table class="w-full text-left">
            <tbody>${rows}</tbody>
        </table>
    </div>`;
}
