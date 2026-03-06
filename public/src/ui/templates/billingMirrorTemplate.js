import { SusDataService } from '../../services/susDataService.js';
import { db } from '../../config/firebase.js';
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

function formatCurrency(valorRaw) {
    if (!valorRaw) return 'R$ 0,00';
    // O valor do SIGTAP vem como string sem vírgula, ex: "1500" = 15,00
    // Lidar com casos onde o valor é NaN ou vazio
    const valorNum = parseInt(valorRaw, 10);
    if (isNaN(valorNum)) return 'R$ 0,00';

    const valorReais = valorNum / 100;
    return valorReais.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function billingMirror(record, billingItems = []) {
    // Retorna a casca da view imediatamente (síncrono)
    const containerId = `billing-mirror-${Date.now()}`;

    // Processamento Assíncrono para buscar o SIGTAP
    setTimeout(async () => {
        const container = document.getElementById(containerId);
        if (!container) return;

        try {
            // 1. Fetch SIGTAP Completo
            const sigtapFull = await SusDataService.fetchData('sigtap');

            // 2. Usamos billingItems da sessão local
            const codigosConta = billingItems || [];

            const tableRows = [];
            let totalSH = 0;
            let totalSP = 0;
            let totalSA = 0;

            codigosConta.forEach((item, index) => {
                const codigoBusca = item.code || item.codigo || item;
                const qty = item.qty || 1;
                const procSigtap = sigtapFull.find(p => p.codigo === codigoBusca);

                if (procSigtap) {
                    const sh = (parseFloat(procSigtap.vl_sh) || 0) * qty;
                    const sp = (parseFloat(procSigtap.vl_sp) || 0) * qty;
                    const sa = (parseFloat(procSigtap.vl_sa) || 0) * qty;

                    totalSH += sh;
                    totalSP += sp;
                    totalSA += sa;

                    tableRows.push(`
                        <tr class="border-b border-slate-800 hover:bg-slate-800/50 transition-colors">
                            <td class="px-4 py-3 text-sm text-slate-300">
                                <span class="font-mono text-xs block text-slate-500">${procSigtap.codigo}</span>
                                ${procSigtap.nome.substring(0, 50)}${procSigtap.nome.length > 50 ? '...' : ''}
                                ${qty > 1 ? `<span class="text-[10px] bg-slate-700 px-1 rounded ml-1">x${qty}</span>` : ''}
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-400">${formatCurrency(sh * 100)}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono font-bold text-indigo-400 bg-indigo-500/5">${formatCurrency(sp * 100)}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-400">${formatCurrency(sa * 100)}</td>
                            <td class="px-4 py-3 text-sm text-right">
                                <button onclick="window.removeBillingMirrorItem(${index})" class="text-red-400 hover:text-red-300 transition" title="Remover item">
                                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                                </button>
                            </td>
                        </tr>
                    `);
                } else {
                    // Procedimento não encontrado no SIGTAP ativo
                    let fallbackSh = 0, fallbackSp = 0, fallbackSa = 0;
                    if (item.value) fallbackSh = item.value * qty;

                    totalSH += fallbackSh;

                    tableRows.push(`
                        <tr class="border-b border-red-500/20 bg-red-500/5 hover:bg-red-500/10 transition-colors">
                            <td class="px-4 py-3 text-sm text-red-400">
                                <span class="font-mono text-xs block">${codigoBusca}</span>
                                <i data-lucide="alert-circle" class="w-3 h-3 inline mr-1"></i> Não localizado (Manual)
                                ${qty > 1 ? `<span class="text-[10px] bg-slate-700 px-1 rounded ml-1 text-white">x${qty}</span>` : ''}
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500">${formatCurrency(fallbackSh * 100)}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500 bg-indigo-500/5">-</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500">-</td>
                            <td class="px-4 py-3 text-sm text-right">
                                <button onclick="window.removeBillingMirrorItem(${index})" class="text-red-400 hover:text-red-300 transition" title="Remover item">
                                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                                </button>
                            </td>
                        </tr>
                    `);
                }
            });

            const valTotalConta = totalSH + totalSP + totalSA;

            container.innerHTML = `
                <div class="flex justify-between items-center border-b border-slate-800 pb-4 mb-4">
                    <div>
                        <h2 class="text-xl font-bold flex items-center gap-2">
                            <i data-lucide="file-spreadsheet" class="w-6 h-6 text-indigo-400"></i>
                            Espelho de Faturamento (AIH/APAC)
                        </h2>
                        <p class="text-xs text-slate-400 mt-1">Conta Hospitalar - Referência: ${record.id || 'N/A'}</p>
                    </div>
                    <div class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3 py-1 rounded shadow text-xs font-bold uppercase">
                        ${record.status === 'AUDITADA' || record.faturamento_status === 'AUDITADA' ? '<i data-lucide="check-circle" class="w-3 h-3 inline"></i> Auditada' : 'Em Aberto'}
                    </div>
                </div>

                <div class="overflow-x-auto border border-slate-800 rounded-xl mb-4">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-slate-950 text-xs uppercase text-slate-400">
                                <th class="px-4 py-3 font-semibold">Procedimento SIGTAP</th>
                                <th class="px-4 py-3 font-semibold text-right">Vl. Hospitalar (SH)</th>
                                <th class="px-4 py-3 font-semibold text-right text-indigo-400 bg-indigo-500/5">Vl. Profissional (SP)</th>
                                <th class="px-4 py-3 font-semibold text-right">Ambulatorial (SA)</th>
                                <th class="px-4 py-3 font-semibold text-right">Ação</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows.length > 0 ? tableRows.join('') : '<tr><td colspan="5" class="text-center p-8 text-slate-500">Nenhum procedimento registado.</td></tr>'}
                        </tbody>
                    </table>
                </div>

                <!-- ADD MANUAL ITEM FORM -->
                <div class="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 mb-6 flex items-end gap-3 flex-wrap">
                    <div class="flex-1 min-w-[200px]">
                        <label class="text-[10px] text-slate-400 uppercase font-black tracking-wider block mb-1">Cód SIGTAP</label>
                        <input type="text" id="mirror-new-code" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none" placeholder="Ex: 0301010072">
                    </div>
                    <div class="w-24">
                        <label class="text-[10px] text-slate-400 uppercase font-black tracking-wider block mb-1">Qtd</label>
                        <input type="number" id="mirror-new-qty" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none" value="1" min="1">
                    </div>
                    <div>
                        <button onclick="window.addBillingMirrorItem('billing', document.getElementById('mirror-new-code').value, '', document.getElementById('mirror-new-qty').value, 0)" 
                                class="bg-slate-700 hover:bg-slate-600 text-white font-bold py-2 px-4 rounded-lg transition-colors h-[38px] flex items-center gap-2">
                            <i data-lucide="plus" class="w-4 h-4"></i> Adicionar
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                    <div class="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <span class="text-[10px] uppercase text-slate-500 font-bold block mb-1">Total Hosp. (SH)</span>
                        <div class="text-xl font-mono text-slate-300">${formatCurrency(totalSH * 100)}</div>
                    </div>
                    <div class="bg-indigo-500/10 p-4 rounded-xl border border-indigo-500/20">
                        <span class="text-[10px] uppercase text-indigo-400 font-bold block mb-1">Total Honorários (SP)</span>
                        <div class="text-xl font-mono font-bold text-indigo-400">${formatCurrency(totalSP * 100)}</div>
                    </div>
                    <div class="bg-emerald-500/10 p-4 rounded-xl border border-emerald-500/20">
                        <span class="text-[10px] uppercase text-emerald-400 font-bold block mb-1">Valor Total da Conta</span>
                        <div class="text-2xl font-mono font-bold text-emerald-400">${formatCurrency(valTotalConta * 100)}</div>
                    </div>
                </div>

                <div class="border-t border-slate-800 pt-6 mt-6 flex justify-between items-center">
                    <button onclick="window.closeBillingMirror()" class="text-slate-400 hover:text-white transition-colors text-sm font-bold flex items-center gap-2">
                        <i data-lucide="arrow-left" class="w-4 h-4"></i> Voltar à Lista
                    </button>

                    <div class="flex gap-3">
                        <button onclick="window.finalizeBillingMirror()" class="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-6 rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-emerald-500/20 ${record.status === 'AUDITADA' || record.faturamento_status === 'AUDITADA' ? 'hidden' : ''}">
                            <i data-lucide="save" class="w-5 h-5"></i>
                            Salvar Itens
                        </button>
                    </div>
                </div>
            `;

            if (window.lucide) window.lucide.createIcons();

        } catch (error) {
            console.error("Erro ao gerar espelho da conta:", error);
            container.innerHTML = `
                <div class="flex justify-between w-full mb-4"><button onclick="window.closeBillingMirror()" class="text-slate-400 hover:text-white"><i data-lucide="arrow-left" class="w-4 h-4"></i> Voltar</button></div>
                <div class="p-8 text-center text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl w-full">
                    <i data-lucide="alert-triangle" class="w-8 h-8 mx-auto mb-2"></i>
                    Aconteceu um erro ao tentar processar o Espelho da Conta. Verifique se o SIGTAP está devidamente integrado.
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
        }
    }, 10); // Small delay to let the initial loading render

    return `
        <div class="p-6">
            <div id="${containerId}" class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl w-full max-w-4xl mx-auto flex flex-col gap-6 text-white min-h-[400px]">
                <div class="flex flex-col items-center justify-center p-12 text-slate-500 h-full">
                    <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
                    <p class="font-bold">A carregar o SIGTAP...</p>
                    <p class="text-xs opacity-70 mt-1">Isso pode levar alguns segundos dependendo da base local.</p>
                </div>
            </div>
        </div>
    `;
}
