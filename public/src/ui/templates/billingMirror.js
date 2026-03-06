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

export async function renderBillingMirror(data) {
    // data.id deve ser o ID do atendimento/internamento
    // data.procedimentos deve ser um array de códigos SIGTAP, ex: ['0301010072', '0301010073'] ou objetos

    const container = document.createElement('div');
    container.className = 'bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl w-full max-w-4xl mx-auto flex flex-col gap-6 text-white';

    container.innerHTML = `
        <div class="flex flex-col items-center justify-center p-12 text-slate-500">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
            A processar Espelho da Conta e cruzar valores com SIGTAP...
        </div>
    `;

    // Processamento Assíncrono
    setTimeout(async () => {
        try {
            // 1. Fetch SIGTAP Completo
            const sigtapFull = await SusDataService.fetchData('sigtap');

            // 2. Localizar procedimentos da conta
            // Assumimos que data.procedimentos é um array de códigos ou objetos com a chave 'codigo'
            const codigosConta = data.procedimentos || [];

            const tableRows = [];
            let totalSH = 0;
            let totalSP = 0;
            let totalSA = 0;

            codigosConta.forEach(item => {
                const codigoBusca = typeof item === 'string' ? item : (item.codigo || item.id);
                const procSigtap = sigtapFull.find(p => p.codigo === codigoBusca);

                if (procSigtap) {
                    const sh = parseInt(procSigtap.vl_sh || '0', 10);
                    const sp = parseInt(procSigtap.vl_sp || '0', 10);
                    const sa = parseInt(procSigtap.vl_sa || '0', 10);

                    totalSH += isNaN(sh) ? 0 : sh;
                    totalSP += isNaN(sp) ? 0 : sp;
                    totalSA += isNaN(sa) ? 0 : sa;

                    tableRows.push(`
                        <tr class="border-b border-slate-800 hover:bg-slate-800/50 transition-colors">
                            <td class="px-4 py-3 text-sm text-slate-300">
                                <span class="font-mono text-xs block text-slate-500">${procSigtap.codigo}</span>
                                ${procSigtap.nome.substring(0, 50)}${procSigtap.nome.length > 50 ? '...' : ''}
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-400">${formatCurrency(sh)}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono font-bold text-indigo-400 bg-indigo-500/5">${formatCurrency(sp)}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-400">${formatCurrency(sa)}</td>
                        </tr>
                    `);
                } else {
                    // Procedimento não encontrado no SIGTAP ativo
                    tableRows.push(`
                        <tr class="border-b border-red-500/20 bg-red-500/5 hover:bg-red-500/10 transition-colors">
                            <td class="px-4 py-3 text-sm text-red-400">
                                <span class="font-mono text-xs block">${codigoBusca}</span>
                                <i data-lucide="alert-circle" class="w-3 h-3 inline mr-1"></i> Não localizado na Tabela Ativa
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500">-</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500 bg-indigo-500/5">-</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-slate-500">-</td>
                        </tr>
                    `);
                }
            });

            const valTotalConta = totalSH + totalSP + totalSA;

            container.innerHTML = `
                <div class="flex justify-between items-center border-b border-slate-800 pb-4">
                    <div>
                        <h2 class="text-xl font-bold flex items-center gap-2">
                            <i data-lucide="file-spreadsheet" class="w-6 h-6 text-indigo-400"></i>
                            Espelho de Faturamento (AIH/APAC)
                        </h2>
                        <p class="text-xs text-slate-400 mt-1">Conta Hospitalar - Referência: ${data.id || 'N/A'}</p>
                    </div>
                    <div class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3 py-1 rounded shadow text-xs font-bold uppercase">
                        ${data.status === 'AUDITADA' ? '<i data-lucide="check-circle" class="w-3 h-3 inline"></i> Auditada' : 'Em Aberto'}
                    </div>
                </div>

                <div class="overflow-x-auto border border-slate-800 rounded-xl">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-slate-950 text-xs uppercase text-slate-400">
                                <th class="px-4 py-3 font-semibold">Procedimento SIGTAP</th>
                                <th class="px-4 py-3 font-semibold text-right">Vl. Hospitalar (SH)</th>
                                <th class="px-4 py-3 font-semibold text-right text-indigo-400 bg-indigo-500/5">Vl. Profissional (SP)</th>
                                <th class="px-4 py-3 font-semibold text-right">Ambulatorial (SA)</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows.length > 0 ? tableRows.join('') : '<tr><td colspan="4" class="text-center p-8 text-slate-500">Nenhum procedimento registado.</td></tr>'}
                        </tbody>
                    </table>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                    <div class="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <span class="text-[10px] uppercase text-slate-500 font-bold block mb-1">Total Hosp. (SH)</span>
                        <div class="text-xl font-mono text-slate-300">${formatCurrency(totalSH)}</div>
                    </div>
                    <div class="bg-indigo-500/10 p-4 rounded-xl border border-indigo-500/20">
                        <span class="text-[10px] uppercase text-indigo-400 font-bold block mb-1">Total Honorários (SP)</span>
                        <div class="text-xl font-mono font-bold text-indigo-400">${formatCurrency(totalSP)}</div>
                    </div>
                    <div class="bg-emerald-500/10 p-4 rounded-xl border border-emerald-500/20">
                        <span class="text-[10px] uppercase text-emerald-400 font-bold block mb-1">Valor Total da Conta</span>
                        <div class="text-2xl font-mono font-bold text-emerald-400">${formatCurrency(valTotalConta)}</div>
                    </div>
                </div>

                <div class="border-t border-slate-800 pt-6 mt-2 flex justify-end">
                    <button id="btn-audit-account" class="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-6 rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-indigo-500/20 ${data.status === 'AUDITADA' ? 'hidden' : ''}">
                        <i data-lucide="shield-check" class="w-5 h-5"></i>
                        Confirmar Valores e Fechar Conta
                    </button>
                    ${data.status === 'AUDITADA' ? '<span class="text-xs text-emerald-400 font-bold flex items-center bg-emerald-500/10 px-4 py-2 rounded border border-emerald-500/20"><i data-lucide="lock" class="w-4 h-4 mr-2"></i> Conta Fechada (Somente Leitura)</span>' : ''}
                </div>
            `;

            if (window.lucide) window.lucide.createIcons();

            // Lógica de Auditoria
            const btnAudit = container.querySelector('#btn-audit-account');
            if (btnAudit) {
                btnAudit.addEventListener('click', async () => {
                    if (!confirm('Tem a certeza que deseja fechar esta conta? Nenhuma alteração de procedimentos poderá ser feita posteriormente.')) return;

                    try {
                        btnAudit.disabled = true;
                        btnAudit.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Auditando...';
                        if (window.lucide) window.lucide.createIcons();

                        const mirrorSnapshot = {
                            total_sh: totalSH,
                            total_sp: totalSP,
                            total_sa: totalSA,
                            total_conta: valTotalConta,
                            auditado_em: new Date(),
                            procedimentos: codigosConta
                        };

                        const docRef = doc(db, 'atendimentos_historico', data.id);
                        await updateDoc(docRef, {
                            faturamento_status: 'AUDITADA',
                            espelho_financeiro: mirrorSnapshot
                        });

                        if (typeof window.showToast === 'function') {
                            window.showToast('Conta fechada e valores registados com sucesso!', 'success');
                        }

                        // Update visual (simulado para não forçar reload imediato completo se não requisitado)
                        btnAudit.outerHTML = '<span class="text-xs text-emerald-400 font-bold flex items-center bg-emerald-500/10 px-4 py-2 rounded border border-emerald-500/20"><i data-lucide="lock" class="w-4 h-4 mr-2"></i> Conta Fechada</span>';
                        if (window.lucide) window.lucide.createIcons();

                    } catch (error) {
                        console.error("Erro ao auditar a conta:", error);
                        if (typeof window.showToast === 'function') {
                            window.showToast('Erro ao gravar a auditoria no Firestore.', 'error');
                        }
                        btnAudit.disabled = false;
                        btnAudit.innerHTML = '<i data-lucide="shield-check" class="w-5 h-5"></i> Tentar Novamente';
                        if (window.lucide) window.lucide.createIcons();
                    }
                });
            }

        } catch (error) {
            console.error("Erro ao gerar espelho da conta:", error);
            container.innerHTML = `
                <div class="p-8 text-center text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">
                    <i data-lucide="alert-triangle" class="w-8 h-8 mx-auto mb-2"></i>
                    Aconteceu um erro ao tentar processar o Espelho da Conta. Verifique se o SIGTAP está devidamente integrado.
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
        }
    }, 10); // Small delay to let the initial loading render

    return container;
}
