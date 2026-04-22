// src/ui/templates/queueTable.js
// Shared queue table renderer for doctor and triage views

import { formatTimestamp, getPriorityClass } from '../../utils/helpers.js';

const ITEMS_PER_PAGE = 15;

const riskColors = {
    1: { bg: 'bg-red-100', border: 'border-red-500', text: 'text-red-700', label: 'EMERGÊNCIA', ring: 'ring-red-400' },
    2: { bg: 'bg-orange-100', border: 'border-orange-500', text: 'text-orange-700', label: 'M. URGENTE', ring: 'ring-orange-400' },
    3: { bg: 'bg-yellow-100', border: 'border-yellow-500', text: 'text-yellow-700', label: 'URGENTE', ring: 'ring-yellow-400' },
    4: { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-700', label: 'P. URGENTE', ring: 'ring-green-400' },
    5: { bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-700', label: 'NÃO URG.', ring: 'ring-blue-400' },
    6: { bg: 'bg-gray-100', border: 'border-gray-400', text: 'text-gray-600', label: 'ELETIVO', ring: 'ring-gray-300' }
};

function formatDate(ts) {
    if (!ts || !ts.seconds) return '--/--';
    return new Date(ts.seconds * 1000).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
}

function formatTime(ts) {
    if (!ts || !ts.seconds) return '--:--';
    return new Date(ts.seconds * 1000).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
}

function formatWait(fromTs) {
    if (!fromTs || !fromTs.seconds) return '-';
    const diffMs = Date.now() - (fromTs.seconds * 1000);
    if (diffMs < 0) return '<span data-wait-from="' + fromTs.seconds + '">0min</span>';
    const mins = Math.floor(diffMs / 60000);
    const label = mins < 60 ? `${mins}min` : `${Math.floor(mins / 60)}h${mins % 60}m`;
    return `<span data-wait-from="${fromTs.seconds}">${label}</span>`;
}

function renderPagination(totalItems, pageId) {
    const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
    if (totalPages <= 1) return '';
    return `
        <div class="flex items-center justify-between px-3 py-2 border-t bg-gray-50 text-xs text-gray-500">
            <span>Pág. <span id="${pageId}-current">1</span> de ${totalPages} (${totalItems} pacientes)</span>
            <div class="flex gap-1">
                <button onclick="window.queuePageNav('${pageId}', -1, ${totalPages})" class="px-2 py-1 bg-white border rounded hover:bg-gray-100 disabled:opacity-50" id="${pageId}-prev" disabled>◀</button>
                <button onclick="window.queuePageNav('${pageId}', 1, ${totalPages})" class="px-2 py-1 bg-white border rounded hover:bg-gray-100" id="${pageId}-next">▶</button>
            </div>
        </div>`;
}

/**
 * Renders a queue table row for a patient
 */
function renderQueueRow(p, queueType, extraCols = '', canEdit = true) {
    const style = riskColors[p.priority] || riskColors[6];
    const admDate = formatDate(p.receptionTimestamp);
    const admTime = formatTime(p.receptionTimestamp);
    const triageTime = formatTime(p.triageTimestamp);
    const waitTime = queueType === 'doctor'
        ? formatWait(p.triageTimestamp || p.receptionTimestamp)
        : formatWait(p.receptionTimestamp);
    const typeLabel = p.isPriority ? 'P' : 'C';
    const typeClass = p.isPriority ? 'bg-red-100 text-red-700 font-black' : 'bg-gray-100 text-gray-600';

    // (i) tooltip data
    const qp = (p.triageData?.queixaPrincipal || p.queixaPrincipal || '').substring(0, 100);
    const hist = (p.triageData?.historico || p.historico || '').substring(0, 100);

    // Status indicators
    const isCalled = p.status?.startsWith('chamado-');
    const isAttending = p.status === 'em-atendimento' || p.status === 'em-triagem' || p.status === 'em-retorno';

    // Row highlight
    let rowClass = 'bg-white hover:bg-gray-50';
    if (isAttending) rowClass = 'bg-green-50 ring-1 ring-green-300';
    else if (isCalled) rowClass = 'bg-yellow-50 ring-1 ring-yellow-300';

    // Action buttons based on status and queue type
    // Ordem padrão: CHAMAR → CHAMAR NOVAMENTE (pós-chamada) → ATENDER → CANCELAR → NÃO COMPARECEU → EXCLUIR
    const btnDelete = `<button data-action="delete-patient" data-id="${p.id}" title="Excluir da fila" class="py-1.5 px-2.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 text-sm min-h-[32px]">🗑</button>`;

    let actionsHtml = '';
    if (queueType === 'triage') {
        if (isAttending) {
            actionsHtml = `
                <span class="text-green-600 font-bold text-sm whitespace-nowrap animate-pulse">▶ EM TRIAGEM</span>
                <button data-action="cancel-attendance" data-id="${p.id}" title="Cancelar" class="ml-1 text-red-500 hover:text-red-700 text-sm py-1.5 px-2.5 bg-red-50 rounded-lg min-h-[32px]">↩ Cancelar</button>`;
        } else if (isCalled) {
            actionsHtml = `
                <button data-action="recall-triage" data-id="${p.id}" title="Chamar Novamente" class="py-1.5 px-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm min-h-[32px]">🔊 Chamar Nov.</button>
                <button data-action="start-triage" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="cancel-call-triage" data-id="${p.id}" title="Cancelar Chamada" class="py-1.5 px-2.5 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 text-sm min-h-[32px]">↩</button>
                <button data-action="no-show-triage" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        } else {
            actionsHtml = `
                <button data-action="call-for-triage" data-id="${p.id}" title="Chamar" class="py-1.5 px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-bold min-h-[32px]">🔊 Chamar</button>
                <button data-action="start-triage" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="no-show-triage" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        }
    } else if (queueType === 'reclassify-triage') {
        // Awaiting-doctor patients shown in triage panel for reclassification
        actionsHtml = `
            <button data-action="reclassify-triage" data-id="${p.id}"
                class="py-1.5 px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-bold min-h-[32px] flex items-center gap-1 whitespace-nowrap">
                ↻ Reclassificar
            </button>
            <button onclick="window.openPatientChart('${p.id}')"
                class="py-1.5 px-2.5 bg-violet-50 text-violet-700 border border-violet-200 rounded-lg hover:bg-violet-100 text-sm font-bold min-h-[32px] whitespace-nowrap"
                title="Ver Prontuário / Linha do Tempo">
                🕐 Prontuário
            </button>`;
    } else if (queueType === 'return') {
        if (isAttending) {
            actionsHtml = `
                <span class="text-green-600 font-bold text-sm whitespace-nowrap animate-pulse">▶ ATEND.</span>
                <button data-action="cancel-attendance" data-id="${p.id}" title="Cancelar Atendimento" class="ml-1 text-red-500 hover:text-red-700 text-sm py-1.5 px-2.5 bg-red-50 rounded-lg min-h-[32px]">↩ Cancelar</button>`;
        } else if (isCalled) {
            actionsHtml = `
                <button data-action="recall-doctor" data-id="${p.id}" title="Chamar Novamente" class="py-1.5 px-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm min-h-[32px]">🔊 Chamar Nov.</button>
                <button data-action="start-consultation" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="cancel-call-doctor" data-id="${p.id}" title="Cancelar Chamada" class="py-1.5 px-2.5 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 text-sm min-h-[32px]">↩</button>
                <button data-action="no-show-doctor" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        } else {
            actionsHtml = `
                <button data-action="call-patient" data-id="${p.id}" title="Chamar" class="py-1.5 px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-bold min-h-[32px]">🔊 Chamar</button>
                <button data-action="start-consultation" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="no-show-doctor" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        }
    } else {
        // doctor queue
        if (isAttending) {
            actionsHtml = `
                <span class="text-green-600 font-bold text-sm whitespace-nowrap animate-pulse">▶ ATEND.</span>
                <button data-action="cancel-attendance" data-id="${p.id}" title="Cancelar Atendimento" class="ml-1 text-red-500 hover:text-red-700 text-sm py-1.5 px-2.5 bg-red-50 rounded-lg min-h-[32px]">↩ Cancelar</button>`;
        } else if (isCalled) {
            actionsHtml = `
                <button data-action="recall-doctor" data-id="${p.id}" title="Chamar Novamente" class="py-1.5 px-2.5 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 text-sm min-h-[32px]">🔊 Chamar Nov.</button>
                <button data-action="start-consultation" data-id="${p.id}" title="Atender" class="py-1.5 px-3 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="cancel-call-doctor" data-id="${p.id}" title="Cancelar Chamada" class="py-1.5 px-2.5 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 text-sm min-h-[32px]">↩</button>
                <button data-action="no-show-doctor" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        } else {
            actionsHtml = `
                <button data-action="call-patient" data-id="${p.id}" title="Chamar" class="py-1.5 px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-bold min-h-[32px]">🔊 Chamar</button>
                <button data-action="start-consultation" data-id="${p.id}" title="Atender" class="py-1.5 px-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-bold min-h-[32px]">▶ Atender</button>
                <button data-action="no-show-doctor" data-id="${p.id}" title="Não Compareceu" class="py-1.5 px-2.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 text-sm min-h-[32px]">🚫</button>
                ${btnDelete}`;
        }
    }

    return `
        <tr class="${rowClass} border-b transition-colors text-sm">
            <td class="px-2 py-2 text-center text-[10px] text-gray-400 whitespace-nowrap">${admDate}</td>
            <td class="px-2 py-2 text-center text-xs text-gray-600 whitespace-nowrap">${admTime}</td>
            <td class="px-2 py-2 text-center text-xs text-gray-600 whitespace-nowrap">${triageTime}</td>
            <td class="px-2 py-2 text-center text-xs font-bold text-blue-700 whitespace-nowrap">${waitTime}</td>
            <td class="px-2 py-2 text-center">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text} whitespace-nowrap">${style.label}</span>
            </td>
            <td class="px-2 py-2 font-bold text-gray-800 max-w-[200px]">
                <div class="flex items-center gap-1 min-w-0">
                    <button data-action="print-sheet-pro" data-id="${p.id}" title="Imprimir Ficha de Atendimento"
                        class="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded text-violet-600 hover:bg-violet-100 transition">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                            <path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd"/>
                        </svg>
                    </button>
                    <span class="truncate">${p.name}${isCalled ? ' <span class="text-[9px] font-black bg-yellow-300 text-yellow-900 px-1 py-0.5 rounded animate-pulse ml-1">CHAMADO</span>' : ''}</span>
                </div>
            </td>
            <td class="px-1 py-2 text-center"><span class="text-[11px] font-bold px-1.5 py-0.5 rounded ${typeClass}">${typeLabel}</span></td>
            <td class="px-2 py-2 text-xs text-gray-600 whitespace-nowrap">${p.age || '-'}</td>${extraCols}
            <td class="px-1 py-2 text-center">
                <div class="flex items-center justify-center gap-1">
                    <div class="relative group inline-block">
                        <button class="p-1 bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 text-xs font-bold w-6 h-6 flex items-center justify-center" title="Info Triagem">i</button>
                        <div class="absolute z-50 hidden group-hover:block right-full bottom-0 mr-2 w-64 bg-gray-900 text-white text-xs rounded-lg shadow-xl p-3 pointer-events-none">
                            <div class="mb-1"><span class="text-yellow-300 font-bold">QP:</span> ${qp || 'Não informado'}</div>
                            <div><span class="text-blue-300 font-bold">Hist:</span> ${hist || 'Não informado'}</div>
                            <div class="absolute left-full bottom-2 w-0 h-0 border-t-4 border-b-4 border-l-4 border-transparent border-l-gray-900"></div>
                        </div>
                    </div>
                    <button data-action="print-ficha" data-id="${p.id}" class="p-1 bg-gray-50 text-gray-600 rounded-full hover:bg-gray-200 border border-gray-200 text-xs font-bold w-6 h-6 flex items-center justify-center transition" title="Imprimir Ficha de Atendimento">📄</button>
                </div>
            </td>
            <td class="px-2 py-2">
                <div class="flex gap-1 items-center justify-end flex-wrap">${actionsHtml}</div>
            </td>
        </tr>`;
}

const HEADER_COLS = `
    <th class="px-2 py-2 whitespace-nowrap">Data</th>
    <th class="px-2 py-2 whitespace-nowrap">Admissão</th>
    <th class="px-2 py-2 whitespace-nowrap">Triagem</th>
    <th class="px-2 py-2 whitespace-nowrap">Espera</th>
    <th class="px-2 py-2 text-center whitespace-nowrap">Risco</th>
    <th class="px-2 py-2">Paciente</th>
    <th class="px-1 py-2 text-center">Tipo</th>
    <th class="px-2 py-2">Idade</th>`;

/**
 * Renders a full queue table with pagination
 */
export function renderQueueTable(patients, queueType, title, titleColor = 'bg-blue-50', canEdit = true) {
    if (patients.length === 0) {
        return `<p class="text-center text-gray-400 py-6 italic">Nenhum paciente na fila.</p>`;
    }

    const pageId = `queue-${queueType}`;
    const pages = Math.ceil(patients.length / ITEMS_PER_PAGE);

    const rows = patients.map((p, i) => {
        const pageIdx = Math.floor(i / ITEMS_PER_PAGE);
        const hidden = pageIdx > 0 ? 'style="display:none"' : '';
        return `<tr data-queue-page="${pageId}" data-page="${pageIdx}" ${hidden}>${renderQueueRow(p, queueType).replace(/^<tr[^>]*>/, '').replace(/<\/tr>$/, '')}</tr>`;
    }).join('');

    // Re-wrap: renderQueueRow returns full <tr>...</tr>, we need to extract inner content
    // Actually simpler to just use renderQueueRow and add page attributes via wrapping
    const rowsHtml = patients.map((p, i) => {
        const pageIdx = Math.floor(i / ITEMS_PER_PAGE);
        const hidden = pageIdx > 0 ? ' style="display:none"' : '';
        const row = renderQueueRow(p, queueType, '', canEdit);
        // Inject page data attributes into the <tr>
        return row.replace('<tr class="', `<tr data-queue-page="${pageId}" data-page="${pageIdx}"${hidden} class="`);
    }).join('');

    return `
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="text-[10px] uppercase text-gray-500 ${titleColor} border-b">
                    <tr>
                        ${HEADER_COLS}
                        <th class="px-1 py-2 text-center">Info</th>
                        <th class="px-2 py-2 text-right">Ações</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
        ${renderPagination(patients.length, pageId)}`;
}

/**
 * Renders a return section (header + table) to be embedded inside the queue box
 */
export function renderReturnTable(patients) {
    if (patients.length === 0) return '';

    const pageId = 'queue-return';

    const rowsHtml = patients.map((p, i) => {
        const pageIdx = Math.floor(i / ITEMS_PER_PAGE);
        const hidden = pageIdx > 0 ? ' style="display:none"' : '';
        const origem = p.returnOrigin || p.calledByRoom || 'Recepção';
        const extraCols = `\n            <td class="px-2 py-2 text-xs text-gray-600 whitespace-nowrap"><span class="bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded text-[10px] font-bold">${origem}</span></td>`;
        const row = renderQueueRow(p, 'return', extraCols);
        return row.replace('<tr class="', `<tr data-queue-page="${pageId}" data-page="${pageIdx}"${hidden} class="`);
    }).join('');

    return `
        <div class="border-t-2 border-purple-200 mt-1">
            <div class="px-3 py-2 bg-purple-50 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                <span class="text-[10px] font-bold text-purple-800 uppercase">Retornos (${patients.length})</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead class="text-[10px] uppercase text-gray-500 bg-purple-50/50 border-b">
                        <tr>
                            ${HEADER_COLS}
                            <th class="px-2 py-2">Origem</th>
                            <th class="px-1 py-2 text-center">Info</th>
                            <th class="px-2 py-2 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
            ${renderPagination(patients.length, pageId)}
        </div>`;
}

export { riskColors, formatTime, formatWait, formatDate, ITEMS_PER_PAGE };

/**
 * Renders the "Aguardando Médico" section inside the triage queue panel
 * so nurses can trigger reclassification.
 */
export function renderReclassifyTable(patients) {
    if (patients.length === 0) return '';

    const pageId = 'queue-reclassify';

    const rowsHtml = patients.map((p, i) => {
        const pageIdx = Math.floor(i / ITEMS_PER_PAGE);
        const hidden = pageIdx > 0 ? ' style="display:none"' : '';
        const row = renderQueueRow(p, 'reclassify-triage');
        return row.replace('<tr class="', `<tr data-queue-page="${pageId}" data-page="${pageIdx}"${hidden} class="`);
    }).join('');

    return `
        <div class="border-t-2 border-blue-200 mt-1">
            <div class="px-3 py-2 bg-blue-50 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                <span class="text-[10px] font-bold text-blue-800 uppercase">Aguardando Médico — Reclassificação Disponível (${patients.length})</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead class="text-[10px] uppercase text-gray-500 bg-blue-50/50 border-b">
                        <tr>
                            ${HEADER_COLS}
                            <th class="px-1 py-2 text-center">Info</th>
                            <th class="px-2 py-2 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
            ${renderPagination(patients.length, pageId)}
        </div>`;
}
