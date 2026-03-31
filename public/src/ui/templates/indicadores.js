import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
} from '../../utils/helpers.js';

export const monitoring = (patients, uid, attendedToday = []) => {
    const sorter = (a, b) => {
        const riskDifference = (a.priority || 99) - (b.priority || 99);
        if (riskDifference !== 0) return riskDifference;
        const priorityA = a.isPriority ? 1 : 0;
        const priorityB = b.isPriority ? 1 : 0;
        const legalPriorityDifference = priorityB - priorityA;
        if (legalPriorityDifference !== 0) return legalPriorityDifference;
        return (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0);
    };
    const waiting   = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter);
    const returning = patients.filter(p => p.status === 'aguardando-retorno' || p.status === 'chamado-retorno').sort(sorter);
    const inService = patients.filter(p =>
        p.status === 'em-atendimento' || p.status === 'em-retorno' ||
        p.status === 'em-triagem' || p.status === 'chamado-medico' ||
        p.status === 'chamado-triagem' || p.status === 'em-enfermaria' ||
        p.status === 'aguardando-internamento'
    ).sort(sorter);

    return `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div>
                <h2 class="text-2xl font-bold text-gray-800 flex items-center">
                    <span class="bg-blue-600 w-2 h-8 mr-3 rounded-full"></span> 
                    Acompanhamento do Dia
                </h2>
                <p class="text-sm text-gray-500 ml-5">Fluxo operacional de pacientes</p>
            </div>
            
            <div class="relative w-full md:w-96">
                <span class="absolute inset-y-0 left-0 flex items-center pl-3">
                    <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                </span>
                <input 
                    type="text" 
                    id="searchPatient" 
                    placeholder="Nome, prontuário ou código..." 
                    class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm transition-all shadow-sm"
                >
            </div>
        </div>

<div class="flex flex-col gap-8">
    <div class="bg-white rounded-xl shadow-lg border-t-4 border-blue-500 overflow-hidden">
        <div class="p-4 bg-blue-50 border-b border-blue-100 flex justify-between items-center">
            <h3 class="text-lg font-bold text-blue-800 uppercase tracking-wider">Aguardando Atendimento</h3>
            <span class="bg-blue-500 text-white px-3 py-1 rounded-full text-xs font-bold">${waiting.length} Pacientes</span>
        </div>
        <div class="overflow-x-auto text-left">
            <table class="w-full text-sm">
                <thead class="bg-gray-50 text-gray-600 uppercase text-xs font-semibold">
                    <tr>
                        <th class="px-6 py-3">Cód / Prontuário</th>
                        <th class="px-6 py-3">Nome do Paciente</th>
                        <th class="px-6 py-3">Nascimento (Idade)</th>
                        <th class="px-6 py-3 text-center">Classificação</th>
                        <th class="px-6 py-3 text-center">Tipo</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                    ${waiting.length > 0 ? waiting.map(p => {
        const prio = getPriorityClass(p.priority);
        return `
                                <tr class="hover:bg-blue-50/30 transition-colors">
                                    <td class="px-6 py-4 font-mono text-xs">
                                        <div class="text-blue-600 font-bold">#${p.visitId || '-'}</div>
                                        <div class="text-gray-400 text-[10px]">Pront: ${p.prontuario || '-'}</div>
                                    </td>
                                    <td class="px-6 py-4 font-semibold text-gray-800 uppercase">${p.name}</td>
                                    <td class="px-6 py-4 text-gray-500 whitespace-nowrap">
                                        ${formatBirthdateString(p.birthdate)} 
                                        <span class="text-gray-400 ml-1 font-medium">(${p.age})</span>
                                    </td>
                                    <td class="px-6 py-4 text-center">
                                        <span class="inline-block w-24 px-2 py-1 rounded text-[10px] font-black uppercase ${prio.bgc} ${prio.textc} shadow-sm border border-black/5">
                                            ${prio.text}
                                        </span>
                                    </td>
                                    <td class="px-6 py-4 text-center">
                                        <span class="text-lg ${p.isPriority ? 'text-orange-500' : 'text-gray-300'}" title="${p.isPriority ? 'Prioritário' : 'Normal'}">
                                            ${p.isPriority ? 'P' : 'C'}
                                        </span>
                                    </td>
                                </tr>`
    }).join('') : '<tr><td colspan="5" class="text-center py-12 text-gray-400 italic bg-gray-50/50">Nenhum registro encontrado.</td></tr>'}
                </tbody>
            </table>
        </div>
    </div>

    ${returning.length > 0 ? `
    <div class="bg-white rounded-xl shadow-lg border-t-4 border-purple-500 overflow-hidden">
        <div class="p-4 bg-purple-50 border-b border-purple-100 flex justify-between items-center">
            <h3 class="text-lg font-bold text-purple-800 uppercase tracking-wider">🔄 Aguardando Retorno Médico</h3>
            <span class="bg-purple-600 text-white px-3 py-1 rounded-full text-xs font-bold">${returning.length} Pacientes</span>
        </div>
        <div class="overflow-x-auto text-left">
            <table class="w-full text-sm">
                <thead class="bg-gray-50 text-gray-600 uppercase text-xs font-semibold">
                    <tr>
                        <th class="px-6 py-3">Nome do Paciente</th>
                        <th class="px-6 py-3">Nascimento (Idade)</th>
                        <th class="px-6 py-3 text-center">Classificação</th>
                        <th class="px-6 py-3">Origem</th>
                        <th class="px-6 py-3 text-center">Status</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                    ${returning.map(p => {
                        const prio = getPriorityClass(p.priority);
                        const isCalled = p.status === 'chamado-retorno';
                        return `
                        <tr class="hover:bg-purple-50/30 transition-colors ${isCalled ? 'bg-yellow-50' : ''}">
                            <td class="px-6 py-4 font-semibold text-gray-800 uppercase">${p.name}</td>
                            <td class="px-6 py-4 text-gray-500 whitespace-nowrap">
                                ${formatBirthdateString(p.birthdate)}
                                <span class="text-gray-400 ml-1 font-medium">(${p.age})</span>
                            </td>
                            <td class="px-6 py-4 text-center">
                                <span class="inline-block w-24 px-2 py-1 rounded text-[10px] font-black uppercase ${prio.bgc} ${prio.textc} shadow-sm border border-black/5">
                                    ${prio.text}
                                </span>
                            </td>
                            <td class="px-6 py-4 text-xs text-gray-600">
                                <span class="bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-bold">${p.returnOrigin || 'Enfermaria'}</span>
                            </td>
                            <td class="px-6 py-4 text-center">
                                ${isCalled
                                    ? '<span class="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-[10px] font-bold animate-pulse">CHAMADO</span>'
                                    : '<span class="px-2 py-1 bg-purple-100 text-purple-700 rounded text-[10px] font-bold">AGUARDANDO</span>'
                                }
                            </td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>
    </div>` : ''}

    <div class="bg-white rounded-xl shadow-lg border-t-4 border-green-500 overflow-hidden">
        <div class="p-4 bg-green-50 border-b border-green-100 flex justify-between items-center">
            <h3 class="text-lg font-bold text-green-800 uppercase tracking-wider">Atendimentos Concluídos</h3>
            <span class="bg-green-600 text-white px-3 py-1 rounded-full text-xs font-bold">${attendedToday.length} Finalizados</span>
        </div>
        <div class="overflow-x-auto text-left">
            <table class="w-full text-sm">
                <thead class="bg-gray-50 text-gray-600 uppercase text-xs font-semibold">
                    <tr>
                        <th class="px-6 py-3">Paciente / Identificação</th>
                        <th class="px-6 py-3 text-center">Risco</th>
                        <th class="px-6 py-3 text-center">Fluxo Temporal</th>
                        <th class="px-6 py-3">Status Final</th>
                        <th class="px-6 py-3 text-center">RX</th>
                        <th class="px-6 py-3 text-right">Ações</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                    ${Array.isArray(attendedToday) && attendedToday.length > 0
            ? attendedToday.map(p => {
                const prio = getPriorityClass(p.priority);
                return `
                                <tr class="hover:bg-green-50/30 transition-colors">
                                    <td class="px-6 py-4">
                                        <div class="font-bold text-gray-800 uppercase">${p.name}</div>
                                        <div class="text-[11px] text-gray-500 font-medium">
                                            ${formatBirthdateString(p.birthdate)} 
                                            <span class="text-gray-400 italic">(${p.age})</span>
                                        </div>
                                    </td>
                                    <td class="px-6 py-4 text-center">
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${prio.bgc} ${prio.textc}">
                                            ${prio.text}
                                        </span>
                                    </td>
                                    <td class="px-6 py-4 text-center">
                                        <div class="text-[10px] text-gray-400 italic">Entrada: ${formatTimestamp(p.receptionTimestamp)}</div>
                                        <div class="text-[11px] text-green-600 font-bold">Saída: ${formatTimestamp(p.finishTimestamp)}</div>
                                    </td>
                                    <td class="px-6 py-4">
                                        <span class="text-[10px] font-bold px-2 py-1 bg-gray-100 rounded text-gray-500 uppercase tracking-tighter">${getFinalStatusText(p.status)}</span>
                                    </td>
                                    
                                    <td class="px-6 py-4">
                                        <i class="fas fa-radiation" 
                                        style="cursor:pointer; color:#e67e22; font-size:1.2rem;"
                                        onclick="abrirPesquisaDrive('${p.name.replace(/'/g, "\\'")}')">
                                        </i>
                                    </td>
                                
                                    <td class="px-6 py-4 text-right">
                                        <button data-action="delete-patient" data-collection="history" data-id="${p.id}" class="text-gray-300 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-all shadow-sm border border-transparent hover:border-red-100">
                                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </td>
                                </tr>`
            }).join('') : '<tr><td colspan="5" class="text-center py-12 text-gray-400 italic bg-gray-50/50">Nenhum atendimento finalizado hoje.</td></tr>'}
                </tbody>
            </table>
        </div>
    </div>
</div>
`;
};

export const indicadores = () => {
    return `
                <h2 class="text-2xl font-semibold mb-4 text-gray-700">Indicadores - Atendimentos por Triagem</h2>
                <div class="bg-white p-6 rounded-lg shadow-md mb-6">
                    <div class="flex flex-wrap gap-4 items-end">
                        <div>
                            <label for="indicador-date" class="block text-sm font-medium text-gray-700">Pesquisar por Data</label>
                            <input type="date" id="indicador-date" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                        </div>
                        <div>
                            <label for="indicador-month" class="block text-sm font-medium text-gray-700">Pesquisar por Mês</label>
                            <input type="month" id="indicador-month" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                        </div>
                        <button data-action="search-indicadores" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Pesquisar</button>
                    </div>
                </div>
                <div id="indicadores-results-container" class="bg-white p-6 rounded-lg shadow-md overflow-x-auto">
                    <p class="text-gray-500">Selecione uma data ou mês e clique em "Pesquisar".</p>
                </div>
                `;
};
