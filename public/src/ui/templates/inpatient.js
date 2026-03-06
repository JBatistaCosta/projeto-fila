import { formatTimestamp } from '../../utils/helpers.js';

export const inpatient = (patients, userUid, state) => {
    // We expect state.activeInpatients to contain the current admissions
    const admissions = state.activeInpatients || [];

    // We also need the waitlist (status === 'aguardando-internamento')
    const waitlist = patients.filter(p => p.status === 'aguardando-internamento');

    const TOTAL_BEDS = 20;
    const beds = Array.from({ length: TOTAL_BEDS }, (_, i) => {
        const bedNumber = String(i + 1).padStart(2, '0');
        const admission = admissions.find(a => a.bed === bedNumber);

        let status = 'livre'; // livre, ocupado, higienizacao, sujo
        if (admission) {
            status = 'ocupado';
        } else if (state.config && state.config.dirtyBeds && state.config.dirtyBeds.includes(bedNumber)) {
            status = 'sujo';
        } else if (state.config && state.config.cleaningBeds && state.config.cleaningBeds.includes(bedNumber)) {
            status = 'higienizacao';
        }

        return {
            id: bedNumber,
            label: `Leito ${bedNumber}`,
            status,
            admission
        };
    });

    const getStatusStyles = (status) => {
        if (status === 'livre') return 'border-emerald-200 bg-emerald-50 hover:border-emerald-400';
        if (status === 'ocupado') return 'border-blue-300 bg-blue-50';
        if (status === 'higienizacao') return 'border-yellow-300 bg-yellow-50';
        if (status === 'sujo') return 'border-amber-700/50 bg-amber-900/10';
        return 'border-gray-200 bg-gray-50';
    };

    const getStatusBadge = (status) => {
        if (status === 'livre') return '<span class="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded">Livre</span>';
        if (status === 'ocupado') return '<span class="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-100 px-2 py-0.5 rounded">Ocupado</span>';
        if (status === 'higienizacao') return '<span class="text-[10px] font-bold uppercase tracking-wider text-yellow-700 bg-yellow-200 px-2 py-0.5 rounded animate-pulse">Limpando</span>';
        if (status === 'sujo') return '<span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-200 px-2 py-0.5 rounded text-center">Aguardando<br>Limpeza</span>';
        return '';
    };

    const renderBed = (bed) => {
        let contentHtml = '';

        if (bed.status === 'ocupado' && bed.admission) {
            const adm = bed.admission;
            let timeStr = '--';
            if (adm.admissionDate?.seconds) {
                const diffMins = Math.floor((Date.now() - (adm.admissionDate.seconds * 1000)) / 60000);
                const hours = Math.floor(diffMins / 60);
                const days = Math.floor(hours / 24);
                if (days > 0) timeStr = `${days}d ${hours % 24}h`;
                else timeStr = `${hours}h ${diffMins % 60}m`;
            }

            contentHtml = `
                 <div class="mt-2 p-2 bg-white rounded border shadow-sm cursor-grab active:cursor-grabbing border-blue-200 hover:shadow-md transition"
                      draggable="true" 
                      ondragstart="event.dataTransfer.setData('text/plain', '${adm.id}'); event.dataTransfer.effectAllowed='move'; this.style.opacity='0.5';"
                      ondragend="this.style.opacity='1';">
                     <p class="font-bold text-slate-800 text-sm truncate" title="${adm.patientName}">${adm.patientName}</p>
                     <div class="text-[10px] text-slate-500 mt-1 flex justify-between items-center">
                        <span class="font-semibold text-blue-600 flex items-center gap-1">⌚ ${timeStr}</span>
                        <span class="truncate max-w-[80px]" title="${adm.doctorName || ''}">Dr(a). ${adm.doctorName ? adm.doctorName.split(' ')[0] : '-'}</span>
                     </div>
                     <div class="mt-2 pt-2 border-t border-slate-100 flex gap-1 justify-end">
                         <button onclick="window.openDischargeModal('${adm.id}')" class="text-[10px] px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded" title="Dar Alta / Transferência">ALTA</button>
                     </div>
                 </div>
             `;
        } else if (bed.status === 'livre') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-50">
                    <span class="text-3xl">🛏️</span>
                    <span class="text-xs font-bold text-emerald-600 mt-1">Disponível</span>
                </div>
            `;
        } else if (bed.status === 'higienizacao') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-70">
                    <span class="text-3xl">🧼</span>
                    <span class="text-xs font-bold text-yellow-700 mt-1 uppercase tracking-wider">Equipe no Local</span>
                </div>
            `;
        } else if (bed.status === 'sujo') {
            contentHtml = `
                <div class="mt-4 flex flex-col items-center justify-center opacity-90">
                    <span class="text-3xl mb-1">🧹</span>
                    <span class="text-xs font-bold text-amber-800 mt-1 uppercase">Sujo</span>
                     <button onclick="window.startBedCleaning('${bed.id}')" class="mt-3 text-[10px] px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg shadow-sm transition">INICIAR LIMPEZA</button>
                </div>
            `;
        }

        return `
            <div class="border-2 rounded-xl p-3 flex flex-col transition-all duration-200 ${getStatusStyles(bed.status)}"
                 ondragover="event.preventDefault(); this.classList.add('border-indigo-400', 'bg-indigo-50')"
                 ondragleave="this.classList.remove('border-indigo-400', 'bg-indigo-50')"
                 ondrop="event.preventDefault(); this.classList.remove('border-indigo-400', 'bg-indigo-50'); window.inpatientDropBed(event, '${bed.id}');">
                <div class="flex justify-between items-start">
                    <h3 class="font-black text-slate-700">${bed.label}</h3>
                    ${getStatusBadge(bed.status)}
                </div>
                <div class="flex-1">
                    ${contentHtml}
                </div>
            </div>
        `;
    };

    let waitlistHtml = '';
    if (waitlist.length > 0) {
        waitlistHtml = `
            <div class="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl shadow-sm">
                <h3 class="text-red-800 font-bold flex items-center gap-2 mb-2">
                    <span>🚨</span> Pacientes Aguardando Vaga de Internamento (${waitlist.length})
                </h3>
                <div class="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                    ${waitlist.map(w => `
                        <div class="min-w-[200px] bg-white border border-red-200 p-2 rounded-lg shadow-sm">
                            <p class="font-bold text-slate-800 text-sm truncate">${w.name}</p>
                            <p class="text-xs text-slate-500 mt-1">Chegada: ${formatTimestamp(w.receptionTimestamp)}</p>
                            <button onclick="window.openAdmissionModal('${w.id}')" class="mt-2 w-full text-xs font-bold bg-red-100 hover:bg-red-200 text-red-700 py-1.5 rounded transition">
                                Internar
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    // Modal Admision form template logic (injected via main.js or separate modal script, but we define the DOM here)
    // We will place it in body dynamically or hidden here.
    const admissionModalHtml = `
        <div id="inpatient-admission-modal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 flex flex-col overflow-hidden animate-fade-in-up">
                <div class="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h2 class="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <span class="text-indigo-600">📥</span> Admissão de Paciente
                    </h2>
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600">
                        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
                <div class="p-5 overflow-y-auto">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Paciente</label>
                            <select id="adm-patient-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                                <option value="">-- Selecione o Paciente --</option>
                                ${waitlist.map(w => `<option value="${w.id}">${w.name} (CPF: ${w.cpf || 'SD'})</option>`).join('')}
                            </select>
                            <p class="text-[10px] text-slate-500 mt-1 italic">Vêm da fila "Aguardando Vaga".</p>
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Leito</label>
                                <select id="adm-bed-id" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                                    <option value="">-- N/A --</option>
                                    ${beds.filter(b => b.status === 'livre').map(b => `<option value="${b.id}">${b.label}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Tipo da Internação</label>
                                <select id="adm-type" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                                    <option value="Clinico">Médica / Clínica</option>
                                    <option value="Cirurgico">Cirúrgica</option>
                                    <option value="Pediatrico">Pediátrica</option>
                                    <option value="Obstetrico">Obstétrica</option>
                                </select>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">Médico Responsável</label>
                                <input type="text" id="adm-doctor" value="${state.userTitle || ''}${state.userDisplayName || ''}" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500">
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-1">CID Admissão</label>
                                <input type="text" id="adm-cid" placeholder="Ex: J18.9" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 uppercase">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                    <button onclick="document.getElementById('inpatient-admission-modal').classList.add('hidden')" class="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-bold hover:bg-slate-100 transition">Cancelar</button>
                    <button data-action="inpatient-admit" class="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm transition">Finalizar Admissão</button>
                </div>
            </div>
        </div>
    `;


    return `
        <div class="h-full flex flex-col bg-slate-50">
            <div class="p-4 lg:p-6 border-b bg-white flex justify-between items-center shadow-sm shrink-0">
                <h1 class="text-2xl font-black text-slate-800 flex items-center gap-3">
                    <span class="p-2 bg-cyan-100 text-cyan-600 rounded-xl">🛏️</span>
                    Gestão de Leitos
                </h1>
                <div class="flex items-center gap-3">
                    <div class="bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200">
                        Ocupação: ${admissions.length} / ${TOTAL_BEDS} ( ${Math.round((admissions.length / TOTAL_BEDS) * 100)}% )
                    </div>
                    <button onclick="window.openAdmissionModal()" class="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2 px-6 rounded-xl shadow-md transition flex items-center gap-2 border border-cyan-800/10">
                        <span class="text-lg">+</span> Admissão
                    </button>
                </div>
            </div>
            <div class="p-4 lg:p-6 flex-1 overflow-y-auto">
                ${waitlistHtml}
                
                <h2 class="text-lg font-bold text-slate-700 mb-4 flex items-center gap-2">
                    <svg class="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path></svg>
                    Mapa da Ala de Internação
                </h2>
                
                <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 select-none xl:grid-cols-5 gap-4">
                    ${beds.map(renderBed).join('')}
                </div>
            </div>

            ${admissionModalHtml}
        </div>
    `;
};
