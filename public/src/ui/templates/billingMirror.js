// src/ui/templates/billingMirror.js
// Espelho de Faturamento — Ecrã de revisão detalhada de prontuário para faturamento

/**
 * Renders the billing mirror review screen for a selected record.
 * @param {Object} record — The atendimentos_historico document
 * @param {Array} billingItems — Array of { code, description, qty, type, value } added by the billing operator
 */
export function billingMirror(record, billingItems = []) {
    if (!record) return '<p class="text-slate-400 text-center p-8">Nenhum prontuário selecionado.</p>';

    const r = record;

    // ── Dates ──
    const parseDate = (ts) => {
        if (!ts) return null;
        return ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
    };
    const entryDate = parseDate(r.triageTimestamp || r.createdAt || r.timestamp);
    const exitDate = parseDate(r.finishTimestamp);
    const fmtDate = (d) => d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    // ── Professional ──
    const doctorName = r.doctorName || r.attendedBy || '—';
    const councilAcronym = r.councilCustomAcronym || r.councilAcronym || 'CRM';
    const councilNumber = r.councilNumber || r.doctorCRM || '';
    const councilDisplay = councilNumber ? `${councilAcronym} ${councilNumber}` : councilAcronym;
    const doctorCbo = r.doctorCbo || '';

    // ── Clinical ──
    const queixa = r.queixaPrincipal || r.chiefComplaint || r.motivo || '';
    const evolution = r.evolution || r.evolucao || '';
    const cidDisplay = r.diagnostico_cid || r.cid || r.cid10 || '';
    const procDisplay = r.procedimento_sigtap || r.procedure_code || '';

    // ── Status ──
    const isBilled = r.billing_status === 'faturado';
    const totalValue = billingItems.reduce((sum, item) => sum + ((parseFloat(item.value) || 0) * (parseInt(item.qty) || 1)), 0);

    return `
    <div class="max-w-4xl mx-auto">
        <!-- Back button -->
        <button onclick="window.closeBillingMirror()" class="mb-4 flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-indigo-600 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
            Voltar ao Painel de Faturamento
        </button>

        ${isBilled ? `
        <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-6 flex items-center gap-3">
            <span class="text-2xl">✅</span>
            <div>
                <p class="text-sm font-bold text-emerald-800">Prontuário já faturado</p>
                <p class="text-xs text-emerald-600">Faturado em ${r.billing_finalized_at ? fmtDate(parseDate(r.billing_finalized_at)) : '—'} por ${r.billing_finalized_by_name || 'operador'}</p>
            </div>
        </div>` : ''}

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- SEÇÃO 1: CABEÇALHO DO ATENDIMENTO                     -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="bg-gradient-to-r from-indigo-600 to-indigo-700 px-6 py-4">
                <h3 class="text-white font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                    🏥 Espelho de Faturamento
                </h3>
                <p class="text-indigo-200 text-xs mt-0.5">Revisão completa do atendimento para faturamento SUS</p>
            </div>

            <div class="p-6">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <!-- Left: Patient -->
                    <div class="space-y-3">
                        <div>
                            <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Paciente</p>
                            <p class="text-lg font-black text-slate-800">${r.name || '—'}</p>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CPF</p>
                                <p class="text-sm font-medium text-slate-700 font-mono">${r.cpf || '—'}</p>
                            </div>
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CNS</p>
                                <p class="text-sm font-medium text-slate-700 font-mono">${r.cns || r.cartaoSus || '—'}</p>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Entrada</p>
                                <p class="text-sm font-medium text-slate-700">${fmtDate(entryDate)}</p>
                            </div>
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Saída</p>
                                <p class="text-sm font-medium text-slate-700">${fmtDate(exitDate)}</p>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Professional -->
                    <div class="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-xl p-4 border border-indigo-200/50">
                        <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-3">Profissional Responsável</p>
                        <div class="flex items-center gap-4">
                            <div class="w-14 h-14 bg-indigo-500 rounded-xl flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-indigo-500/30">
                                ${(doctorName[0] || 'D').toUpperCase()}
                            </div>
                            <div>
                                <p class="text-base font-black text-indigo-800">${doctorName}</p>
                                <p class="text-sm font-semibold text-indigo-600">${councilDisplay}</p>
                                ${doctorCbo ? `<p class="text-xs text-indigo-400 mt-0.5">CBO: ${doctorCbo}</p>` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- SEÇÃO 2: RESUMO CLÍNICO                                -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="px-6 py-3 border-b border-slate-100 bg-slate-50">
                <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">📋 Resumo Clínico</h3>
            </div>
            <div class="p-6 space-y-4">
                <div>
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Queixa Principal</p>
                    <div class="bg-slate-50 rounded-lg p-3 text-sm text-slate-700 min-h-[40px] ${!queixa ? 'italic text-slate-400' : ''}">
                        ${queixa || 'Não registrada'}
                    </div>
                </div>
                <div>
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Evolução Médica</p>
                    <div class="bg-slate-50 rounded-lg p-3 text-sm text-slate-700 min-h-[60px] whitespace-pre-wrap ${!evolution ? 'italic text-slate-400' : ''}">
                        ${evolution || 'Não registrada'}
                    </div>
                </div>
                <div class="flex gap-4">
                    <div class="flex-1">
                        <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">CID-10</p>
                        ${cidDisplay
            ? `<span class="inline-flex items-center gap-1 text-sm font-mono bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg border border-blue-200 font-bold">${cidDisplay}</span>`
            : `<span class="text-sm text-red-400 italic flex items-center gap-1">⚠️ Não informado</span>`}
                    </div>
                    <div class="flex-1">
                        <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Procedimento Principal</p>
                        ${procDisplay
            ? `<span class="inline-flex items-center gap-1 text-sm font-mono bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg border border-emerald-200 font-bold">${procDisplay}</span>`
            : `<span class="text-sm text-red-400 italic flex items-center gap-1">⚠️ Não vinculado</span>`}
                    </div>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- BUSCA RÁPIDA DE PROCEDIMENTOS                          -->
        <!-- ═══════════════════════════════════════════════════════ -->
        ${!isBilled ? `
        <div class="bg-gradient-to-br from-indigo-50 via-white to-purple-50 rounded-xl border border-indigo-200/60 shadow-sm overflow-hidden mb-6">
            <div class="px-6 py-4">
                <h3 class="text-sm font-bold text-indigo-800 uppercase tracking-wider flex items-center gap-2 mb-3">
                    🔍 Busca Rápida de Procedimentos
                    <span class="text-[10px] font-normal text-indigo-400 normal-case tracking-normal">Tabela SIGTAP carregada no sistema</span>
                </h3>
                <div class="relative">
                    <div class="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-400 pointer-events-none">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
                    </div>
                    <input type="text" id="billing-quick-search"
                        placeholder="Digite o nome ou código do procedimento SIGTAP..."
                        class="w-full pl-10 pr-4 py-3 rounded-xl border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 bg-white shadow-inner"
                        oninput="window.quickSearchSigtap(this.value)">
                </div>
                <div id="billing-quick-search-results" class="mt-2 max-h-64 overflow-y-auto"></div>
            </div>
        </div>` : ''}

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- SEÇÃO 3: ITENS DE FATURAMENTO                         -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="px-6 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">💰 Itens de Faturamento</h3>
                <div class="flex gap-2">
                    <button onclick="window.addBillingItem('sigtap')"
                        class="text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${isBilled ? 'opacity-50 pointer-events-none' : ''}">
                        + Procedimento SIGTAP
                    </button>
                    <button onclick="window.addBillingItem('tuss')"
                        class="text-xs font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${isBilled ? 'opacity-50 pointer-events-none' : ''}">
                        + Material/Med TUSS
                    </button>
                </div>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead>
                        <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th class="p-3">Tipo</th>
                            <th class="p-3">Código</th>
                            <th class="p-3">Descrição</th>
                            <th class="p-3 text-center w-20">Qtd</th>
                            <th class="p-3 text-right w-28">Valor Unit.</th>
                            <th class="p-3 text-right w-28">Subtotal</th>
                            <th class="p-3 text-center w-12"></th>
                        </tr>
                    </thead>
                    <tbody id="billing-mirror-items" class="divide-y divide-slate-50 text-sm">
                        ${billingItems.length === 0 ? `
                        <tr id="billing-mirror-empty-row">
                            <td colspan="7" class="p-6 text-center text-slate-400">
                                <div class="flex flex-col items-center gap-1">
                                    <span class="text-2xl">📝</span>
                                    <span class="text-xs">Adicione procedimentos SIGTAP ou materiais TUSS para compor o faturamento.</span>
                                </div>
                            </td>
                        </tr>` : billingItems.map((item, i) => `
                        <tr class="hover:bg-slate-50/50">
                            <td class="p-3">
                                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded ${item.type === 'sigtap' ? 'bg-indigo-50 text-indigo-600 border border-indigo-200' : 'bg-purple-50 text-purple-600 border border-purple-200'}">${item.type === 'sigtap' ? 'SIGTAP' : 'TUSS'}</span>
                            </td>
                            <td class="p-3">
                                <span class="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">${item.code || '—'}</span>
                            </td>
                            <td class="p-3 text-slate-700 text-xs">${item.description || '—'}</td>
                            <td class="p-3 text-center font-medium">${item.qty || 1}</td>
                            <td class="p-3 text-right font-mono text-xs">R$ ${(parseFloat(item.value) || 0).toFixed(2).replace('.', ',')}</td>
                            <td class="p-3 text-right font-mono text-xs font-bold">R$ ${((parseFloat(item.value) || 0) * (parseInt(item.qty) || 1)).toFixed(2).replace('.', ',')}</td>
                            <td class="p-3 text-center">
                                ${!isBilled ? `<button onclick="window.removeBillingItem(${i})" class="text-red-400 hover:text-red-600 transition" title="Remover">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                                </button>` : ''}
                            </td>
                        </tr>`).join('')}
                    </tbody>
                    ${billingItems.length > 0 ? `
                    <tfoot>
                        <tr class="bg-slate-50 border-t-2 border-slate-200">
                            <td colspan="5" class="p-3 text-right text-sm font-bold text-slate-700 uppercase tracking-wider">Total Estimado</td>
                            <td class="p-3 text-right font-mono text-sm font-black text-indigo-700">R$ ${totalValue.toFixed(2).replace('.', ',')}</td>
                            <td></td>
                        </tr>
                    </tfoot>` : ''}
                </table>
            </div>
        </div>

        <!-- Add Item Form (hidden by default, shown by JS) -->
        <div id="billing-mirror-add-form" class="hidden bg-white rounded-xl border-2 border-dashed border-indigo-300 shadow-sm p-6 mb-6">
            <h4 class="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                <span id="billing-add-form-icon">📋</span>
                Adicionar <span id="billing-add-form-type-label">Procedimento</span>
            </h4>
            <input type="hidden" id="billing-add-type" value="sigtap">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Código</label>
                    <input type="text" id="billing-add-code" placeholder="Buscar código..."
                        class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                        oninput="window.searchMirrorCode(this.value)">
                    <div id="billing-add-code-results" class="mt-1 max-h-32 overflow-y-auto"></div>
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Descrição</label>
                    <input type="text" id="billing-add-desc" placeholder="Descrição do item"
                        class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Quantidade</label>
                    <input type="number" id="billing-add-qty" value="1" min="1"
                        class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Valor Unitário (R$)</label>
                    <input type="number" id="billing-add-value" value="0" min="0" step="0.01"
                        class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="window.confirmAddBillingItem()"
                    class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition shadow-sm">
                    ✓ Adicionar Item
                </button>
                <button onclick="window.cancelAddBillingItem()"
                    class="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-lg text-sm transition">
                    Cancelar
                </button>
            </div>
        </div>

        <!-- Finalize Button -->
        ${!isBilled ? `
        <div class="flex items-center justify-between bg-gradient-to-r from-emerald-50 to-emerald-100/50 rounded-xl border border-emerald-200 p-6">
            <div>
                <h4 class="text-sm font-bold text-emerald-800 flex items-center gap-2">🔒 Finalizar e Auditar</h4>
                <p class="text-xs text-emerald-600 mt-1">Marca este prontuário como <strong>Faturado</strong>, impedindo cobranças duplicadas.</p>
            </div>
            <button onclick="window.finalizeBillingMirror()"
                class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl text-sm transition shadow-lg shadow-emerald-600/20 flex items-center gap-2 whitespace-nowrap">
                ✅ Finalizar e Auditar
            </button>
        </div>` : ''}
    </div>
    `;
}
