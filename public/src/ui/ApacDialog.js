// Janela de conferência do laudo APAC: já vem preenchida com o pedido de exames; o médico completa o que falta e imprime.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { RACAS_COR, escolherProcedimentos, montarApac, MAX_SECUNDARIOS, soDigitos } from '../utils/apac.js';
import { mascaraCep } from '../utils/enderecoMedico.js';
import { faltandoPacienteApac } from '../utils/dadosSus.js';
import { perguntar } from './dialogos.js';
import { ApacView } from './ApacView.js';
import { PrintUtils } from './PrintUtils.js';

const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/**
 * ctx: { paciente: {nome, cns, sexo, nascimento, mae, telefone, endereco}, exames: [...], cid, justificativa, observacaoGeral, config, medico: {nome, cpf, conselho} }
 * Devolve uma função para fechar a janela.
 */
export function abrirApacDialog(ctx = {}) {
    const exames = ctx.exames || [];
    const pr = escolherProcedimentos(exames);
    const todos = [pr.principal, ...pr.secundarios, ...pr.excedentes].filter(Boolean);
    const cfg = ctx.config || {};
    const pac = ctx.paciente || {};
    const med = ctx.medico || {};
    const obsPadrao = [ctx.justificativa, ctx.observacaoGeral].filter(Boolean).join('\n');

    const ov = document.createElement('div');
    ov.id = 'apac-overlay';
    ov.className = 'fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-3';
    const inp = (id, rot, val = '', extra = '') => `<label class="block"><span class="block text-[10px] font-bold text-gray-500 uppercase mb-0.5">${rot}</span><input id="${id}" value="${esc(val)}" ${extra} class="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:ring-2 focus:ring-emerald-200 outline-none"></label>`;
    ov.innerHTML = `
      <div class="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col">
        <div class="flex items-center justify-between border-b px-4 py-3 bg-emerald-50 rounded-t-xl">
          <div><div class="font-black text-gray-800">📄 Laudo APAC (SUS)</div><div class="text-[11px] text-gray-500">Laudo para solicitação/autorização de procedimento ambulatorial. Confira os dados e imprima.</div></div>
          <button type="button" id="apac-x" class="text-gray-400 hover:text-gray-700 text-xl px-2" title="Fechar">✕</button>
        </div>
        <div class="overflow-y-auto p-4 space-y-4 text-sm">
          <section>
            <div class="text-xs font-black text-emerald-700 uppercase mb-1">Procedimentos (código SUS/SIGTAP)</div>
            ${todos.length ? `<div id="apac-procs" class="border rounded-lg divide-y">${todos.map((p, i) => `
              <label class="flex items-center gap-2 px-3 py-1.5 text-xs">
                <input type="radio" name="apac-principal" value="${i}" ${i === 0 ? 'checked' : ''} title="Procedimento principal">
                <input type="checkbox" data-inc="${i}" ${i <= MAX_SECUNDARIOS ? 'checked' : ''} title="Incluir no laudo">
                <span class="font-mono text-gray-500">${esc(p.codigo)}</span><span class="flex-1">${esc(p.nome)}</span>
                <span class="text-gray-400">Qtde</span><input type="number" min="1" max="999" value="1" data-qtde="${i}" class="w-14 border rounded px-1 py-0.5 text-right">
              </label>`).join('')}</div>
              <div class="text-[11px] text-gray-500 mt-1">A bolinha marca o procedimento <b>principal</b>; o formulário comporta 1 principal + ${MAX_SECUNDARIOS} secundários.</div>` : `<div class="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Nenhum exame do pedido tem código SUS (SIGTAP). Adicione exames do catálogo com código SUS e abra o laudo de novo.</div>`}
            ${pr.semCodigo.length ? `<div class="text-[11px] text-amber-700 mt-1">Sem código SUS (ficam fora do laudo): ${pr.semCodigo.map((e) => esc(e.bodyPart || e.name)).join('; ')}.</div>` : ''}
          </section>
          <section class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div class="sm:col-span-3 text-xs font-black text-emerald-700 uppercase">Paciente</div>
            ${inp('apac-prontuario', '4 - Nº do prontuário')}
            <label class="block"><span class="block text-[10px] font-bold text-gray-500 uppercase mb-0.5">8 - Raça/cor</span><select id="apac-raca" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5">${RACAS_COR.map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>
            ${inp('apac-tel', '10 - Telefone (DDD + nº)', pac.telefone || '')}
            <div class="sm:col-span-3">${inp('apac-mae', '9 - Nome da mãe', pac.mae || '')}</div>
            ${inp('apac-resp', '11 - Nome do responsável', pac.responsavel || '')}
            ${inp('apac-telresp', '12 - Telefone do responsável', pac.telefoneResp || '')}
            <div></div>
            <div class="sm:col-span-3">${inp('apac-end', '13 - Endereço (rua, nº, bairro)', pac.endereco || '')}</div>
            ${inp('apac-mun', '14 - Município de residência', pac.municipio || '')}
            ${inp('apac-ibge', '15 - Cód. IBGE do município', pac.ibge || '', 'inputmode="numeric" data-num="int" maxlength="7"')}
            <div class="grid grid-cols-2 gap-2">${inp('apac-uf', '16 - UF', pac.uf || '', 'maxlength="2"')}${inp('apac-cep', '17 - CEP', mascaraCep(pac.cep || ''), 'inputmode="numeric" maxlength="9"')}</div>
          </section>
          <section class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div class="sm:col-span-3 text-xs font-black text-emerald-700 uppercase">Justificativa</div>
            <div class="sm:col-span-3">${inp('apac-diag', '36 - Descrição do diagnóstico', '')}</div>
            ${inp('apac-cid1', '37 - CID-10 principal')}${inp('apac-cid2', '38 - CID-10 secundário')}${inp('apac-cid3', '39 - CID-10 causas associadas')}
            <label class="block sm:col-span-3"><span class="block text-[10px] font-bold text-gray-500 uppercase mb-0.5">40 - Observações</span><textarea id="apac-obs" rows="4" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5 resize-y">${esc(obsPadrao)}</textarea></label>
          </section>
          <section class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div class="sm:col-span-3 text-xs font-black text-emerald-700 uppercase">Solicitação e estabelecimento</div>
            ${inp('apac-estab', '1 - Estabelecimento solicitante', cfg.nomeInstituicao || '')}
            ${inp('apac-cnes', '2 - CNES', cfg.cnes || '', 'inputmode="numeric" data-num="int" maxlength="7"')}
            ${inp('apac-data', '42 - Data da solicitação', hojeISO(), 'type="date"')}
            ${inp('apac-medico', '41 - Profissional solicitante', med.nome || '')}
            <label class="block"><span class="block text-[10px] font-bold text-gray-500 uppercase mb-0.5">43 - Documento</span><select id="apac-doctipo" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5"><option>CPF</option><option>CNS</option></select></label>
            ${inp('apac-docnum', '44 - Nº do documento do profissional', med.cpf || '', 'inputmode="numeric"')}
            <div class="sm:col-span-3">${inp('apac-conselho', '45 - Conselho e número (usado no carimbo de identificação)', med.conselho || '')}<label class="mt-1 text-xs text-gray-600 flex items-center gap-1.5"><input type="checkbox" id="apac-carimbo" checked> Imprimir carimbo de identificação no campo 45 (linha de assinatura, nome, Médico e conselho, em letra pequena). Desmarque se usar carimbo físico.</label></div>
          </section>
          <div class="text-[11px] text-gray-400">Campos de autorização (46 a 53) e estabelecimento executante (54 e 55) ficam em branco: são preenchidos pelo autorizador do SUS. Nada disso é gravado; o laudo só é impresso.</div>
        </div>
        <div class="flex items-center justify-end gap-3 border-t px-4 py-3 bg-gray-50 rounded-b-xl">
          <label class="mr-auto text-xs text-gray-600 flex items-center gap-1.5" title="Desmarque para imprimir só os dados, em formulário APAC já impresso"><input type="checkbox" class="sw" id="apac-fundo" checked> Imprimir com o formulário de fundo</label>
          <button type="button" id="apac-cancel" class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium">Cancelar</button>
          <button type="button" id="apac-print" class="px-5 py-2 bg-emerald-700 text-white font-bold rounded-lg shadow hover:bg-emerald-800 flex items-center gap-2" ${todos.length ? '' : 'disabled style="opacity:.5"'}>🖨️ IMPRIMIR LAUDO APAC</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector('#' + id);
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', onKey, true);
    q('apac-x').onclick = fechar; q('apac-cancel').onclick = fechar;

    // CID: valores iniciais a partir do campo CID do pedido
    const base = montarApac({ cid: ctx.cid || '' });
    q('apac-diag').value = base.diagnostico; q('apac-cid1').value = base.cidPrincipal; q('apac-cid2').value = base.cidSecundario;

    // CPF e CNS do médico: cada tipo guarda o seu número (o CNS digitado fica neste aparelho)
    const docs = { CPF: q('apac-docnum').value, CNS: med.cns || (() => { try { return localStorage.getItem('apacMedicoCns') || ''; } catch { return ''; } })() };
    let tipoAtual = q('apac-doctipo').value;
    q('apac-doctipo').onchange = () => {
        docs[tipoAtual] = q('apac-docnum').value;
        tipoAtual = q('apac-doctipo').value;
        q('apac-docnum').value = docs[tipoAtual] || '';
    };
    q('apac-docnum').oninput = () => { docs[tipoAtual] = q('apac-docnum').value; if (tipoAtual === 'CNS') { try { localStorage.setItem('apacMedicoCns', soDigitos(q('apac-docnum').value)); } catch {} } };

    q('apac-print').onclick = async () => {
        const marcados = todos.map((p, i) => ({ ...p, qtde: Number(ov.querySelector(`[data-qtde="${i}"]`)?.value) || 1, _i: i })).filter((p) => ov.querySelector(`[data-inc="${p._i}"]`)?.checked);
        if (!marcados.length) { alert_('Marque pelo menos um procedimento.'); return; }
        const escolhido = Number(ov.querySelector('input[name="apac-principal"]:checked')?.value ?? 0);
        const principal = marcados.find((p) => p._i === escolhido) || marcados[0];
        const resto = marcados.filter((p) => p !== principal);
        const apac = montarApac({
            estabelecimento: { nome: q('apac-estab').value, cnes: q('apac-cnes').value },
            paciente: { nome: pac.nome, cns: pac.cns, sexo: pac.sexo, nascimento: pac.nascimento, mae: q('apac-mae').value },
            procedimentos: { principal, secundarios: resto.slice(0, MAX_SECUNDARIOS) },
            diagnostico: q('apac-diag').value, observacoes: q('apac-obs').value,
            solicitante: { nome: q('apac-medico').value, data: q('apac-data').value, documento: q('apac-doctipo').value, numero: soDigitos(q('apac-docnum').value), conselho: q('apac-conselho').value, carimbo: q('apac-carimbo').checked },
            extras: { prontuario: q('apac-prontuario').value, raca: q('apac-raca').value, telefone: q('apac-tel').value, responsavel: q('apac-resp').value, telefoneResp: q('apac-telresp').value, endereco: q('apac-end').value, municipio: q('apac-mun').value, ibge: q('apac-ibge').value, uf: q('apac-uf').value, cep: q('apac-cep').value, cidPrincipal: q('apac-cid1').value, cidSecundario: q('apac-cid2').value, cidAssociadas: q('apac-cid3').value },
        });
        const falta = faltandoPacienteApac(apac);
        if (falta.length) {
            const ok = await perguntar('Dados do paciente em branco', `O formulário APAC exige do paciente:\n• ${falta.join('\n• ')}\n\nCompletar no cadastro do paciente (aba Pacientes) ou nos campos acima. Imprimir assim mesmo?`, { confirmar: 'Imprimir assim mesmo', cancelar: 'Voltar e completar' });
            if (!ok) return;
        }
        if (resto.length > MAX_SECUNDARIOS) alert_(`O formulário comporta ${MAX_SECUNDARIOS} procedimentos secundários; os demais ficaram de fora. Emita outro laudo para eles.`);
        PrintUtils.openPrintWindow(ApacView.getPrintHTML(apac, { fundo: q('apac-fundo').checked }));
    };
    function alert_(msg) { import('./toast.js').then(({ Toast }) => Toast.error(msg)).catch(() => {}); }
    return fechar;
}
