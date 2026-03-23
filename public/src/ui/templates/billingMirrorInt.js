// src/ui/templates/billingMirrorInt.js
// Espelho de Faturamento — Internamento (AIH)
// Specific mirror for inpatient billing with AIH number, diárias, and multi-procedure SIGTAP

export function billingMirrorInt(record, billingItems = []) {
    if (!record) return '<p class="text-slate-400 text-center p-8">Nenhum registro de internamento selecionado.</p>';

    const r = record;

    // ── Dates ──
    const parseDate = (ts) => {
        if (!ts) return null;
        return ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
    };
    const admDate = parseDate(r.admissionDate || r.createdAt || r.timestamp);
    const disDate = parseDate(r.dischargeDate || r.finishTimestamp);
    const fmtDate = (d) => d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const fmtDateShort = (d) => d ? d.toLocaleDateString('pt-BR') : '—';

    // ── Diárias ──
    const days = (admDate && disDate) ? Math.max(1, Math.ceil((disDate - admDate) / 86400000)) : 0;

    // ── Professional ──
    const doctorName = r.doctorName || r.attendedBy || '—';
    const councilAcronym = r.councilCustomAcronym || r.councilAcronym || 'CRM';
    const councilNumber = r.councilNumber || r.doctorCRM || '';
    const councilDisplay = councilNumber ? `${councilAcronym} ${councilNumber}` : councilAcronym;
    const doctorCbo = r.doctorCbo || '';

    // ── Clinical ──
    const cidDisplay = r.diagnostico_cid || r.cid || r.cid10 || '';
    const aihNumber = r.aih_number || '';
    const procPrincipal = r.procedimento_principal || r.procedimento_sigtap || '';
    const procsSecundarios = r.procedimentos_secundarios || [];

    // ── Status ──
    const isBilled = r.billing_status === 'faturado';
    const totalValue = billingItems.reduce((sum, item) => sum + ((parseFloat(item.value) || 0) * (parseInt(item.qty) || 1)), 0);

    return `
    <div class="max-w-4xl mx-auto">
        <!-- Back button -->
        <button onclick="window.closeBillingMirrorInt()" class="mb-4 flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-violet-600 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
            Voltar ao Painel de Internamento
        </button>

        ${isBilled ? `
        <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-6 flex items-center gap-3">
            <span class="text-2xl">✅</span>
            <div>
                <p class="text-sm font-bold text-emerald-800">Conta de Internamento já faturada</p>
                <p class="text-xs text-emerald-600">Faturado em ${r.billing_finalized_at ? fmtDate(parseDate(r.billing_finalized_at)) : '—'}</p>
            </div>
        </div>` : ''}

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- CABEÇALHO: PACIENTE + AIH + DIÁRIAS                   -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="bg-gradient-to-r from-violet-600 to-violet-700 px-6 py-4">
                <h3 class="text-white font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                    🛏️ Espelho da Conta — Internamento (AIH)
                </h3>
                <p class="text-violet-200 text-xs mt-0.5">Revisão completa da internação para faturamento SUS</p>
            </div>

            <div class="p-6">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <!-- Patient Info -->
                    <div class="space-y-3">
                        <div>
                            <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Paciente</p>
                            <p class="text-lg font-black text-slate-800">${window.state?.strictAnonymization ? window.maskSensitiveData(r.name || r.patientName, 'name') : (r.name || r.patientName || '—')}</p>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CPF</p>
                                <p class="text-sm font-medium text-slate-700 font-mono">${window.state?.strictAnonymization ? window.maskSensitiveData(r.cpf, 'cpf') : (r.cpf || '—')}</p>
                            </div>
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CNS</p>
                                <p class="text-sm font-medium text-slate-700 font-mono">${r.cns || r.cartaoSus || '—'}</p>
                            </div>
                        </div>
                    </div>

                    <!-- AIH + Dates -->
                    <div class="space-y-3">
                        <div>
                            <p class="text-[10px] font-bold text-violet-500 uppercase tracking-wider">Nº AIH</p>
                            <div class="flex gap-2 items-center">
                                <input type="text" id="billing-int-aih" value="${aihNumber}" placeholder="Número da AIH..."
                                    class="flex-1 rounded-lg border-violet-200 p-2 text-sm font-mono font-bold text-violet-700 focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 ${isBilled ? 'bg-slate-50' : ''}"
                                    ${isBilled ? 'readonly' : ''}>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Admissão</p>
                                <p class="text-sm font-medium text-slate-700">${fmtDateShort(admDate)}</p>
                            </div>
                            <div>
                                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Alta</p>
                                <p class="text-sm font-medium text-slate-700">${fmtDateShort(disDate)}</p>
                            </div>
                        </div>
                    </div>

                    <!-- Diárias Card -->
                    <div class="bg-gradient-to-br from-violet-50 to-violet-100/50 rounded-xl p-4 border border-violet-200/50 flex flex-col items-center justify-center">
                        <p class="text-[10px] font-bold text-violet-400 uppercase tracking-wider mb-1">Diárias Calculadas</p>
                        <p class="text-4xl font-black text-violet-700">${days}</p>
                        <p class="text-xs text-violet-500 mt-1">${days === 1 ? 'diária' : 'diárias'}</p>
                        ${admDate && disDate ? `<p class="text-[9px] text-violet-400 mt-1">${fmtDateShort(admDate)} → ${fmtDateShort(disDate)}</p>` : ''}
                    </div>
                </div>

                <!-- Professional -->
                <div class="mt-6 bg-gradient-to-br from-violet-50 to-violet-100/30 rounded-xl p-4 border border-violet-200/50">
                    <p class="text-[10px] font-bold text-violet-400 uppercase tracking-wider mb-2">Profissional Responsável</p>
                    <div class="flex items-center gap-4">
                        <div class="w-12 h-12 bg-violet-500 rounded-xl flex items-center justify-center text-white text-lg font-bold shadow-lg shadow-violet-500/30">
                            ${(doctorName[0] || 'D').toUpperCase()}
                        </div>
                        <div>
                            <p class="text-sm font-black text-violet-800">${doctorName}</p>
                            <p class="text-xs font-semibold text-violet-600">${councilDisplay}</p>
                            ${doctorCbo ? `<p class="text-[10px] text-violet-400">CBO: ${doctorCbo}</p>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- PROCEDIMENTOS: PRINCIPAL + SECUNDÁRIOS                 -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="px-6 py-3 border-b border-slate-100 bg-slate-50">
                <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">📋 Procedimentos e Diagnóstico</h3>
            </div>
            <div class="p-6 space-y-4">
                <!-- CID-10 -->
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">CID-10 Principal</label>
                    <div class="flex gap-2">
                        <input type="text" id="billing-int-cid" value="${cidDisplay}" placeholder="Buscar CID-10..."
                            class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 ${isBilled ? 'bg-slate-50' : ''}"
                            oninput="window.searchIntCid(this.value)" ${isBilled ? 'readonly' : ''}>
                        ${cidDisplay ? '<span class="flex items-center text-emerald-500 text-sm">✓</span>' : ''}
                    </div>
                    <div id="billing-int-cid-results" class="mt-1 max-h-32 overflow-y-auto"></div>
                </div>

                <!-- Procedimento Principal -->
                <div>
                    <label class="block text-[10px] font-bold text-violet-500 uppercase tracking-wider mb-1">⭐ Procedimento Principal (SIGTAP)</label>
                    <div class="flex gap-2">
                        <input type="text" id="billing-int-proc-principal" value="${procPrincipal}" placeholder="Buscar procedimento principal..."
                            class="flex-1 rounded-lg border-violet-200 p-2 text-sm font-medium focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 ${isBilled ? 'bg-slate-50' : ''}"
                            oninput="window.searchIntProc(this.value, 'principal')" ${isBilled ? 'readonly' : ''}>
                        ${procPrincipal ? '<span class="flex items-center text-emerald-500 text-sm">✓</span>' : ''}
                    </div>
                    <div id="billing-int-proc-principal-results" class="mt-1 max-h-32 overflow-y-auto"></div>
                </div>

                <!-- Procedimentos Secundários -->
                <div>
                    <div class="flex items-center justify-between mb-2">
                        <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Procedimentos Secundários (SIGTAP)</label>
                        ${!isBilled ? `<button onclick="window.addIntSecondaryProc()" class="text-[10px] font-bold text-violet-600 bg-violet-50 hover:bg-violet-100 px-2 py-1 rounded-lg transition">+ Adicionar</button>` : ''}
                    </div>
                    <div id="billing-int-secondary-procs" class="space-y-2">
                        ${procsSecundarios.length === 0 ? `
                        <p class="text-xs text-slate-400 italic">Nenhum procedimento secundário adicionado.</p>` :
            procsSecundarios.map((p, i) => `
                        <div class="flex items-center gap-2 bg-slate-50 rounded-lg p-2">
                            <span class="font-mono text-xs bg-violet-50 text-violet-700 px-2 py-0.5 rounded border border-violet-200">${p.code || '—'}</span>
                            <span class="text-xs text-slate-600 flex-1 truncate">${p.description || '—'}</span>
                            <span class="text-xs text-slate-400">x${p.qty || 1}</span>
                            ${!isBilled ? `<button onclick="window.removeIntSecondaryProc(${i})" class="text-red-400 hover:text-red-600 transition">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
                            </button>` : ''}
                        </div>`).join('')}
                    </div>
                </div>

                <!-- Add Secondary Form (hidden) -->
                <div id="billing-int-add-sec-form" class="hidden bg-violet-50/50 rounded-lg p-4 border border-dashed border-violet-300 space-y-3">
                    <p class="text-[10px] font-bold text-violet-600 uppercase tracking-wider">Adicionar Procedimento Secundário</p>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div class="sm:col-span-2">
                            <input type="text" id="billing-int-sec-search" placeholder="Buscar código SIGTAP..."
                                class="w-full rounded-lg border-violet-200 p-2 text-sm focus:ring-2 focus:ring-violet-500/20"
                                oninput="window.searchIntSecProc(this.value)">
                            <div id="billing-int-sec-search-results" class="mt-1 max-h-28 overflow-y-auto"></div>
                        </div>
                        <div>
                            <input type="number" id="billing-int-sec-qty" value="1" min="1" placeholder="Qtd"
                                class="w-full rounded-lg border-violet-200 p-2 text-sm">
                        </div>
                    </div>
                    <input type="hidden" id="billing-int-sec-code" value="">
                    <input type="hidden" id="billing-int-sec-desc" value="">
                    <input type="hidden" id="billing-int-sec-value" value="0">
                    <div class="flex gap-2">
                        <button onclick="window.confirmIntSecondaryProc()" class="bg-violet-600 hover:bg-violet-700 text-white font-bold py-1.5 px-4 rounded-lg text-xs transition">✓ Adicionar</button>
                        <button onclick="document.getElementById('billing-int-add-sec-form').classList.add('hidden')" class="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-1.5 px-4 rounded-lg text-xs transition">Cancelar</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- ITENS DE FATURAMENTO DA INTERNAÇÃO                    -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div class="px-6 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">💰 Itens de Faturamento</h3>
                ${!isBilled ? `
                <div class="flex gap-2">
                    <button onclick="window.addBillingItemInt('sigtap')" class="text-xs font-bold text-violet-600 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg transition">+ Procedimento</button>
                    <button onclick="window.addBillingItemInt('tuss')" class="text-xs font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg transition">+ Material/Med</button>
                </div>` : ''}
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead>
                        <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th class="p-3">Tipo</th>
                            <th class="p-3">Código</th>
                            <th class="p-3">Descrição</th>
                            <th class="p-3 text-center w-16">Qtd</th>
                            <th class="p-3 text-right w-24">Valor</th>
                            <th class="p-3 text-right w-24">Subtotal</th>
                            <th class="p-3 w-10"></th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-50 text-sm">
                        ${billingItems.length === 0 ? `
                        <tr><td colspan="7" class="p-6 text-center text-slate-400">
                            <span class="text-xs">Adicione procedimentos e materiais para compor o faturamento da internação.</span>
                        </td></tr>` : billingItems.map((item, i) => `
                        <tr class="hover:bg-slate-50/50">
                            <td class="p-3">
                                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded ${item.type === 'sigtap' ? 'bg-violet-50 text-violet-600 border border-violet-200' : 'bg-purple-50 text-purple-600 border border-purple-200'}">${item.type === 'sigtap' ? 'SIGTAP' : 'TUSS'}</span>
                            </td>
                            <td class="p-3"><span class="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">${item.code || '—'}</span></td>
                            <td class="p-3 text-slate-700 text-xs">${item.description || '—'}</td>
                            <td class="p-3 text-center font-medium">${item.qty || 1}</td>
                            <td class="p-3 text-right font-mono text-xs">R$ ${(parseFloat(item.value) || 0).toFixed(2).replace('.', ',')}</td>
                            <td class="p-3 text-right font-mono text-xs font-bold">R$ ${((parseFloat(item.value) || 0) * (parseInt(item.qty) || 1)).toFixed(2).replace('.', ',')}</td>
                            <td class="p-3 text-center">
                                ${!isBilled ? `<button onclick="window.removeIntBillingItem(${i})" class="text-red-400 hover:text-red-600 transition">✕</button>` : ''}
                            </td>
                        </tr>`).join('')}
                    </tbody>
                    ${billingItems.length > 0 ? `
                    <tfoot>
                        <tr class="bg-slate-50 border-t-2 border-slate-200">
                            <td colspan="5" class="p-3 text-right text-sm font-bold text-slate-700 uppercase tracking-wider">Total Estimado</td>
                            <td class="p-3 text-right font-mono text-sm font-black text-violet-700">R$ ${totalValue.toFixed(2).replace('.', ',')}</td>
                            <td></td>
                        </tr>
                    </tfoot>` : ''}
                </table>
            </div>
        </div>

        <!-- Add Item Form (hidden) -->
        <div id="billing-int-add-item-form" class="hidden bg-white rounded-xl border-2 border-dashed border-violet-300 shadow-sm p-6 mb-6">
            <h4 class="text-sm font-bold text-slate-700 mb-4">
                <span id="billing-int-add-icon">📋</span> Adicionar <span id="billing-int-add-type-label">Procedimento</span>
            </h4>
            <input type="hidden" id="billing-int-add-type" value="sigtap">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Código</label>
                    <input type="text" id="billing-int-add-code" placeholder="Buscar..." oninput="window.searchIntItemCode(this.value)"
                        class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-violet-500/20">
                    <div id="billing-int-add-code-results" class="mt-1 max-h-28 overflow-y-auto"></div>
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Descrição</label>
                    <input type="text" id="billing-int-add-desc" class="w-full rounded-lg border-slate-200 p-2 text-sm">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Quantidade</label>
                    <input type="number" id="billing-int-add-qty" value="1" min="1" class="w-full rounded-lg border-slate-200 p-2 text-sm">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Valor (R$)</label>
                    <input type="number" id="billing-int-add-value" value="0" step="0.01" class="w-full rounded-lg border-slate-200 p-2 text-sm">
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="window.confirmIntBillingItem()" class="bg-violet-600 hover:bg-violet-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition">✓ Adicionar</button>
                <button onclick="document.getElementById('billing-int-add-item-form').classList.add('hidden')" class="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-lg text-sm transition">Cancelar</button>
            </div>
        </div>

        <!-- Finalize -->
        ${!isBilled ? `
        <div class="flex items-center justify-between bg-gradient-to-r from-violet-50 to-violet-100/50 rounded-xl border border-violet-200 p-6">
            <div>
                <h4 class="text-sm font-bold text-violet-800 flex items-center gap-2">🔒 Finalizar Conta de Internamento</h4>
                <p class="text-xs text-violet-600 mt-1">Marca esta internação como <strong>Faturada</strong>, impedindo cobranças duplicadas.</p>
            </div>
            <button onclick="window.finalizeIntBillingMirror()"
                class="bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 px-6 rounded-xl text-sm transition shadow-lg shadow-violet-600/20 flex items-center gap-2 whitespace-nowrap">
                ✅ Finalizar e Auditar
            </button>
        </div>` : ''}
    </div>
    `;
}
