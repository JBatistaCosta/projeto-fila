// src/ui/templates/billingDashboard.js
// Dashboard Financeiro — Métricas de Faturamento

/**
 * Renders the billing dashboard with financial summary cards,
 * production chart (Manchester Risk vs Faturado), and professional production table.
 *
 * @param {Object} state — Global application state
 */
export function billingDashboard(state) {
    const billingData = state?.billingData || { records: [], stats: {} };
    const intData = state?.billingIntData || { records: [], stats: {} };
    const records = billingData.records || [];
    const intRecords = intData.records || [];
    const allRecords = [...records, ...intRecords];
    const isSuperAdmin = state?.isSuperAdmin || false;

    // ── Financial KPIs ──
    let totalBruto = 0;
    let glosasEstimadas = 0;
    let totalFaturado = 0;
    let totalPendente = 0;

    allRecords.forEach(r => {
        const items = r.billing_items || [];
        const recordValue = items.reduce((sum, item) =>
            sum + ((parseFloat(item.value) || 0) * (parseInt(item.qty) || 1)), 0);
        totalBruto += recordValue;

        if (r.billing_status === 'faturado') {
            totalFaturado += recordValue;
        } else {
            totalPendente += recordValue;
            // Estimate glosas at ~8% of pending records without complete codification
            const hasCid = !!(r.diagnostico_cid || r.cid || r.cid10);
            const hasProc = !!(r.procedimento_sigtap || r.procedimento_principal || r.procedure_code);
            if (!hasCid || !hasProc) {
                glosasEstimadas += recordValue * 0.08;
            }
        }
    });

    // ── Professional Production Map ──
    const profMap = {};
    allRecords.forEach(r => {
        const name = r.doctorName || r.attendedBy || 'Não identificado';
        const council = r.councilCustomAcronym || r.councilAcronym || 'CRM';
        const councilNum = r.councilNumber || r.doctorCRM || '';
        const cbo = r.doctorCbo || '';
        const key = `${name}__${council}__${councilNum}`;

        if (!profMap[key]) {
            profMap[key] = { name, council, councilNum, cbo, count: 0, value: 0, billed: 0 };
        }
        profMap[key].count++;
        const itemsVal = (r.billing_items || []).reduce((s, i) =>
            s + ((parseFloat(i.value) || 0) * (parseInt(i.qty) || 1)), 0);
        profMap[key].value += itemsVal;
        if (r.billing_status === 'faturado') profMap[key].billed++;
    });

    const professionals = Object.values(profMap).sort((a, b) => b.count - a.count);

    // ── Manchester Risk Distribution ──
    const riskMap = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 };
    const riskValueMap = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 };
    records.forEach(r => {
        const risk = r.priority || r.riskLevel || 'unknown';
        const key = [1, 2, 3, 4, 5].includes(Number(risk)) ? Number(risk) : 'unknown';
        riskMap[key]++;
        const itemsVal = (r.billing_items || []).reduce((s, i) =>
            s + ((parseFloat(i.value) || 0) * (parseInt(i.qty) || 1)), 0);
        riskValueMap[key] += itemsVal;
    });

    // Units (for super admin)
    const institutions = state?.allInstitutions || [];

    const fmtMoney = (v) => `R$ ${(v || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, '.').replace(/\.(\d{2})$/, ',$1')}`;

    return `
    <div class="max-w-7xl mx-auto">
        <!-- Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
                <h2 class="text-2xl font-black text-slate-800 flex items-center gap-2">
                    <span class="text-2xl">📊</span> Dashboard Financeiro
                </h2>
                <p class="text-sm text-slate-500 mt-1">Métricas e indicadores de faturamento — <strong>${state?.config?.nomeInstituicao || 'Instituição'}</strong></p>
            </div>
            <div class="flex items-center gap-2">
                ${isSuperAdmin && institutions.length > 1 ? `
                <div class="flex items-center gap-2">
                    <label class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Unidade:</label>
                    <select id="dashboard-unit-filter" onchange="window.filterDashboardUnit(this.value)"
                        class="rounded-lg border-slate-200 p-2 text-sm min-w-[180px]">
                        <option value="all" selected>🌐 Todas as Unidades</option>
                        ${institutions.map(inst => `<option value="${inst.id}">${inst.name || inst.nomeInstituicao || inst.id}</option>`).join('')}
                    </select>
                </div>` : ''}
                <button onclick="window.refreshBillingDashboard()" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition flex items-center gap-2 shadow-sm">
                    🔄 Atualizar
                </button>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- SUMMARY CARDS                                         -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <!-- Total Bruto Faturado -->
            <div class="bg-gradient-to-br from-emerald-50 via-white to-emerald-100/50 rounded-xl p-5 border border-emerald-200/60 shadow-sm group hover:shadow-md transition-shadow">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Total Bruto</p>
                        <p class="text-2xl font-black text-emerald-700 mt-1">${fmtMoney(totalBruto)}</p>
                        <p class="text-[10px] text-emerald-500 mt-1">${allRecords.length} atendimento${allRecords.length !== 1 ? 's' : ''}</p>
                    </div>
                    <div class="w-12 h-12 bg-emerald-500 rounded-xl flex items-center justify-center text-white text-xl shadow-lg shadow-emerald-500/30 group-hover:scale-110 transition-transform">
                        💰
                    </div>
                </div>
                <div class="mt-3 h-1.5 bg-emerald-100 rounded-full overflow-hidden">
                    <div class="h-full bg-emerald-500 rounded-full transition-all" style="width: ${totalBruto > 0 ? '100' : '0'}%"></div>
                </div>
            </div>

            <!-- Faturado (Confirmed) -->
            <div class="bg-gradient-to-br from-indigo-50 via-white to-indigo-100/50 rounded-xl p-5 border border-indigo-200/60 shadow-sm group hover:shadow-md transition-shadow">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Faturado (Confirmado)</p>
                        <p class="text-2xl font-black text-indigo-700 mt-1">${fmtMoney(totalFaturado)}</p>
                        <p class="text-[10px] text-indigo-500 mt-1">${allRecords.filter(r => r.billing_status === 'faturado').length} registro${allRecords.filter(r => r.billing_status === 'faturado').length !== 1 ? 's' : ''}</p>
                    </div>
                    <div class="w-12 h-12 bg-indigo-500 rounded-xl flex items-center justify-center text-white text-xl shadow-lg shadow-indigo-500/30 group-hover:scale-110 transition-transform">
                        ✅
                    </div>
                </div>
                <div class="mt-3 h-1.5 bg-indigo-100 rounded-full overflow-hidden">
                    <div class="h-full bg-indigo-500 rounded-full transition-all" style="width: ${totalBruto > 0 ? Math.round(totalFaturado / totalBruto * 100) : 0}%"></div>
                </div>
            </div>

            <!-- Glosas Previstas -->
            <div class="bg-gradient-to-br from-red-50 via-white to-red-100/50 rounded-xl p-5 border border-red-200/60 shadow-sm group hover:shadow-md transition-shadow">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[10px] font-bold text-red-400 uppercase tracking-wider">Glosas Previstas</p>
                        <p class="text-2xl font-black text-red-700 mt-1">${fmtMoney(glosasEstimadas)}</p>
                        <p class="text-[10px] text-red-500 mt-1">~8% dos pendentes sem CID/Proc</p>
                    </div>
                    <div class="w-12 h-12 bg-red-500 rounded-xl flex items-center justify-center text-white text-xl shadow-lg shadow-red-500/30 group-hover:scale-110 transition-transform">
                        ⚠️
                    </div>
                </div>
                <div class="mt-3 h-1.5 bg-red-100 rounded-full overflow-hidden">
                    <div class="h-full bg-red-500 rounded-full transition-all" style="width: ${totalBruto > 0 ? Math.min(100, Math.round(glosasEstimadas / totalBruto * 100)) : 0}%"></div>
                </div>
            </div>

            <!-- Profissionais Ativos -->
            <div class="bg-gradient-to-br from-violet-50 via-white to-violet-100/50 rounded-xl p-5 border border-violet-200/60 shadow-sm group hover:shadow-md transition-shadow">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[10px] font-bold text-violet-400 uppercase tracking-wider">Profissionais Ativos</p>
                        <p class="text-2xl font-black text-violet-700 mt-1">${professionals.length}</p>
                        <p class="text-[10px] text-violet-500 mt-1">${professionals.length > 0 ? `Top: ${professionals[0]?.name?.split(' ')[0] || '—'}` : 'Sem dados'}</p>
                    </div>
                    <div class="w-12 h-12 bg-violet-500 rounded-xl flex items-center justify-center text-white text-xl shadow-lg shadow-violet-500/30 group-hover:scale-110 transition-transform">
                        👤
                    </div>
                </div>
                <div class="mt-3 h-1.5 bg-violet-100 rounded-full overflow-hidden">
                    <div class="h-full bg-violet-500 rounded-full transition-all" style="width: ${professionals.length > 0 ? '100' : '0'}%"></div>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- CHART + PROFESSIONAL TABLE (2 columns)                 -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <!-- Chart: Manchester Risk vs Valor -->
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-6 py-4 border-b border-slate-100 bg-slate-50">
                    <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">📊 Atendimentos por Risco (Manchester) vs. Valor</h3>
                </div>
                <div class="p-6">
                    <canvas id="billing-risk-chart" width="400" height="280"></canvas>
                    <div id="billing-risk-chart-fallback" class="hidden text-center text-slate-400 py-8">
                        <span class="text-3xl">📊</span>
                        <p class="text-sm mt-2">Chart.js carregando...</p>
                    </div>
                </div>
                <div class="px-6 pb-4">
                    <div class="flex flex-wrap gap-2 justify-center">
                        <span class="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded">🔴 Emergência: ${riskMap[1] || 0}</span>
                        <span class="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded">🟠 Muito Urgente: ${riskMap[2] || 0}</span>
                        <span class="text-[10px] font-bold bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded">🟡 Urgente: ${riskMap[3] || 0}</span>
                        <span class="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded">🟢 Pouco Urgente: ${riskMap[4] || 0}</span>
                        <span class="text-[10px] font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded">🔵 Não Urgente: ${riskMap[5] || 0}</span>
                    </div>
                </div>
            </div>

            <!-- Professional Production Table -->
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-6 py-4 border-b border-slate-100 bg-slate-50">
                    <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                        👤 Produção por Profissional
                        <span class="text-xs font-normal text-slate-400">(${professionals.length})</span>
                    </h3>
                </div>
                <div class="overflow-y-auto max-h-[400px]">
                    <table class="w-full text-left">
                        <thead class="sticky top-0 bg-slate-50 z-10">
                            <tr class="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                <th class="p-3">Profissional</th>
                                <th class="p-3 text-center">Atend.</th>
                                <th class="p-3 text-center">Fatur.</th>
                                <th class="p-3 text-right">Valor</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-50 text-sm">
                            ${professionals.length === 0 ? `
                            <tr><td colspan="4" class="p-6 text-center text-slate-400 text-xs">Nenhum dado disponível. Consulte uma competência primeiro.</td></tr>`
            : professionals.map((p, i) => {
                const pctBilled = p.count > 0 ? Math.round(p.billed / p.count * 100) : 0;
                return `
                            <tr class="hover:bg-slate-50/80 transition-colors">
                                <td class="p-3">
                                    <div class="flex items-center gap-2.5">
                                        <div class="w-8 h-8 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-lg flex items-center justify-center text-white text-xs font-bold shadow-sm flex-shrink-0">
                                            ${(p.name[0] || 'D').toUpperCase()}
                                        </div>
                                        <div class="min-w-0">
                                            <p class="text-xs font-bold text-slate-800 truncate max-w-[140px]">${p.name}</p>
                                            <p class="text-[9px] text-slate-400">${p.council}${p.councilNum ? ' ' + p.councilNum : ''}${p.cbo ? ' · CBO ' + p.cbo : ''}</p>
                                        </div>
                                    </div>
                                </td>
                                <td class="p-3 text-center">
                                    <span class="text-xs font-bold text-slate-700">${p.count}</span>
                                </td>
                                <td class="p-3 text-center">
                                    <span class="inline-flex items-center gap-1 text-[10px] font-bold ${pctBilled >= 80 ? 'text-emerald-600 bg-emerald-50' : pctBilled >= 50 ? 'text-amber-600 bg-amber-50' : 'text-red-600 bg-red-50'} px-1.5 py-0.5 rounded">
                                        ${p.billed}/${p.count} (${pctBilled}%)
                                    </span>
                                </td>
                                <td class="p-3 text-right">
                                    <span class="text-xs font-mono font-bold text-slate-700">${fmtMoney(p.value)}</span>
                                </td>
                            </tr>`;
            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════ -->
        <!-- QUICK STATS ROW                                        -->
        <!-- ═══════════════════════════════════════════════════════ -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div class="bg-white rounded-xl p-4 border border-slate-100 text-center">
                <p class="text-3xl font-black text-indigo-600">${records.length}</p>
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Ambulatorial</p>
            </div>
            <div class="bg-white rounded-xl p-4 border border-slate-100 text-center">
                <p class="text-3xl font-black text-violet-600">${intRecords.length}</p>
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Internamento</p>
            </div>
            <div class="bg-white rounded-xl p-4 border border-slate-100 text-center">
                <p class="text-3xl font-black text-emerald-600">${allRecords.filter(r => r.billing_status === 'faturado').length}</p>
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Finalizados</p>
            </div>
            <div class="bg-white rounded-xl p-4 border border-slate-100 text-center">
                <p class="text-3xl font-black text-red-600">${allRecords.filter(r => r.billing_status !== 'faturado').length}</p>
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Pendentes</p>
            </div>
        </div>
    </div>
    `;
}

