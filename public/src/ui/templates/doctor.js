import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    UFS
} from '../../utils/helpers.js';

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

    const waiting = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter);
    const returning = patients.filter(p => p.status === 'aguardando-retorno' || p.status === 'chamado-retorno').sort((a, b) => (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0));
    const attended = patients.filter(p => (p.status === 'em-atendimento' || p.status === 'chamado-medico' || p.status === 'em-retorno') && p.attendedBy === userUid);
    const activePatient = attended.find(p => p.status === 'em-atendimento' || p.status === 'em-retorno');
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
    let html = `
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-semibold text-gray-700 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                Atendimento Médico
            </h2>
            <button onclick="document.getElementById('doctor-config-panel').classList.toggle('hidden')" 
                    class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                Configurar Consultório
            </button>
        </div>

        <div id="doctor-config-panel" class="hidden bg-blue-50 border border-blue-200 p-4 rounded-lg mb-4 shadow-sm">
            <h3 class="font-bold text-blue-800 mb-3 text-sm uppercase">Dados do Profissional (Salvos neste computador)</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Sala de Atendimento</label>
                    <select id="local-room-select" class="w-full border rounded p-2 text-sm doctor-local-setting">
                        <option value="">Selecione a Sala...</option>
                        ${config.rooms ? config.rooms.map(room => `<option value="${room}">${room}</option>`).join('') : ''}
                    </select>
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Médico (Completo)</label>
                    <input type="text" id="local-doc-name" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Ex: Dr. João Silva">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">CRM</label>
                    <input type="text" id="local-doc-crm" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Ex: 12345">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">UF CRM</label>
                    <select id="local-doc-uf" class="w-full border rounded p-2 text-sm doctor-local-setting">
                        <option value="">UF</option>
                        ${UFS.map(uf => `<option value="${uf}" ${uf === (config.uf || '') ? 'selected' : ''}>${uf}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">CNS (Opcional)</label>
                    <input type="text" id="local-doc-cns" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Cartão SUS">
                </div>
            </div>
            <div class="mt-4 flex justify-end">
                <button onclick="window.saveDoctorLocalSettings()" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">Salvar Dados</button>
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
            <div class="lg:w-16 min-w-[64px] bg-white rounded-lg shadow-md overflow-hidden flex flex-col items-center py-4 cursor-pointer hover:bg-slate-50 transition border border-indigo-200 shrink-0" onclick="window.toggleDoctorQueue()" title="Expandir Fila">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-indigo-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                <span class="text-indigo-800 font-bold tracking-widest text-xs" style="writing-mode: vertical-rl; text-orientation: mixed;">FILA MÉDICA (${allQueuePatients.length})</span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-indigo-400 mt-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            </div>
        `;
    } else {
        html += `
            <div class="lg:w-80 xl:w-96 bg-white rounded-lg shadow-md overflow-hidden flex flex-col max-h-[80vh] shrink-0 transition-all duration-300">
                <div class="p-4 border-b bg-indigo-50 border-indigo-100 flex justify-between items-center">
                    <h2 class="text-lg font-bold text-indigo-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                        Fila Médica (${allQueuePatients.length})
                    </h2>
                    <button onclick="window.toggleDoctorQueue()" class="p-1.5 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-100 rounded-md transition-colors" title="Recolher Fila">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg>
                    </button>
                </div>
                <div class="overflow-y-auto flex-1 p-2 space-y-2">
                    ${allQueuePatients.length === 0 ? '<p class="text-center text-gray-500 mt-10">Nenhum paciente aguardando.</p>' : ''}
                    ${allQueuePatients.map(p => {
            const style = riskColors[p.priority] || riskColors[6];
            const { time, wait } = getWaitInfo(p.triageTimestamp || p.receptionTimestamp);
            const isActive = p.status === 'em-atendimento' || p.status === 'em-retorno';
            const isCalled = p.status === 'chamado-medico' || p.status === 'chamado-retorno';

            let actionsHtml = '';
            if (isActive) {
                actionsHtml = `
                            <div class="flex gap-2 w-full mt-2 border-t pt-2">
                                <div class="flex-1 bg-green-50 border border-green-200 text-green-700 text-center py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1">
                                    <span class="animate-pulse">●</span> Em Atendimento
                                </div>
                                <button data-action="cancel-attendance" data-id="${p.id}" title="Cancelar e devolver p/ fila" class="bg-red-100 text-red-600 px-2 rounded hover:bg-red-200 border border-red-200 text-xs">✕</button>
                            </div>`;
            } else if (isCalled) {
                actionsHtml = `
                            <div class="flex gap-1 w-full flex-wrap justify-end mt-2 border-t pt-2">
                                <button data-action="recall-doctor" data-id="${p.id}" title="Chamar Novamente" class="p-1.5 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 border border-blue-200 text-xs">🔊</button>
                                <button data-action="start-consultation" data-id="${p.id}" title="Atender Agora" class="p-1.5 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200 text-xs">▶</button>
                                <button data-action="cancel-call-doctor" data-id="${p.id}" title="Cancelar Chamado" class="p-1.5 bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200 border border-yellow-200 text-xs">↩</button>
                                <button data-action="no-show-doctor" data-id="${p.id}" title="Não Compareceu" class="p-1.5 bg-gray-200 text-gray-600 rounded hover:bg-gray-300 border border-gray-300 text-xs">👤✕</button>
                                <button data-action="delete-patient" data-id="${p.id}" title="Excluir" class="p-1.5 bg-red-100 text-red-600 rounded hover:bg-red-200 border border-red-200 text-xs">🗑</button>
                            </div>`;
            } else {
                actionsHtml = `
                            <div class="flex gap-2 w-full mt-2 border-t pt-2">
                                <button data-action="call-patient" data-id="${p.id}" class="flex-1 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium text-xs flex justify-center items-center gap-1 shadow-sm">🔊 Chamar</button>
                                <button data-action="attend-patient-direct" data-id="${p.id}" title="Atender sem chamar" class="px-2 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200 text-xs">▶</button>
                                <button data-action="delete-patient" data-id="${p.id}" title="Excluir" class="px-2 bg-gray-100 text-gray-500 rounded hover:bg-red-100 hover:text-red-600 border border-gray-200 text-xs">🗑</button>
                            </div>`;
            }

            return `
                        <div class="border-l-4 rounded-r-lg p-3 cursor-pointer shadow-sm bg-white hover:bg-gray-50 transition-all ${style.border} ${isCalled ? 'ring-2 ring-indigo-400 bg-indigo-50' : ''} ${isActive ? 'ring-2 ring-green-400 bg-green-50' : ''}">
                            <div class="flex justify-between items-start mb-1">
                                <div class="w-full">
                                    <div class="flex items-center justify-between mb-1">
                                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text}">${style.label}</span>
                                        <div class="flex items-center gap-1 text-xs text-indigo-700 font-bold">🕐 <span>${time} (${wait})</span></div>
                                    </div>
                                    <h3 class="font-bold text-gray-800 text-base leading-tight">${p.name}</h3>
                                    <div class="flex justify-between items-center mt-1">
                                        <p class="text-xs text-gray-500">${p.gender === 'M' ? 'Masc' : (p.gender === 'F' ? 'Fem' : 'Indet')} • ${p.age}</p>
                                        ${isCalled ? '<span class="text-[10px] font-black bg-yellow-300 text-yellow-900 px-2 py-0.5 rounded animate-pulse shadow-sm">CHAMADO</span>' : ''}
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

    // ============================
    //  COLUMN 2: Consultation Area
    // ============================
    html += `<div class="flex-1 flex flex-col h-full min-h-[500px] w-full lg:w-auto transition-all duration-300">`;

    if (activePatient) {
        const tD = activePatient.triageData || {};
        const gcs = tD.glasgow || {};
        const dn = activePatient.doctorNotes || {};

        // Inject globals for prescriptions/certificates
        if (typeof window !== 'undefined') {
            window.savedPrescriptions = activePatient.receitas || [];
            window.savedCertificates = activePatient.atestados || [];
        }

        // Build default notes from triage if fresh
        let defaultEvolution = dn.evolution || '';
        if (!defaultEvolution && tD.queixaPrincipal) {
            defaultEvolution = `[RESUMO DA TRIAGEM]\nQueixa: ${tD.queixaPrincipal || ''}\n`;
            if (tD.historico) defaultEvolution += `História: ${tD.historico}\n`;
            if (tD.comorbidades) defaultEvolution += `Comorbidades: ${tD.comorbidades}\n`;
            if (tD.alergias) defaultEvolution += `Alergias: ${tD.alergias}\n`;
            defaultEvolution += `\n[EVOLUÇÃO MÉDICA]\n`;
        }

        // Render prescriptions
        const receitasList = activePatient.receitas || [];
        const receitasHtml = receitasList.length > 0 ? receitasList.map((receita, index) => `
            <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2">
                <div class="flex items-center gap-3">
                    <span class="text-2xl bg-blue-100 p-2 rounded-lg text-blue-600">📄</span>
                    <div>
                        <div class="text-xs text-gray-400">${receita.date} às ${receita.time}</div>
                        <div class="font-bold text-sm text-gray-800 line-clamp-1">${receita.summary || 'Receita Médica'}</div>
                    </div>
                </div>
                <div class="flex gap-2">
                    <button onclick="window.printSavedPrescription(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir">🖨️</button>
                    <button onclick="window.viewPrescription(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                    <button onclick="window.editPrescription(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                    <button onclick="window.deletePrescription(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
                </div>
            </div>
        `).join('') : '<p class="text-sm text-gray-500 italic">Nenhuma receita gerada ainda.</p>';

        // Render certificates
        const atestadosList = activePatient.atestados || [];
        const atestadosHtml = atestadosList.length > 0 ? atestadosList.map((atestado, index) => `
            <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2 border-l-4 border-l-green-500">
                <div class="flex items-center gap-3">
                    <span class="text-2xl bg-green-100 p-2 rounded-lg text-green-600">📝</span>
                    <div>
                        <div class="text-xs text-gray-400">${atestado.date} às ${atestado.time}</div>
                        <div class="font-bold text-sm text-gray-800 line-clamp-1">${atestado.summary || 'Atestado Médico'}</div>
                    </div>
                </div>
                <div class="flex gap-2">
                    <button onclick="window.printSavedCertificate(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir">🖨️</button>
                    <button onclick="window.viewCertificate(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                    <button onclick="window.editCertificate(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                    <button onclick="window.deleteCertificate(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
                </div>
            </div>
        `).join('') : '<p class="text-sm text-gray-500 italic">Nenhum atestado gerado ainda.</p>';

        const prio = getPriorityClass(activePatient.priority);
        const riskStyle = riskColors[activePatient.priority] || riskColors[6];

        html += `
            <div id="doctor-form-container" class="bg-white p-4 sm:p-6 rounded-lg shadow-md flex-1 flex flex-col overflow-y-auto">
                <!-- HEADER: Patient info + Timer -->
                <div class="flex justify-between items-start border-b pb-4 mb-4">
                    <div class="flex-1">
                        <h1 class="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            ${activePatient.name}
                            <span class="text-sm text-gray-500 font-normal">#${activePatient.visitId || 'N/A'}</span>
                        </h1>
                        <div class="text-sm text-gray-500 mt-1 flex gap-3 flex-wrap">
                            <span>${activePatient.age}</span><span>•</span>
                            <span>${activePatient.gender === 'M' ? 'Masculino' : (activePatient.gender === 'F' ? 'Feminino' : 'Indeterminado')}</span><span>•</span>
                            <span>DN: ${formatBirthdateString(activePatient.birthdate)}</span><span>•</span>
                            <span class="font-bold ${riskStyle.text}">${riskStyle.label}</span>
                        </div>
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                        <div id="doctor-consultation-timer" class="bg-blue-50 text-blue-800 px-3 py-1.5 rounded font-mono font-bold text-lg border border-blue-200">00:00</div>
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
                        <div class="bg-white p-2 rounded border"><span class="block text-gray-400">Glasgow</span><b>${tD.glasgowTotal || '-'}</b></div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                            <span class="text-xs font-bold text-gray-500 block">Queixa Principal:</span>
                            <p class="text-gray-800 font-medium">${tD.queixaPrincipal || 'Não informado'}</p>
                        </div>
                        <div class="space-y-1">
                            <div class="text-xs"><span class="font-bold text-gray-500">Comorbidades:</span> <span class="ml-1 text-gray-700">${tD.comorbidades || 'Nega'}</span></div>
                            <div class="text-xs"><span class="font-bold text-red-500 flex items-center gap-1">⚠ Alergias:</span> <span class="ml-1 font-bold text-red-700">${tD.alergias || 'Nega'}</span></div>
                        </div>
                    </div>
                </div>

                <!-- SOAP NOTES -->
                <div class="space-y-3 mb-4">
                    <div>
                        <label class="text-sm font-bold text-gray-700 flex items-center gap-2 mb-1">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            Evolução (S/O)
                        </label>
                        <textarea id="doctor_evolution" class="w-full h-24 p-2 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm" placeholder="Subjetivo e Objetivo...">${defaultEvolution}</textarea>
                    </div>
                    <div>
                        <label class="text-sm font-bold text-gray-700 flex items-center gap-2 mb-1">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
                            Avaliação (A)
                        </label>
                        <textarea id="doctor_assessment" class="w-full h-16 p-2 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm" placeholder="Impressão diagnóstica...">${dn.assessment || ''}</textarea>
                    </div>
                    <div class="flex gap-3">
                        <div class="w-1/4">
                            <label class="text-sm font-bold text-gray-700 mb-1 block">CID</label>
                            <input type="text" id="doctor_cid" class="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm" value="${dn.cid || ''}" placeholder="Ex: J18.9">
                        </div>
                        <div class="flex-1">
                            <label class="text-sm font-bold text-gray-700 mb-1 block">Diagnóstico (HD)</label>
                            <input type="text" id="doctor_diagnosis" class="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm" value="${dn.diagnosis || ''}" placeholder="Hipótese diagnóstica...">
                        </div>
                    </div>
                </div>

                <!-- TABS: Receitas / Atestados / Exames / Encaminhamento -->
                <div class="bg-white border rounded shadow-sm overflow-hidden flex-1 flex flex-col mb-4">
                    <div class="bg-gray-50 border-b flex">
                        <button onclick="window.setDoctorActiveTab('prescriptions')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold bg-white text-indigo-600 border-b-2 border-indigo-600" data-tab="prescriptions">💊 Receitas</button>
                        <button onclick="window.setDoctorActiveTab('certificates')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="certificates">📝 Atestados</button>
                        <button onclick="window.setDoctorActiveTab('exams')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="exams">🔬 Exames</button>
                        <button onclick="window.setDoctorActiveTab('referral')" class="doctor-tab flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500" data-tab="referral">🔗 Encaminhamento</button>
                    </div>
                    <div class="p-4 flex-1 bg-gray-50/30 overflow-y-auto">
                        <!-- Tab: Prescriptions -->
                        <div id="doctor-tab-prescriptions" class="doctor-tab-content">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-blue-800 flex items-center gap-2">📄 Receitas</h4>
                                <button type="button" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-id="${activePatient.id}" data-nome="${activePatient.name}" data-nasc="${activePatient.birthdate}" data-peso="${activePatient.weight || ''}" data-cpf="${activePatient.cpf || ''}" data-endereco="${activePatient.address || ''}" data-gender="${activePatient.gender || ''}"
                                    onclick="window.abrirPrescricao(this)">
                                    <span>+ Nova Receita</span>
                                </button>
                            </div>
                            <div id="prescription-history-list" class="space-y-2">${receitasHtml}</div>
                        </div>
                        <!-- Tab: Certificates -->
                        <div id="doctor-tab-certificates" class="doctor-tab-content hidden">
                            <div class="flex justify-between items-center mb-3">
                                <h4 class="text-sm font-bold text-green-800 flex items-center gap-2">📝 Atestados</h4>
                                <button type="button" class="bg-green-600 hover:bg-green-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                    data-id="${activePatient.id}" data-nome="${activePatient.name}" data-nasc="${activePatient.birthdate}" data-peso="${activePatient.weight || ''}" data-cpf="${activePatient.cpf || ''}" data-endereco="${activePatient.address || ''}" data-gender="${activePatient.gender || ''}"
                                    onclick="window.openCertificate(this)">
                                    <span>+ Novo Atestado</span>
                                </button>
                            </div>
                            <div id="certificate-history-list" class="space-y-2">${atestadosHtml}</div>
                        </div>
                        <!-- Tab: Exams -->
                        <div id="doctor-tab-exams" class="doctor-tab-content hidden">
                            <div class="text-center text-gray-400 py-8">
                                <span class="text-4xl">🔬</span>
                                <p class="mt-2 font-medium">Módulo de Exames em desenvolvimento.</p>
                            </div>
                        </div>
                        <!-- Tab: Referral -->
                        <div id="doctor-tab-referral" class="doctor-tab-content hidden">
                            <div class="text-center text-gray-400 py-8">
                                <span class="text-4xl">🔗</span>
                                <p class="mt-2 font-medium">Módulo de Encaminhamento em desenvolvimento.</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- FOOTER ACTIONS -->
                <div class="mt-auto flex justify-end gap-4 pt-4 border-t">
                    <button data-action="cancel-attendance" data-id="${activePatient.id}" class="px-6 py-2 border border-gray-300 text-gray-700 font-bold rounded-lg hover:bg-gray-100 flex items-center gap-2 transition">❌ Cancelar</button>
                    <button data-action="finish-consultation" data-id="${activePatient.id}" class="px-8 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 shadow-md flex items-center gap-2 transition hover:-translate-y-0.5">✅ Finalizar Atendimento</button>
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

    // ================================
    //  RETURNS TABLE (PRESERVED)
    // ================================
    if (returning.length > 0) {
        html += `
            <div class="mt-6 bg-white p-4 rounded-lg shadow-md">
                <h3 class="text-xl font-semibold mb-2 border-b pb-2">Aguardando Retorno (${returning.length})</h3>
                <div class="overflow-x-auto"><table class="w-full text-sm"><thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th class="p-2">Cód.</th><th class="p-2">Nome</th><th class="p-2">Tipo</th><th class="p-2">Idade</th><th class="p-2">Origem</th><th class="p-2">Status</th><th class="p-2">Ações</th></tr></thead><tbody>`;
        html += returning.map(p => {
            const statusText = p.status === 'chamado-retorno' ? 'CHAMADO' : 'AGUARDANDO';
            const statusClass = p.status === 'chamado-retorno' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100';
            let actionsHtml;
            if (p.status === 'chamado-retorno') {
                actionsHtml = `<button data-action="recall-doctor" data-id="${p.id}" class="bg-blue-500 text-white py-1 px-2 text-xs rounded">Chamar Novamente</button> <button data-action="cancel-call-doctor" data-id="${p.id}" class="bg-yellow-500 text-white py-1 px-2 text-xs rounded">Cancelar</button> <button data-action="start-consultation" data-id="${p.id}" class="bg-green-500 text-white py-1 px-2 text-xs rounded">Atender</button>`;
            } else {
                actionsHtml = `<button data-action="call-patient" data-id="${p.id}" class="bg-red-500 text-white py-1 px-2 text-xs rounded">Chamar</button>`;
            }
            return `<tr class="bg-white border-b hover:bg-gray-50"><td class="p-2">${p.visitId || '-'}</td><td class="p-2">${p.name}</td><td class="p-2 text-center font-bold">${p.isPriority ? 'P' : 'C'}</td><td class="p-2">${p.age}</td><td class="p-2">${p.returnOrigin || 'Recepção'}</td><td class="p-2"><span class="px-2 py-1 text-xs rounded-full ${statusClass}">${statusText}</span></td><td class="p-2"><div class="flex flex-wrap gap-1">${actionsHtml} <button data-action="no-show-doctor" data-id="${p.id}" class="bg-gray-400 text-white py-1 px-2 text-xs rounded">Não Comp.</button></div></td></tr>`;
        }).join('');
        html += `</tbody></table></div></div>`;
    }

    return html;
};
