import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    UFS
} from '../../utils/helpers.js';

export const triage = (patients, userUid, state) => {
    // 1. Lógica para pacientes AGUARDANDO TRIAGEM
    const toTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem' || (p.status === 'em-triagem' && p.triagedBy === userUid));
    const activePatient = toTriage.find(p => p.status === 'em-triagem' && p.triagedBy === userUid);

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

    let html = `<div class="min-h-[calc(100vh-12rem)] bg-gray-100 p-2 sm:p-4 flex flex-col lg:flex-row gap-4">`;

    const isCollapsed = state.triageQueueCollapsed;

    // COLUNA 1: Fila de Triagem
    if (isCollapsed) {
        html += `
            <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center py-4 cursor-pointer hover:bg-slate-50 transition border border-indigo-200 shrink-0" onclick="window.toggleTriageQueue()" title="Expandir Fila">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-indigo-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                <span class="text-indigo-800 font-bold tracking-widest text-xs" style="writing-mode: vertical-rl; text-orientation: mixed;">FILA DE TRIAGEM (${toTriage.length})</span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-indigo-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            </div>
        `;
    } else {
        html += `
            <div class="lg:w-80 xl:w-96 bg-white rounded-lg shadow-md overflow-hidden flex flex-col max-h-[88vh] shrink-0 transition-all duration-300">
                <div class="p-4 border-b bg-blue-50 border-blue-100 flex justify-between items-center">
                    <h2 class="text-lg font-bold text-blue-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z" /><path fill-rule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clip-rule="evenodd" /></svg>
                        Fila Triagem (${toTriage.length})
                    </h2>
                    <button onclick="window.toggleTriageQueue()" class="p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-100 rounded-md transition-colors" title="Recolher Fila"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg></button>
                </div>
                <div class="overflow-y-auto flex-1 p-2 space-y-2">

                ${toTriage.length === 0 ? '<p class="text-center text-gray-500 mt-10">Fila vazia.</p>' : ''}
                ${toTriage.map(p => {
            const { time, wait } = getWaitInfo(p.receptionTimestamp);
            const borderClass = p.isPriority ? 'border-red-400 border-l-4' : 'border-blue-200 border-l-4';
            const isCalled = p.status === 'chamado-triagem';
            const isAttending = p.status === 'em-triagem';

            let actionsHtml = '';
            if (isAttending) {
                actionsHtml = `
                            <div class="flex gap-2 w-full mt-2 border-t pt-2">
                                <div class="flex-1 bg-green-50 border border-green-200 text-green-700 text-center py-2 rounded text-sm font-bold flex items-center justify-center gap-2">
                                    ▶ Em Triagem
                                </div>
                                <button data-action="cancel-attendance" data-id="${p.id}" title="Cancelar e devolver p/ fila" class="bg-red-100 text-red-600 px-3 rounded hover:bg-red-200 border border-red-200">
                                    ❌
                                </button>
                            </div>`;
            } else if (isCalled) {
                actionsHtml = `
                            <div class="flex gap-1 w-full flex-wrap justify-end mt-2 border-t pt-2">
                                <button data-action="recall-triage" data-id="${p.id}" title="Chamar Novamente" class="p-2 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 border border-blue-200">🔊</button>
                                <button data-action="start-triage" data-id="${p.id}" title="Atender Agora" class="p-2 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200">▶</button>
                                <button data-action="cancel-call-triage" data-id="${p.id}" title="Cancelar Chamado" class="p-2 bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200 border border-yellow-200">↩️</button>
                                <button data-action="no-show-triage" data-id="${p.id}" title="Não Compareceu" class="p-2 bg-gray-200 text-gray-600 rounded hover:bg-gray-300 border border-gray-300">🚫</button>
                                <button data-action="delete-patient" data-id="${p.id}" title="Excluir" class="p-2 bg-red-100 text-red-600 rounded hover:bg-red-200 border border-red-200">🗑️</button>
                            </div>`;
            } else {
                actionsHtml = `
                            <div class="flex gap-2 w-full mt-2 border-t pt-2">
                                <button data-action="call-for-triage" data-id="${p.id}" class="flex-1 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium text-sm flex justify-center items-center gap-2 shadow-sm">🔊 Chamar</button>
                                <button data-action="start-triage" data-id="${p.id}" title="Atender sem chamar" class="px-3 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200">▶</button>
                                <button data-action="delete-patient" data-id="${p.id}" title="Excluir (Erro)" class="px-3 bg-gray-100 text-gray-500 rounded hover:bg-red-100 hover:text-red-600 border border-gray-200">🗑️</button>
                            </div>`;
            }

            return `
                        <div class="rounded-r-lg p-3 shadow-sm bg-white hover:bg-gray-50 transition-all ${borderClass} ${isCalled ? 'bg-yellow-50 ring-1 ring-yellow-300' : ''}">
                            <div class="flex justify-between items-start mb-1">
                                <div class="w-full">
                                    <div class="flex items-center justify-between mb-1">
                                        ${p.isPriority ?
                    '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 flex items-center gap-1">🚨 PRIORIDADE</span>' :
                    '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">NORMAL</span>'
                }
                                        <div class="flex items-center gap-1 text-xs text-blue-700 font-bold">
                                            <span>⏱ ${time} (${wait})</span>
                                        </div>
                                    </div>
                                    <h3 class="font-bold text-gray-800 text-lg leading-tight truncate">${p.name}</h3>
                                    <div class="flex justify-between items-center mt-1">
                                        <p class="text-xs text-gray-500">${p.gender === 'M' ? 'Masc' : (p.gender === 'F' ? 'Fem' : 'Indet')} • ${p.age}</p>
                                        ${isCalled ? '<span class="text-[10px] font-black bg-yellow-300 text-yellow-900 px-2 py-0.5 rounded shadow-sm">CHAMADO</span>' : ''}
                                    </div>
                                </div>
                            </div>
                            ${actionsHtml}
                        </div>
                    `;
        }).join('')}
            </div>
        </div>
    `;
    }

    // COLUNA 2: Formulário de Triagem
    html += `<div class="flex-1 flex flex-col h-full min-h-[500px] w-full lg:w-auto transition-all duration-300">`;

    if (activePatient) {
        const tD = activePatient.triageData || {};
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
            <div id="triage-form-container" class="bg-white p-4 sm:p-6 rounded-lg shadow-md flex-1 flex flex-col">
                <!-- Header -->
                <div class="mb-4 pb-2 border-b flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h2 class="text-2xl font-bold text-gray-800">${activePatient.name}</h2>
                        <p class="text-gray-500 text-sm">#${activePatient.visitId || 'N/A'}</p>
                    </div>
                    <div class="flex gap-4 items-center bg-gray-50 p-2 rounded border w-full sm:w-auto">
                        <div class="flex gap-2 text-sm font-medium">
                            <label><input type="radio" name="sex" value="M" ${activePatient.gender === 'M' ? 'checked' : ''} class="mr-1"> Masc</label>
                            <label><input type="radio" name="sex" value="F" ${activePatient.gender === 'F' ? 'checked' : ''} class="mr-1"> Fem</label>
                            <label><input type="radio" name="sex" value="I" ${activePatient.gender === 'I' ? 'checked' : ''} class="mr-1"> Indet.</label>
                        </div>
                        <div class="border-l pl-4">
                            <label class="flex items-center gap-1 font-bold text-red-600 cursor-pointer text-sm">
                                <input type="checkbox" id="triage-is-priority" ${activePatient.isPriority ? 'checked' : ''} class="h-4 w-4 rounded text-red-600">
                                🚨 Prioridade
                            </label>
                        </div>
                    </div>
                </div>

                <!-- Sinais Vitais -->
                <div class="bg-slate-50 p-3 rounded border border-slate-200 mb-4">
                    <h3 class="text-xs font-bold text-slate-500 uppercase mb-2">Sinais Vitais</h3>
                    <div class="${vitalsGridClass}">
                        <div class="w-full md:w-16"><label class="block text-xs text-gray-600">Peso kg</label><input type="number" id="vital_weight" value="${tD.peso || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="--" /></div>
                        <div class="w-full md:w-16"><label class="block text-xs text-gray-600">Est. cm</label><input type="number" id="vital_height" value="${tD.altura || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="--" /></div>
                        <div class="col-span-2 sm:col-span-2 md:col-auto flex items-end gap-1">
                            <div class="w-14"><label class="block text-xs text-center text-gray-600">PAS</label><input type="number" id="vital_pas" value="${pas}" class="w-full border rounded p-1 text-center font-bold text-red-700 bg-white" placeholder="120" /></div>
                            <span class="text-gray-400 font-bold mb-1">x</span>
                            <div class="w-14"><label class="block text-xs text-center text-gray-600">PAD</label><input type="number" id="vital_pad" value="${pad}" class="w-full border rounded p-1 text-center font-bold text-red-700 bg-white" placeholder="80" /></div>
                        </div>
                        <div class="w-full md:w-14"><label class="block text-xs text-gray-600">Temp</label><input type="number" id="vital_temp" value="${tD.temp || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="°C" /></div>
                        <div class="w-full md:w-14"><label class="block text-xs text-gray-600">FC</label><input type="number" id="vital_hr" value="${tD.fc || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="bpm" /></div>
                        <div class="w-full md:w-14"><label class="block text-xs text-gray-600">FR</label><input type="number" id="vital_rr" value="${tD.fr || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="irpm" /></div>
                        <div class="w-full md:w-16"><label class="block text-xs text-gray-600">HGT</label><input type="number" id="vital_hgt" value="${tD.hgt || ''}" class="w-full border rounded p-1 text-center font-medium bg-white" placeholder="mg/dL" /></div>
                        <div class="col-span-2 sm:col-span-4 md:col-auto flex flex-1 min-w-[140px] gap-1 items-end">
                            <div class="w-16"><label class="block text-xs text-gray-600">SpO2 %</label><input type="number" id="vital_spo2" value="${tD.spo2 || ''}" class="w-full border rounded p-1 text-center font-bold text-blue-600 bg-white" placeholder="98" /></div>
                            <input type="text" id="vital_spo2_complement" value="${tD.spo2_comp || ''}" class="flex-1 border rounded p-1 text-xs bg-white h-[30px]" placeholder="Compl. (ex: AA)" />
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
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Comorbidades</label>
                                    <input type="text" id="triage_comorbidities" value="${tD.comorbidades || ''}" class="w-full p-2 border border-gray-300 rounded text-sm" placeholder="Ex: HAS, DM..." />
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
                        <!-- Glasgow -->
                        <div class="bg-slate-50 p-3 rounded border border-slate-200">
                            <div class="flex justify-between items-center mb-2">
                                <h3 class="text-xs font-bold text-slate-500 uppercase">Escala de Glasgow: <span id="gcs_total_display" class="text-lg text-blue-700 ml-1 font-black">${tD.glasgowTotal || '-'}</span></h3>
                            </div>
                            <div class="space-y-2 text-sm">
                                <div class="flex gap-2">
                                    <div class="flex-[3]">
                                        <div class="flex justify-between items-center mb-1">
                                            <label class="text-xs font-bold text-gray-700">Abertura Ocular (O)</label>
                                            <label class="text-[10px] text-gray-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_eye" class="h-3 w-3" onchange="window.updateGlasgowTotal()" ${gcs.aberturaOcular === 'NT' ? 'checked' : ''}> NT</label>
                                        </div>
                                        <select id="gcs_eye" class="w-full border border-gray-300 rounded p-1 text-xs" onchange="window.updateGlasgowTotal()">
                                            <option value="" ${!gcs.aberturaOcular || gcs.aberturaOcular === 'NT' ? 'selected' : ''}>Selecione...</option>
                                            <option value="4" ${gcs.aberturaOcular === 4 ? 'selected' : ''}>4 - Espontânea</option>
                                            <option value="3" ${gcs.aberturaOcular === 3 ? 'selected' : ''}>3 - Ao comando</option>
                                            <option value="2" ${gcs.aberturaOcular === 2 ? 'selected' : ''}>2 - Estímulo doloroso</option>
                                            <option value="1" ${gcs.aberturaOcular === 1 ? 'selected' : ''}>1 - Ausente</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="flex gap-2">
                                    <div class="flex-[3]">
                                        <div class="flex justify-between items-center mb-1">
                                            <label class="text-xs font-bold text-gray-700">Resposta Verbal (V)</label>
                                            <label class="text-[10px] text-gray-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_verbal" class="h-3 w-3" onchange="window.updateGlasgowTotal()" ${gcs.respostaVerbal === 'NT' ? 'checked' : ''}> NT</label>
                                        </div>
                                        <select id="gcs_verbal" class="w-full border border-gray-300 rounded p-1 text-xs" onchange="window.updateGlasgowTotal()">
                                            <option value="" ${!gcs.respostaVerbal || gcs.respostaVerbal === 'NT' ? 'selected' : ''}>Selecione...</option>
                                            <option value="5" ${gcs.respostaVerbal === 5 ? 'selected' : ''}>5 - Orientado e conversando</option>
                                            <option value="4" ${gcs.respostaVerbal === 4 ? 'selected' : ''}>4 - Desorientado / Confuso</option>
                                            <option value="3" ${gcs.respostaVerbal === 3 ? 'selected' : ''}>3 - Palavras inapropriadas</option>
                                            <option value="2" ${gcs.respostaVerbal === 2 ? 'selected' : ''}>2 - Sons ininteligíveis</option>
                                            <option value="1" ${gcs.respostaVerbal === 1 ? 'selected' : ''}>1 - Ausente</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="flex gap-2">
                                    <div class="flex-[3]">
                                        <div class="flex justify-between items-center mb-1">
                                            <label class="text-xs font-bold text-gray-700">Melhor Resposta Motora (M)</label>
                                            <label class="text-[10px] text-gray-500 flex items-center gap-1 cursor-pointer"><input type="checkbox" id="gcs_nt_motor" class="h-3 w-3" onchange="window.updateGlasgowTotal()" ${gcs.respostaMotora === 'NT' ? 'checked' : ''}> NT</label>
                                        </div>
                                        <select id="gcs_motor" class="w-full border border-gray-300 rounded p-1 text-xs" onchange="window.updateGlasgowTotal()">
                                            <option value="" ${!gcs.respostaMotora || gcs.respostaMotora === 'NT' ? 'selected' : ''}>Selecione...</option>
                                            <option value="6" ${gcs.respostaMotora === 6 ? 'selected' : ''}>6 - Obedece a comandos</option>
                                            <option value="5" ${gcs.respostaMotora === 5 ? 'selected' : ''}>5 - Localiza estímulo doloroso</option>
                                            <option value="4" ${gcs.respostaMotora === 4 ? 'selected' : ''}>4 - Retira membro à dor</option>
                                            <option value="3" ${gcs.respostaMotora === 3 ? 'selected' : ''}>3 - Flexão anormal (Decorticação)</option>
                                            <option value="2" ${gcs.respostaMotora === 2 ? 'selected' : ''}>2 - Extensão anormal (Descerebração)</option>
                                            <option value="1" ${gcs.respostaMotora === 1 ? 'selected' : ''}>1 - Ausente</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Riscos -->
                <div class="mt-4 mb-2">
                    <label class="block text-sm font-bold text-gray-700 mb-2 text-center uppercase">Protocolo de Manchester (Classificação de Risco)</label>
                    <div class="flex justify-center gap-2 sm:gap-4 flex-wrap">
                        ${riskLevels.map(risk => {
            const isSelected = activePatient.priority === risk.id;
            const circleStateClasses = isSelected ? 'scale-125 border-blue-600 shadow-xl opacity-100' : 'scale-90 border-transparent opacity-40 hover:opacity-80 hover:scale-100';
            const labelStateClasses = isSelected ? 'font-extrabold text-gray-900 scale-110' : 'font-bold text-gray-500';

            return `
                            <div class="group cursor-pointer flex flex-col items-center gap-2 w-20 sm:w-24 triage-risk-selector" data-risk-id="${risk.id}" onclick="window.selectTriageRisk(${risk.id}, this)">
                                <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-full transition-all duration-300 border-4 flex items-center justify-center flex-shrink-0 risk-circle ${risk.color} ${risk.isWhite ? 'text-gray-400' : ''} ${circleStateClasses}">
                                </div>
                                <span class="text-[10px] sm:text-xs text-center leading-tight transition-all duration-300 risk-label ${labelStateClasses}">${risk.label}</span>
                            </div>
                        `}).join('')}
                    </div>
                    <input type="hidden" id="triage_selected_risk" value="${activePatient.priority || ''}">
                </div>

                <!-- Ações -->
                <div class="mt-auto flex justify-end gap-4 pt-4 border-t">
                    <button data-action="cancel-attendance" data-id="${activePatient.id}" class="px-6 py-2 border border-gray-300 text-gray-700 font-bold rounded-lg hover:bg-gray-100 flex items-center gap-2 transition">❌ Cancelar</button>
                    <button data-action="submit-triage-form" data-id="${activePatient.id}" class="px-8 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 shadow-md flex items-center gap-2 transition hover:-translate-y-0.5">✅ Finalizar Triagem</button>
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