/**
 * Chart rendering data for external use.
 * Call this after DOM is rendered to initialize Chart.js.
 */
export function getBillingChartData(state) {
    const records = state?.billingData?.records || [];

    const riskLabels = ['Emergência', 'Muito Urgente', 'Urgente', 'Pouco Urgente', 'Não Urgente', 'Não Classificado'];
    const riskBgColors = [
        'rgba(239, 68, 68, 0.7)',   // red
        'rgba(249, 115, 22, 0.7)',  // orange
        'rgba(234, 179, 8, 0.7)',   // yellow
        'rgba(34, 197, 94, 0.7)',   // green
        'rgba(59, 130, 246, 0.7)',  // blue
        'rgba(148, 163, 184, 0.5)'  // slate
    ];
    const riskBorderColors = [
        'rgb(239, 68, 68)',
        'rgb(249, 115, 22)',
        'rgb(234, 179, 8)',
        'rgb(34, 197, 94)',
        'rgb(59, 130, 246)',
        'rgb(148, 163, 184)'
    ];

    const countData = [0, 0, 0, 0, 0, 0];
    const valueData = [0, 0, 0, 0, 0, 0];

    records.forEach(r => {
        const risk = Number(r.priority || r.riskLevel || 0);
        const idx = [1, 2, 3, 4, 5].includes(risk) ? risk - 1 : 5;
        countData[idx]++;
        const val = (r.billing_items || []).reduce((s, i) =>
            s + ((parseFloat(i.value) || 0) * (parseInt(i.qty) || 1)), 0);
        valueData[idx] += val;
    });

    return {
        labels: riskLabels,
        countData,
        valueData,
        bgColors: riskBgColors,
        borderColors: riskBorderColors
    };
}
