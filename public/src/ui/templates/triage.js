import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    UFS
} from '../../utils/helpers.js';
import { renderQueueTable, renderReclassifyTable, riskColors } from './queueTable.js';

export const triage = (patients, userUid, state) => {
    const canEdit = !!(state?.permissions?.module_triage_edit || state?.permissions?.is_sys_admin);
    // 1. Lógica para pacientes AGUARDANDO TRIAGEM
    const toTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem' || (p.status === 'em-triagem' && p.triagedBy === userUid));
    const activePatient = toTriage.find(p => p.status === 'em-triagem' && p.triagedBy === userUid)
        // Also allow the patient being reclassified to show in form
        || (state.triageMode === 'reclassify' && state.triageReclassifyPatientId
            ? patients.find(p => p.id === state.triageReclassifyPatientId)
            : null);

    // 2. Pacientes aguardando médico — disponíveis para reclassificação
    const awaitingDoctor = patients.filter(p =>
        p.status === 'aguardando-atendimento' || p.status === 'chamado-medico'
    );

    const getWaitInfo = (timestamp) => {
        if (!timestamp) return { time: '--:--', wait: '-' };
        const arrivalDate = new Date(timestamp.seconds * 1000);
        const timeStr = arrivalDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const diffMs = new Date() - arrivalDate;
        const diffMins = Math.floor(diffMs / 60000);
        let waitStr = diffMins < 60 ? `${diffMins} min` : `${Math.floor(diffMins / 60)}h ${diffMins % 60}m`;
        return { time: timeStr, wait: waitStr };
    };

    const riskLevels = [
        { id: 1, label: "EMERGÊNCIA", color: "bg-red-600", border: "border-red-600" },
        { id: 2, label: "MUITO URGENTE", color: "bg-orange-500", border: "border-orange-500" },
        { id: 3, label: "URGENTE", color: "bg-yellow-400", border: "border-yellow-400" },
        { id: 4, label: "POUCO URGENTE", color: "bg-green-600", border: "border-green-600" },
        { id: 5, label: "NÃO URGENTE", color: "bg-blue-500", border: "border-blue-500" },
        { id: 6, label: "ELETIVO/PROC.", color: "bg-white", border: "border-gray-300", isWhite: true }
    ];

    // Badge de sala — exibe nome ou aviso de "não configurada"
    const _trSaved   = JSON.parse(localStorage.getItem('triageSettings') || '{}');
    const _trRoomId  = _trSaved['triage-station'] || '';
    const _trRoom    = (state.triageRooms || []).find(r => r.id === _trRoomId);
    const _trRoomTxt = _trRoom?.name || '';
    const _trRoomBadge = _trRoomTxt
        ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-300">
               <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"/></svg>
               ${_trRoomTxt}
           </span>`
        : `<button onclick="document.getElementById('triage-config-panel').classList.remove('hidden');document.getElementById('triage-config-panel').scrollIntoView({behavior:'smooth',block:'nearest'})"
               class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-600 border border-red-300 animate-pulse hover:animate-none hover:bg-red-200 cursor-pointer">
               ⚠️ Sala não configurada — clique aqui
           </button>`;

    let html = `
        <div class="flex justify-between items-center mb-2 px-2">
            <h2 class="text-xl font-semibold text-gray-700 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-orange-600" viewBox="0 0 20 20" fill="currentColor"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z" /><path fill-rule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clip-rule="evenodd" /></svg>
                Triagem
                ${_trRoomBadge}
            </h2>
            <button onclick="document.getElementById('triage-config-panel').classList.toggle('hidden')"
                    class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                Configurar Sala
            </button>
        </div>

        <div id="triage-config-panel" class="hidden bg-orange-50 border border-orange-200 p-4 rounded-lg mb-2 mx-2 shadow-sm">
            <div class="flex items-center justify-between mb-3">
                <h3 class="font-bold text-orange-800 text-sm uppercase">Dados do Profissional (Salvos neste computador)</h3>
                <button onclick="document.getElementById('triage-config-panel').classList.add('hidden')"
                    class="text-orange-400 hover:text-orange-700 hover:bg-orange-200 rounded-lg p-1 transition" title="Recolher painel">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Sala de Triagem</label>
                    ${(() => {
                        const _savedId = (JSON.parse(localStorage.getItem('triageSettings')||'{}'))['triage-station']||'';
                        const _rooms = state.triageRooms || [];
                        return `<select id="local-triage-station" onchange="window.saveLocalSettings('triage')" class="w-full border rounded p-2 text-sm">
                            <option value="">— Definir como Sala de Triagem —</option>
                            ${_rooms.map(r => `<option value="${r.id}" ${r.id === _savedId ? 'selected' : ''}>${r.name}</option>`).join('')}
                        </select>`;
                    })()}
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Profissional</label>
                    <input type="text" id="local-triage-name"
                        value="${(JSON.parse(localStorage.getItem('triageSettings')||'{}'))['triage-name']||''}"
                        onchange="window.saveLocalSettings('triage')"
                        class="w-full border rounded p-2 text-sm" placeholder="Ex: Enf. Ana Costa">
                </div>
            </div>
            <div class="mt-3 flex justify-end">
                <button onclick="window.saveLocalSettings('triage')" class="bg-orange-600 hover:bg-orange-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">Salvar Dados</button>
            </div>
        </div>
    `;

    html += `<div class="min-h-[calc(100vh-12rem)] bg-gray-100 p-2 sm:p-4 flex flex-col lg:flex-row gap-4">`;

    const isCollapsed = state.triageQueueCollapsed;

    // COLUNA 1: Fila de Triagem
    if (isCollapsed) {
        html += `
            <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center py-4 cursor-pointer hover:bg-slate-50 transition border border-blue-200 shrink-0" onclick="window.toggleTriageQueue()" title="Expandir Fila">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                <span class="text-blue-800 font-bold tracking-widest text-xs" style="writing-mode: vertical-rl; text-orientation: mixed;">FILA DE TRIAGEM (${toTriage.length})</span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-blue-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md overflow-hidden flex flex-col max-h-[88vh] shrink-0 transition-all duration-300" style="min-width:0; flex: 0 0 auto; width:100%;">
                <div class="p-3 border-b bg-blue-50 border-blue-100 flex justify-between items-center">
                    <h2 class="text-sm font-bold text-blue-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z" /><path fill-rule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clip-rule="evenodd" /></svg>
                        Fila Triagem (${toTriage.length})
                    </h2>
                    <button onclick="window.toggleTriageQueue()" class="p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-100 rounded-md transition-colors" title="Recolher Fila"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg></button>
                </div>
                <div class="overflow-y-auto flex-1">
                    ${renderQueueTable(toTriage, 'triage', 'Fila Triagem', 'bg-blue-50/50', canEdit)}
                    ${renderReclassifyTable(awaitingDoctor)}
                </div>
            </div>
    `;
    }

    // COLUNA 2: Formulário de Triagem
    html += `<div class="flex-1 flex flex-col h-full min-h-[500px] w-full lg:w-auto transition-all duration-300">`;

    if (activePatient) {
        const isReclassify = state.triageMode === 'reclassify';
        let tD = isReclassify ? {} : (activePatient.triageData || {});
        const prevTD = activePatient.triageData || {};  // always the last real triage

        // Override tD com rascunho do localStorage — protege contra re-renders do onSnapshot
        if (!isReclassify) {
            try {
                const _triageDraftRaw = localStorage.getItem(`draft_triage_${state.establishmentId || 'x'}_${activePatient.id}`);
                if (_triageDraftRaw) Object.assign(tD, JSON.parse(_triageDraftRaw));
            } catch (_) {}
        }
        const prevPriority = activePatient.priority || 0;
        // Risk hierarchy: lower number = higher priority. Nurse can only set same or higher priority (lower or equal number).
        // Buttons with id > prevPriority are disabled during reclassify.
        const gcs = tD.glasgow || {};
        let pas = '', pad = '';
        if (tD.pressao) {
            const parts = tD.pressao.split('x');
            pas = parts[0] || '';
            pad = parts[1] || '';
        }

        const vitalsGridClass = isCollapsed
            ? "grid grid-cols-2 sm:grid-cols-4 md:flex md:flex-wrap md:items-end text-sm gap-2"
            : "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 items-end text-sm gap-2";

        html += `
            <div id="triage-form-container" class="bg-white p-4 sm:p-6 rounded-xl shadow-md flex-1 flex flex-col overflow-y-auto ${activePatient.priority ? `risk-tint-${activePatient.priority}` : ''}" data-patient-id="${activePatient.id}" data-is-reclassify="${isReclassify}">

                <!-- TARJETA PERSISTENTE: aparece quando o cabeçalho sai da tela ao rolar -->
                ${(() => { const rs = riskColors[activePatient.priority] || riskColors[6]; return `
                <div id="triage-sticky-header"
                     class="hidden sticky top-0 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 mb-3
                            bg-white border-b border-gray-200 shadow-sm
                            flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="shrink-0 px-2 py-0.5 rounded text-xs font-bold ${rs.bg} ${rs.text} border ${rs.border}">
                            ${rs.label}
                        </span>
                        <span class="font-bold text-gray-800 text-sm truncate">${activePatient.name}</span>
                        <span class="text-xs text-gray-400 shrink-0">#${activePatient.visitId || 'N/A'}${isReclassify ? ' · ↻ RECLASSIF.' : ''}</span>
                    </div>
                    <button onclick="window.recallCurrentPatient('triage')"
                            class="shrink-0 px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-bold hover:bg-blue-200 transition">
                        🔊 Chamar
                    </button>
                </div>`; })()}

                <!-- Header -->
                ${isReclassify ? `
                <!-- BLOCO: Dados da Triagem Anterior (somente leitura) -->
                <div class="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-4">
                    <div class="flex items-center gap-2 mb-2">
                        <span class="text-amber-700 text-sm font-bold uppercase tracking-wide">📋 Dados da Triagem Anterior</span>
                        <span class="text-[10px] text-amber-500 font-medium">(somente leitura — preencha nova avaliação abaixo)</span>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div class="col-span-2">
                            <span class="text-amber-700 font-bold block">Profissional</span>
                            <span class="text-gray-700">${activePatient.triageNurseName || activePatient.triagedByName || '—'}</span>
                        </div>
                        <div class="col-span-2">
                            <span class="text-amber-700 font-bold block">Data / Hora</span>
                            <span class="text-gray-700">${activePatient.triageTimestamp ? new Date(activePatient.triageTimestamp.seconds * 1000).toLocaleString('pt-BR') : '—'}</span>
                        </div>
                        <div>
                            <span class="text-amber-700 font-bold block">PA</span>
                            <span class="text-gray-700">${prevTD.pressao || '—'}</span>
                        </div>
                        <div>
                            <span class="text-amber-700 font-bold block">FC</span>
                            <span class="text-gray-700">${prevTD.fc || '—'} bpm</span>
                        </div>
                        <div>
                            <span class="text-amber-700 font-bold block">Temp</span>
                            <span class="text-gray-700">${prevTD.temp || '—'} °C</span>
                        </div>
                        <div>
                            <span class="text-amber-700 font-bold block">SpO₂</span>
                            <span class="text-gray-700">${prevTD.spo2 || '—'}%</span>
                        </div>
                        <div class="col-span-2">
                            <span class="text-amber-700 font-bold block">Queixa Principal</span>
                            <span class="text-gray-700">${prevTD.queixaPrincipal || '—'}</span>
                        </div>
                        <div class="col-span-2">
                            <span class="text-amber-700 font-bold block">Histórico de Enfermagem</span>
                            <span class="text-gray-700 whitespace-pre-line">${prevTD.historico || '—'}</span>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 mt-3 pt-2 border-t border-amber-200">
                        <span class="text-amber-700 text-xs font-bold">Classificação Anterior:</span>
                        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold
                            ${prevPriority === 1 ? 'bg-red-600 text-white' : prevPriority === 2 ? 'bg-orange-500 text-white' : prevPriority === 3 ? 'bg-yellow-300 text-gray-900' : prevPriority === 4 ? 'bg-green-600 text-white' : prevPriority === 5 ? 'bg-blue-500 text-white' : 'bg-white text-gray-600 border'}">
                            ${{ 1: '🔴 EMERGÊNCIA', 2: '🟠 MUITO URGENTE', 3: '🟡 URGENTE', 4: '🟢 POUCO URGENTE', 5: '🔵 NÃO URGENTE', 6: '⬜ ELETIVO' }[prevPriority] || '—'}
                        </span>
                    </div>
                </div>` : ''}

                <!-- Header -->
                <div id="triage-patient-header" class="mb-4 pb-2 border-b flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h2 class="text-2xl font-bold text-gray-800">${activePatient.name}</h2>
                        <p class="text-gray-500 text-sm">#${activePatient.visitId || 'N/A'}${isReclassify ? ' <span class="ml-2 text-xs bg-blue-100 text-blue-700 font-bold px-2 py-0.5 rounded-full">↻ RECLASSIFICAÇÃO</span>' : ''}</p>
                        ${(activePatient.cpf || activePatient.cns) ? `<p class="text-xs text-gray-400 mt-0.5 flex gap-3 flex-wrap">${activePatient.cpf ? `<span>🪪 CPF: <span class="font-mono">${activePatient.cpf}</span></span>` : ''}${activePatient.cns ? `<span>🏥 CNS: <span class="font-mono">${activePatient.cns}</span></span>` : ''}</p>` : ''}
                    </div>
                    <div class="flex gap-4 items-center bg-gray-50 p-2 rounded border w-full sm:w-auto">
                        <div class="flex gap-1.5">
                            <input type="hidden" id="triage_sexo" value="${activePatient.sexo || activePatient.gender || ''}">
                            ${['M','F','I'].map(s => {
                                const isActive = (activePatient.sexo || activePatient.gender) === s;
                                const base = s==='M' ? 'border-blue-200 text-blue-600' : s==='F' ? 'border-pink-200 text-pink-600' : 'border-purple-200 text-purple-600';
                                const active = s==='M' ? 'bg-blue-500 text-white border-blue-500 shadow-md scale-110' : s==='F' ? 'bg-pink-500 text-white border-pink-500 shadow-md scale-110' : 'bg-purple-500 text-white border-purple-500 shadow-md scale-110';
                                const icon = s==='M' ? '♂' : s==='F' ? '♀' : '⚧';
                                return `<button type="button" data-sexo-triage="${s}"
                                    onclick="window._activateSexoTriageBtn('${s}')"
                                    class="triage-sexo-btn px-2 py-1.5 rounded-lg border font-bold transition-all duration-150 flex items-center gap-0.5 text-sm ${isActive ? active : base}">
                                    <span class="text-base leading-none">${icon}</span><span class="text-[10px]">${s}</span>
                                </button>`;
                            }).join('')}
                        </div>
                        <div class="border-l pl-4">
                            <label class="flex items-center gap-1 font-bold text-red-600 cursor-pointer text-sm">
                                <input type="checkbox" id="triage-is-priority" ${activePatient.isPriority ? 'checked' : ''} class="h-4 w-4 rounded text-red-600">
                                🚨 Prioridade
                            </label>
                        </div>
                        <div class="border-l pl-4">
                            <button onclick="window.recallCurrentPatient('triage')"
                                class="px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-xs font-bold transition flex items-center gap-1 whitespace-nowrap"
                                title="Chamar novamente (tocar som + anúncio)">
                                🔊 Chamar
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Sinais Vitais -->
                <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 mb-4">
                    <h3 class="text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-1">🩺 Sinais Vitais</h3>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">🏋️ Peso (kg)</label>
                            <input type="number" id="vital_weight" value="${tD.peso || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="--">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">📏 Estatura (cm)</label>
                            <input type="number" id="vital_height" value="${tD.altura || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="--">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100 col-span-2 sm:col-span-2">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">🫀 Pressão Arterial</label>
                            <div class="flex items-center gap-1">
                                <input type="number" id="vital_pas" value="${pas}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-red-700 text-sm bg-transparent outline-none focus:border-red-400" placeholder="PAS">
                                <span class="text-slate-400 font-bold text-xs">x</span>
                                <input type="number" id="vital_pad" value="${pad}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-red-700 text-sm bg-transparent outline-none focus:border-red-400" placeholder="PAD">
                            </div>
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">🌡️ Temp (°C)</label>
                            <input type="number" id="vital_temp" value="${tD.temp || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="°C">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">❤️ FC (bpm)</label>
                            <input type="number" id="vital_hr" value="${tD.fc || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="bpm">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">🫁 FR (irpm)</label>
                            <input type="number" id="vital_rr" value="${tD.fr || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="irpm">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">🩸 HGT</label>
                            <input type="number" id="vital_hgt" value="${tD.hgt || ''}" class="w-full border-0 border-b border-slate-200 text-center font-bold text-sm bg-transparent outline-none focus:border-blue-400" placeholder="mg/dL">
                        </div>
                        <div class="bg-white p-2 rounded-lg border border-slate-100 col-span-2">
                            <label class="block text-[10px] text-slate-500 mb-0.5 flex items-center gap-1">💨 SpO2 (%)</label>
                            <div class="flex items-center gap-2">
                                <input type="number" id="vital_spo2" value="${tD.spo2 || ''}" class="w-20 border-0 border-b border-slate-200 text-center font-bold text-blue-600 text-sm bg-transparent outline-none focus:border-blue-400" placeholder="98">
                                <input type="text" id="vital_spo2_complement" value="${tD.spo2_comp || ''}" class="flex-1 border-0 border-b border-slate-200 text-xs bg-transparent outline-none focus:border-blue-400" placeholder="Compl. (ex: AA)">
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Triagem Gestante (Sanfona) -->
                <div class="bg-pink-50 rounded border border-pink-200 mb-4 overflow-hidden">
                    <button type="button" onclick="document.getElementById('gestational_triage_content').classList.toggle('hidden');" class="w-full p-2 flex justify-between items-center text-pink-800 hover:bg-pink-100 transition">
                        <span class="text-xs font-bold uppercase flex items-center gap-2">🤰 Triagem Gestacional / Obstétrica</span>
                        <span class="text-xs">▼ Expandir</span>
                    </button>
                    <div id="gestational_triage_content" class="${tD.gest_ig || tD.gest_method ? '' : 'hidden'} p-3 border-t border-pink-200">
                        <div class="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm mb-3">
                            <div class="col-span-2 md:col-span-1"><label class="block text-xs text-gray-600">IG Semanas</label><input type="number" id="vital_ig_semanas" value="${tD.gest_ig_sem || ''}" class="w-full border rounded p-1 bg-white" placeholder="Semanas" /></div>
                            <div class="col-span-2 md:col-span-1"><label class="block text-xs text-gray-600">IG Dias</label><input type="number" id="vital_ig_dias" value="${tD.gest_ig_dias || ''}" class="w-full border rounded p-1 bg-white" placeholder="Dias" max="6" /></div>
                            <div class="col-span-2 md:col-span-2"><label class="block text-xs text-gray-600">Método IG</label>
                                <select id="vital_ig_metodo" class="w-full border rounded p-1 bg-white">
                                    <option value="" ${!tD.gest_method ? 'selected' : ''}>Selecionar...</option>
                                    <option value="DUM" ${tD.gest_method === 'DUM' ? 'selected' : ''}>DUM</option>
                                    <option value="USG" ${tD.gest_method === 'USG' ? 'selected' : ''}>USG</option>
                                </select>
                            </div>
                            <div class="col-span-2 md:col-span-2"><label class="block text-xs font-bold text-pink-700">Risco Gestacional</label>
                                <select id="vital_gest_risco" class="w-full border rounded p-1 font-bold ${tD.gest_risco === 'ALTO' ? 'bg-red-100 text-red-700' : (tD.gest_risco === 'MEDIO' ? 'bg-yellow-100 text-yellow-700' : (tD.gest_risco === 'BAIXO' ? 'bg-green-100 text-green-700' : 'bg-white'))}">
                                    <option value="" ${!tD.gest_risco ? 'selected' : ''}>Selecionar...</option>
                                    <option value="BAIXO" ${tD.gest_risco === 'BAIXO' ? 'selected' : ''} class="text-green-700 font-bold">Baixo Risco (Habitual)</option>
                                    <option value="MEDIO" ${tD.gest_risco === 'MEDIO' ? 'selected' : ''} class="text-yellow-700 font-bold">Médio Risco</option>
                                    <option value="ALTO" ${tD.gest_risco === 'ALTO' ? 'selected' : ''} class="text-red-700 font-bold">Alto Risco</option>
                                </select>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm">
                            <div><label class="block text-xs text-gray-600">Gestas</label><input type="number" id="vital_gestas" value="${tD.gest_gestas || ''}" class="w-full border rounded p-1 bg-white" /></div>
                            <div><label class="block text-xs text-gray-600">Para</label><input type="number" id="vital_para" value="${tD.gest_para || ''}" class="w-full border rounded p-1 bg-white" /></div>
                            <div><label class="block text-xs text-gray-600">Abortos</label><input type="number" id="vital_abortos" value="${tD.gest_abortos || ''}" class="w-full border rounded p-1 bg-white" /></div>
                            <div><label class="block text-xs text-gray-600" title="Partos Vaginais">P. Vaginal</label><input type="number" id="vital_vaginal" value="${tD.gest_vaginal || ''}" class="w-full border rounded p-1 bg-white" /></div>
                            <div><label class="block text-xs text-gray-600" title="Cesáreas">Cesáreas</label><input type="number" id="vital_cesarea" value="${tD.gest_cesarea || ''}" class="w-full border rounded p-1 bg-white" /></div>
                        </div>
                        
                        <div class="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm mt-3 border-t border-pink-100 pt-3">
                            <div class="col-span-1"><label class="block text-xs text-gray-600">BCF (bpm)</label><input type="number" id="vital_bcf" value="${tD.gest_bcf || ''}" class="w-full border rounded p-1 font-bold text-pink-600 bg-white" placeholder="bpm" /></div>
                            <div class="col-span-1"><label class="block text-xs text-gray-600">AFU (cm)</label><input type="number" id="vital_afu" value="${tD.gest_afu || ''}" class="w-full border rounded p-1 font-bold text-pink-600 bg-white" placeholder="cm" /></div>
                            
                            <div class="col-span-2 md:col-span-4 flex items-center gap-4 flex-wrap">
                                <label class="flex items-center gap-1 text-xs text-gray-700 cursor-pointer"><input type="checkbox" id="gest_perda_liquido" ${tD.gest_perda_liquido ? 'checked' : ''} class="rounded text-pink-500 focus:ring-pink-400"> Perda de Líquido</label>
                                <label class="flex items-center gap-1 text-xs text-gray-700 cursor-pointer"><input type="checkbox" id="gest_sangramento" ${tD.gest_sangramento ? 'checked' : ''} class="rounded text-pink-500 focus:ring-pink-400"> Sangramento</label>
                                <label class="flex items-center gap-1 text-xs text-gray-700 cursor-pointer"><input type="checkbox" id="gest_movimentacao" ${tD.gest_movimentacao ? 'checked' : ''} class="rounded text-pink-500 focus:ring-pink-400"> Redução Mov</label>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 flex-1">
                    <div class="flex flex-col gap-4">
                        <!-- Anamnese -->
                        <div class="space-y-3 flex-1 flex flex-col">
                            <div>
                                <label class="block text-sm font-bold text-gray-700">Queixa Principal *</label>
                                <input type="text" id="triage_complaint" value="${tD.queixaPrincipal || ''}" class="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 font-medium" placeholder="Motivo da vinda..." />
                            </div>
                            <div class="flex-1 flex flex-col">
                                <label class="block text-sm text-gray-700 font-medium">História / Anotações</label>
                                <textarea id="triage_notes" class="w-full p-2 border border-gray-300 rounded flex-1 resize-none text-sm" placeholder="Breve relato clínico...">${tD.historico || ''}</textarea>
                            </div>
                            <div class="flex flex-col sm:flex-row gap-3">
                                <div class="flex-1 border-r pr-3">
                                    <div class="flex justify-between items-end mb-1">
                                        <label class="block text-xs font-bold text-gray-600">Comorbidades</label>
                                        <button type="button" onclick="window.toggleNegaComorbidade(event)" class="text-[10px] bg-green-100 text-green-700 hover:bg-green-200 px-2 py-0.5 rounded font-bold transition flex items-center gap-1"><span id="comorbidades_btn_icon">${tD.comorbidades === 'NEGA COMORBIDADE' ? '☑️' : '✅'}</span> NEGA COMORBIDADE</button>
                                    </div>
                                    <textarea id="triage_comorbidities" rows="3" class="w-full p-2 border border-gray-300 rounded text-sm resize-none focus:ring-2 focus:ring-blue-500" placeholder="Ex: HAS, DM, ICC...">${tD.comorbidades || ''}</textarea>
                                </div>
                                <div class="flex-1">
                                    <div class="flex justify-between items-end mb-1">
                                        <label class="block text-xs font-bold text-red-600">Alergias *</label>
                                        <button type="button" onclick="window.toggleNegaAlergias(event)" class="text-[10px] bg-red-100 text-red-700 hover:bg-red-200 px-2 py-0.5 rounded font-bold transition flex items-center gap-1"><span id="allergies_btn_icon">❌</span> NEGA ALERGIAS</button>
                                    </div>
                                    <input type="text" id="triage_allergies" value="${tD.alergias || ''}" class="w-full p-2 border border-red-300 rounded text-red-700 font-medium text-sm bg-red-50 focus:bg-white focus:ring-red-500" placeholder="Alergias conhecidas..." />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-col gap-4">
                        <!-- Glasgow (Segmented Buttons) -->
                        <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
                            <div class="flex justify-between items-center mb-3">
                                <h3 class="text-xs font-bold text-slate-500 uppercase">Escala de Glasgow: <span id="gcs_total_display" class="text-lg text-blue-700 ml-1 font-black">${tD.glasgowTotal || '-'}</span></h3>
                            </div>

                            <!-- Abertura Ocular (O) -->
                            <div class="mb-3">
                                <div class="flex justify-between items-center mb-1">
                                    <label class="text-xs font-bold text-slate-700">👁️ Abertura Ocular (O)</label>
                                    <label class="text-[10px] text-slate-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_eye" class="h-3 w-3 rounded" onchange="window.updateGlasgowTotal()" ${gcs.aberturaOcular === 'NT' ? 'checked' : ''}> NT</label>
                                </div>
                                <input type="hidden" id="gcs_eye" value="${(gcs.aberturaOcular && gcs.aberturaOcular !== 'NT') ? gcs.aberturaOcular : ''}">
                                <div class="gcs-segment">
                                    <button type="button" class="gcs-segment-btn ${gcs.aberturaOcular == 4 ? 'selected' : ''}" onclick="document.getElementById('gcs_eye').value='4';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">4<br><span class='text-[9px] font-normal'>Espontânea</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.aberturaOcular == 3 ? 'selected' : ''}" onclick="document.getElementById('gcs_eye').value='3';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">3<br><span class='text-[9px] font-normal'>Ao Comando</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.aberturaOcular == 2 ? 'selected' : ''}" onclick="document.getElementById('gcs_eye').value='2';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">2<br><span class='text-[9px] font-normal'>Dor</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.aberturaOcular == 1 ? 'selected' : ''}" onclick="document.getElementById('gcs_eye').value='1';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">1<br><span class='text-[9px] font-normal'>Ausente</span></button>
                                </div>
                            </div>

                            <!-- Resposta Verbal (V) -->
                            <div class="mb-3">
                                <div class="flex justify-between items-center mb-1">
                                    <label class="text-xs font-bold text-slate-700">💬 Resposta Verbal (V)</label>
                                    <label class="text-[10px] text-slate-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_verbal" class="h-3 w-3 rounded" onchange="window.updateGlasgowTotal()" ${gcs.respostaVerbal === 'NT' ? 'checked' : ''}> NT</label>
                                </div>
                                <input type="hidden" id="gcs_verbal" value="${(gcs.respostaVerbal && gcs.respostaVerbal !== 'NT') ? gcs.respostaVerbal : ''}">
                                <div class="gcs-segment">
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaVerbal == 5 ? 'selected' : ''}" onclick="document.getElementById('gcs_verbal').value='5';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">5<br><span class='text-[9px] font-normal'>Orientado</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaVerbal == 4 ? 'selected' : ''}" onclick="document.getElementById('gcs_verbal').value='4';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">4<br><span class='text-[9px] font-normal'>Confuso</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaVerbal == 3 ? 'selected' : ''}" onclick="document.getElementById('gcs_verbal').value='3';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">3<br><span class='text-[9px] font-normal'>Inapropr.</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaVerbal == 2 ? 'selected' : ''}" onclick="document.getElementById('gcs_verbal').value='2';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">2<br><span class='text-[9px] font-normal'>Inintelig.</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaVerbal == 1 ? 'selected' : ''}" onclick="document.getElementById('gcs_verbal').value='1';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">1<br><span class='text-[9px] font-normal'>Ausente</span></button>
                                </div>
                            </div>

                            <!-- Melhor Resposta Motora (M) -->
                            <div>
                                <div class="flex justify-between items-center mb-1">
                                    <label class="text-xs font-bold text-slate-700">🦾 Resposta Motora (M)</label>
                                    <label class="text-[10px] text-slate-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_motor" class="h-3 w-3 rounded" onchange="window.updateGlasgowTotal()" ${gcs.respostaMotora === 'NT' ? 'checked' : ''}> NT</label>
                                </div>
                                <input type="hidden" id="gcs_motor" value="${(gcs.respostaMotora && gcs.respostaMotora !== 'NT') ? gcs.respostaMotora : ''}">
                                <div class="gcs-segment">
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 6 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='6';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">6<br><span class='text-[9px] font-normal'>Obedece</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 5 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='5';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">5<br><span class='text-[9px] font-normal'>Localiza</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 4 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='4';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">4<br><span class='text-[9px] font-normal'>Retira</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 3 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='3';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">3<br><span class='text-[9px] font-normal'>Flexão</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 2 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='2';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">2<br><span class='text-[9px] font-normal'>Extensão</span></button>
                                    <button type="button" class="gcs-segment-btn ${gcs.respostaMotora == 1 ? 'selected' : ''}" onclick="document.getElementById('gcs_motor').value='1';this.parentElement.querySelectorAll('.gcs-segment-btn').forEach(b=>b.classList.remove('selected'));this.classList.add('selected');window.updateGlasgowTotal()">1<br><span class='text-[9px] font-normal'>Ausente</span></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Riscos -->
                <div class="mt-4 mb-2">
                    <label class="block text-sm font-bold text-slate-700 mb-3 text-center uppercase tracking-wide">Protocolo de Manchester (Classificação de Risco)</label>
                    <div class="flex justify-center gap-2 sm:gap-4 flex-wrap">
                        ${riskLevels.map(risk => {
            const isSelected = (isReclassify ? parseInt(document.getElementById('triage_selected_risk')?.value || '0') : activePatient.priority) === risk.id;
            // In reclassify mode, disable buttons that are LOWER priority than previous (higher id number)
            const isDisabled = isReclassify && prevPriority > 0 && risk.id > prevPriority;
            const circleStateClasses = isSelected ? 'scale-125 border-blue-600 shadow-xl opacity-100 ring-4 ring-blue-200' : isDisabled ? 'scale-90 border-transparent opacity-20' : 'scale-90 border-transparent opacity-40 hover:opacity-80 hover:scale-100';
            const labelStateClasses = isSelected ? 'font-extrabold text-slate-900 scale-110' : isDisabled ? 'font-bold text-slate-300' : 'font-bold text-slate-500';
            const cursorClass = isDisabled ? 'cursor-not-allowed grayscale' : 'cursor-pointer';
            const onClickAttr = isDisabled ? '' : `onclick="window.selectTriageRisk(${risk.id}, this)"`;

            return `
                            <div class="group flex flex-col items-center gap-2 w-20 sm:w-24 triage-risk-selector ${cursorClass}" data-risk-id="${risk.id}" ${onClickAttr} title="${isDisabled ? 'Prioridade inferior à classificação atual — não permitido' : risk.label}">
                                <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-full transition-all duration-300 border-4 flex items-center justify-center flex-shrink-0 risk-circle ${risk.color} ${risk.isWhite ? 'text-gray-400' : ''} ${circleStateClasses}">
                                </div>
                                <span class="text-[10px] sm:text-xs text-center leading-tight transition-all duration-300 risk-label ${labelStateClasses}">${risk.label}${isDisabled ? ' 🔒' : ''}</span>
                            </div>
                        `}).join('')}
                    </div>
                    <input type="hidden" id="triage_selected_risk" value="${activePatient.priority || ''}">
                </div>

                <!-- Ações -->
                <div class="mt-auto flex justify-end gap-4 pt-4 border-t">
                    <button data-action="cancel-reclassify" data-id="${activePatient.id}" class="px-6 py-2 border border-gray-300 text-gray-700 font-bold rounded-lg hover:bg-gray-100 flex items-center gap-2 transition">❌ Cancelar</button>
                    ${isReclassify
                ? `<button data-action="submit-reclassify-form" data-id="${activePatient.id}" class="px-8 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md flex items-center gap-2 transition hover:-translate-y-0.5">↻ Salvar Reclassificação</button>`
                : `<button data-action="submit-triage-form" data-id="${activePatient.id}" class="px-8 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md flex items-center gap-2 transition hover:-translate-y-0.5">✅ Finalizar Triagem</button>`
            }
                </div>
            </div>
        `;
    } else {
        html += `
            <div class="bg-white rounded-lg shadow-md h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-300 p-8 text-center min-h-[500px]">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-24 w-24 mb-4 opacity-30 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                <p class="text-xl font-medium text-gray-500">Selecione um paciente na fila</p>
                <p class="text-sm mt-2">Os dados clínicos e avaliação de risco aparecerão aqui.</p>
            </div>
        `;
    }

    html += `</div></div>`;
    return html;
};
