// Janela de conferência do LME (modelo nacional, 6 meses): já vem preenchida com o paciente, a receita e o local;
// o médico completa o que falta (anamnese, tratamento prévio, quantidades...) e imprime. Nada é gravado.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { RACAS_LME, PREENCHIDO_POR, MAX_MEDICAMENTOS, MESES, montarLme, faltandoObrigatorios, dataBR, soDigitos } from '../utils/lme.js';
import { LmeView } from './LmeView.js';
import { PrintUtils } from './PrintUtils.js';
import { searchCid10 } from '../services/cid10SearchService.js';
import { perguntar } from './dialogos.js';
import { fichasDoMedicamento, fichaPorCid, rotuloFicha } from '../utils/ceafFichas.js';
import { gruposDaLista, cidsDaLista } from '../utils/ceafLista.js';
import { blocoFichaHtml, listaImpressaHtml } from './CeafFichaView.js';

const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/**
 * ctx: { paciente: {nome, mae, peso, altura, telefone, email, cpf, cns}, medicamentos: [{nome, qtdes}], cid, config: {cnes, nomeInstituicao},
 *        medico: {nome, cns} }. Devolve uma função para fechar a janela.
 */
export function abrirLmeDialog(ctx = {}) {
    const pac = ctx.paciente || {};
    const cfg = ctx.config || {};
    const med = ctx.medico || {};
    const meds = ctx.medicamentos || [];
    const cidBruto = String(ctx.cid || '').trim();
    const cidAchado = cidBruto.match(/[A-Za-z]\d{2}(?:\.\d{1,2})?/);
    const cidCodigo = cidAchado ? cidAchado[0].toUpperCase() : '';
    const cidTexto = cidAchado ? '' : cidBruto; // texto livre do pedido vira hipótese diagnóstica

    const ov = document.createElement('div');
    ov.id = 'lme-overlay';
    ov.className = 'fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-3';
    const inp = (id, rot, val = '', extra = '') => `<label class="block"><span class="lme-rot">${rot}</span><input id="${id}" value="${esc(val)}" ${extra} class="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:ring-2 focus:ring-teal-200 outline-none"></label>`;
    const sel = (id, rot, opcoes) => `<label class="block"><span class="lme-rot">${rot}</span><select id="${id}" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5">${opcoes.map((o) => `<option value="${esc(o.v ?? o)}">${esc(o.t ?? o)}</option>`).join('')}</select></label>`;
    const col = (n, html, extra = '') => `<div class="lme-c${n}" ${extra}>${html}</div>`;
    const tit = (t) => `<div class="lme-tit">${t}</div>`;
    const linhasMed = Array.from({ length: MAX_MEDICAMENTOS }, (_, i) => `
      <div class="grid grid-cols-12 gap-1 items-center">
        <span class="col-span-12 sm:col-span-1 text-xs font-bold text-gray-500">${i + 1}</span>
        <input id="lme-med-${i}" value="${esc(meds[i]?.nome || '')}" placeholder="Medicamento, concentração e forma" class="col-span-12 sm:col-span-5 text-sm border border-gray-300 rounded px-2 py-1">
        <div class="col-span-12 sm:col-span-6 grid grid-cols-6 gap-1">${Array.from({ length: MESES }, (_, k) => `<input id="lme-q-${i}-${k}" value="${esc(meds[i]?.qtdes?.[k] || '')}" inputmode="decimal" maxlength="6" placeholder="${k + 1}º" title="Quantidade solicitada no ${k + 1}º mês" class="text-sm text-center border border-gray-300 rounded px-1 py-1">`).join('')}</div>
      </div>`).join('');
    ov.innerHTML = `
      <style>#lme-overlay .lme-g{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px 12px;align-items:end;border:1px solid #e5e7eb;border-radius:10px;padding:12px}#lme-overlay .lme-tit{grid-column:span 12;font-size:12px;font-weight:900;color:#0f766e;text-transform:uppercase}#lme-overlay .lme-rot{display:block;font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;margin-bottom:2px;line-height:1.25}#lme-overlay .lme-c2{grid-column:span 2}#lme-overlay .lme-c3{grid-column:span 3}#lme-overlay .lme-c4{grid-column:span 4}#lme-overlay .lme-c6{grid-column:span 6}#lme-overlay .lme-c8{grid-column:span 8}#lme-overlay .lme-c9{grid-column:span 9}#lme-overlay .lme-c12{grid-column:span 12}@media(max-width:700px){#lme-overlay .lme-g>*{grid-column:span 12!important}}#lme-overlay .lme-g [hidden]{display:none}</style>
      <div class="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col">
        <div class="flex items-center justify-between border-b px-4 py-3 bg-teal-50 rounded-t-xl">
          <div><div class="font-black text-gray-800">📄 LME: Laudo de Solicitação de Medicamento do Componente Especializado (SUS)</div><div class="text-[11px] text-gray-500">Modelo nacional, versão de 6 meses. Confira os dados, complete o que falta e imprima. <b>A conferir:</b> o modelo pode variar por estado; use o do seu estado se for diferente.</div></div>
          <button type="button" id="lme-x" class="text-gray-400 hover:text-gray-700 text-xl px-2" title="Fechar">✕</button>
        </div>
        <div class="overflow-y-auto p-4 space-y-4 text-sm">
          <section class="lme-g">
            ${tit('Estabelecimento (1 e 2)')}
            ${col(3, inp('lme-cnes', '1 - CNES', cfg.cnes || '', 'inputmode="numeric" maxlength="7"'))}
            ${col(9, inp('lme-estab', '2 - Estabelecimento de saúde solicitante', cfg.nomeInstituicao || ''))}
          </section>
          <section class="lme-g">
            ${tit('Paciente (3 a 6, 19 a 22)')}
            ${col(6, inp('lme-nome', '3 - Nome completo do paciente', pac.nome || ''))}
            ${col(6, inp('lme-mae', '4 - Nome da mãe', pac.mae || ''))}
            ${col(3, inp('lme-peso', '5 - Peso (kg)', pac.peso || '', 'inputmode="decimal"'))}
            ${col(3, inp('lme-altura', '6 - Altura (cm)', pac.altura || '', 'inputmode="decimal"'))}
            ${col(6, sel('lme-raca', '19 - Raça/cor/etnia', RACAS_LME))}
            ${col(12, inp('lme-etnia', '19 - Etnia (indígena)'), 'id="lme-etnia-wrap" hidden')}
            ${col(3, inp('lme-tel1', '20 - Telefone 1', pac.telefone || ''))}
            ${col(3, inp('lme-tel2', '20 - Telefone 2'))}
            ${col(2, sel('lme-doctipo', '21 - Documento', [{ v: 'CPF', t: 'CPF' }, { v: 'CNS', t: 'CNS' }]))}
            ${col(4, inp('lme-docnum', '21 - Número', pac.cpf || '', 'inputmode="numeric"'))}
            ${col(12, inp('lme-email', '22 - E-mail do paciente', pac.email || ''))}
          </section>
          <section class="space-y-1">
            <div class="flex items-center justify-between"><div class="text-xs font-black text-teal-700 uppercase">Medicamentos (7) e quantidade solicitada por mês (8)</div>
              <button type="button" id="lme-repetir" class="text-[11px] text-teal-700 hover:underline" title="Copia a quantidade do 1º mês para os meses seguintes, em todas as linhas">repetir o 1º mês nos 6 meses</button></div>
            ${meds.length ? '' : '<div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">Nenhum medicamento da receita tem o selo LME; digite abaixo.</div>'}
            <div class="space-y-1" id="lme-meds">${linhasMed}</div>
          </section>
          <section id="lme-fichas" class="border border-teal-200 rounded-lg p-3 bg-teal-50/40"></section>
          <section class="lme-g">
            ${tit('Diagnóstico e história (9 a 12)')}
            <div class="lme-c8" style="position:relative"><span class="lme-rot">9 - CID-10: pesquise por código ou nome</span>
              <input id="lme-cid-busca" autocomplete="off" placeholder="🔍 Buscar CID-10 (código ou nome)" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:ring-2 focus:ring-teal-200 outline-none">
              <div id="lme-cid-lista" class="hidden bg-white border border-gray-200 rounded-lg shadow-lg" style="position:absolute;left:0;right:0;top:100%;z-index:60;max-height:240px;overflow:auto"></div></div>
            ${col(4, inp('lme-cid', 'CID-10 no LME (só o código)', cidCodigo, 'maxlength="12" style="font-family:monospace;font-weight:700"'))}
            ${col(12, inp('lme-diag', '10 - Hipótese diagnóstica (editável)', ctx.diagnostico || cidTexto))}
            ${col(12, `<label class="block"><span class="lme-rot">11 - Resumo clínico / justificativa (anamnese)</span><textarea id="lme-anam" rows="9" style="min-height:11rem" class="w-full text-sm border border-gray-300 rounded px-3 py-2 resize-y focus:ring-2 focus:ring-teal-200 outline-none" placeholder="Quadro clínico, evolução, exames, tratamentos anteriores e motivo da solicitação"></textarea></label>`)}
            ${col(6, sel('lme-trat', '12 - Tratamento prévio ou em tratamento?', [{ v: '', t: '(escolha)' }, { v: 'NAO', t: 'Não' }, { v: 'SIM', t: 'Sim, relatar' }]))}
            ${col(6, sel('lme-inc', '13 - Paciente incapaz (Código Civil, arts. 3º e 4º)?', [{ v: '', t: '(escolha)' }, { v: 'NAO', t: 'Não' }, { v: 'SIM', t: 'Sim, indicar responsável' }]))}
            ${col(12, inp('lme-trat-rel', '12 - Relato do tratamento'), 'id="lme-trat-wrap" hidden')}
            ${col(12, inp('lme-resp', '13 - Nome do responsável'), 'id="lme-inc-wrap" hidden')}
          </section>
          <section class="lme-g">
            ${tit('Médico solicitante (14 a 16) e quem preencheu (18)')}
            ${col(8, inp('lme-medico', '14 - Nome do médico', med.nome || ''))}
            ${col(4, inp('lme-medcns', '15 - CNS do médico', med.cns || (() => { try { return localStorage.getItem('apacMedicoCns') || ''; } catch { return ''; } })(), 'inputmode="numeric" maxlength="15"'))}
            ${col(4, inp('lme-data', '16 - Data da solicitação', hojeISO(), 'type="date"'))}
            ${col(12, `${inp('lme-conselho', '17 - Conselho e número (usado no carimbo de identificação)', med.conselho || '')}<label class="mt-1 text-xs text-gray-600 flex items-center gap-2"><input type="checkbox" class="sw" id="lme-carimbo" checked> Imprimir carimbo de identificação no campo 17 (nome, Médico, conselho e CNS, em letra pequena). Desligue se usar carimbo físico.</label>`)}
            ${col(8, sel('lme-por', '18 - Campos do paciente preenchidos por', PREENCHIDO_POR))}
            ${col(8, inp('lme-pornome', '18 - Outro: nome'), 'id="lme-por-wrap" hidden')}
            ${col(4, inp('lme-porcpf', '18 - Outro: CPF', '', 'inputmode="numeric" maxlength="11"'), 'id="lme-porcpf-wrap" hidden')}
          </section>
          <div class="text-[11px] text-gray-400">As assinaturas (17 e 23) ficam em branco, para assinar à mão. Os documentos que o PCDT da doença exige (relatório, exames, termo de esclarecimento) não são gerados aqui. Nada disso é gravado; o laudo só é impresso.</div>
        </div>
        <div class="flex items-center justify-end gap-3 border-t px-4 py-3 bg-gray-50 rounded-b-xl">
          <label class="mr-auto text-xs text-gray-600 flex items-center gap-1.5" title="Desmarque para imprimir só os dados, em LME já impresso"><input type="checkbox" class="sw" id="lme-fundo" checked> Imprimir com o formulário de fundo</label>
          <button type="button" id="lme-cancel" class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium">Cancelar</button>
          <button type="button" id="lme-print" class="px-5 py-2 bg-teal-700 text-white font-bold rounded-lg shadow hover:bg-teal-800 flex items-center gap-2">🖨️ IMPRIMIR LME</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector('#' + id);
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', onKey, true);
    q('lme-x').onclick = fechar; q('lme-cancel').onclick = fechar;

    const mostrar = () => {
        q('lme-etnia-wrap').hidden = q('lme-raca').value !== 'Indígena';
        q('lme-trat-wrap').hidden = q('lme-trat').value !== 'SIM';
        q('lme-inc-wrap').hidden = q('lme-inc').value !== 'SIM';
        q('lme-por-wrap').hidden = q('lme-porcpf-wrap').hidden = q('lme-por').value !== 'Outro';
    };
    ov.addEventListener('change', mostrar);
    // CPF e CNS do paciente: cada tipo guarda o seu número
    const docs = { CPF: pac.cpf || '', CNS: pac.cns || '' };
    let tipoAtual = 'CPF';
    q('lme-doctipo').onchange = () => { docs[tipoAtual] = q('lme-docnum').value; tipoAtual = q('lme-doctipo').value; q('lme-docnum').value = docs[tipoAtual] || ''; };
    q('lme-docnum').oninput = () => { docs[tipoAtual] = q('lme-docnum').value; };
    q('lme-medcns').oninput = () => { try { localStorage.setItem('apacMedicoCns', soDigitos(q('lme-medcns').value)); } catch { /* sem armazenamento: segue */ } };
    // Documentos exigidos (ficha da SES-SP do medicamento): escolhe a ficha pelo CID digitado; o médico vê grupo, dose, CIDs e a lista de documentos
    let fichaId = ''; let quando = 'primeira';
    const ativoDaLinha = (i) => { const v = q(`lme-med-${i}`).value.trim(); return (meds[i] && v === meds[i].nome && meds[i].ativo) ? meds[i].ativo : v; };
    const fichasAtuais = () => {
        const vistos = new Set(); const r = [];
        for (let i = 0; i < MAX_MEDICAMENTOS; i++) for (const f of fichasDoMedicamento(ativoDaLinha(i))) if (!vistos.has(f.id)) { vistos.add(f.id); r.push(f); }
        return r;
    };
    const desenharFichas = (escolher = false) => {
        const box = q('lme-fichas'); const fichas = fichasAtuais();
        if (!fichas.length) {
            const ativos = [...new Set(Array.from({ length: MAX_MEDICAMENTOS }, (_, i) => ativoDaLinha(i)).filter(Boolean))];
            const grupos = [...new Set(ativos.flatMap((a) => gruposDaLista(a)))]; const cids = [...new Set(ativos.flatMap((a) => cidsDaLista(a)))].sort();
            box.innerHTML = '<div class="text-xs text-gray-500">Sem ficha de documentos para este medicamento (por enquanto só algumas fichas da SES-SP foram importadas).</div>'
                + (grupos.length ? `<div class="text-[11px] mt-1"><b>Lista do Ministério (2022, a conferir):</b> grupo ${esc(grupos.join(' / '))}. <b>CIDs do PCDT</b> (clique para usar): ${cids.map((c) => `<button type="button" data-cid="${esc(c)}" class="px-1.5 py-0.5 mr-0.5 mb-0.5 border border-gray-300 rounded hover:bg-teal-100 font-mono">${esc(c)}</button>`).join('')}</div>` : '');
            box.querySelectorAll('[data-cid]').forEach((b) => { b.onclick = () => { q('lme-cid').value = b.dataset.cid; }; });
            return;
        }
        const porCid = fichaPorCid(fichas, q('lme-cid').value);
        if (escolher || !fichas.some((f) => f.id === fichaId)) fichaId = (porCid || fichas[0]).id;
        const f = fichas.find((x) => x.id === fichaId);
        box.innerHTML = `
          <div class="flex flex-wrap items-center gap-2 mb-2"><div class="text-xs font-black text-teal-700 uppercase">Documentos exigidos (SES-SP, a conferir)</div>
            <select id="lme-ficha" class="text-xs border border-gray-300 rounded px-1.5 py-1 max-w-full">${fichas.map((x) => `<option value="${esc(x.id)}" ${x.id === fichaId ? 'selected' : ''}>${esc(rotuloFicha(x))}</option>`).join('')}</select>
            <select id="lme-quando" class="text-xs border border-gray-300 rounded px-1.5 py-1"><option value="primeira" ${quando === 'primeira' ? 'selected' : ''}>1ª solicitação</option><option value="renovacao" ${quando === 'renovacao' ? 'selected' : ''}>Renovação</option></select>
            <button type="button" id="lme-lista-imp" class="text-xs px-2 py-1 border border-teal-300 text-teal-700 rounded hover:bg-teal-50" title="Imprime a lista de documentos para o paciente levar à farmácia">🖨 Imprimir lista</button></div>
          <div class="text-[11px] mb-2"><b>CIDs contemplados</b> (clique para usar no LME): ${f.cids.map((c) => `<button type="button" data-cid="${esc(c)}" class="px-1.5 py-0.5 mr-0.5 mb-0.5 border border-gray-300 rounded hover:bg-teal-100 font-mono">${esc(c)}</button>`).join('')}</div>
          ${blocoFichaHtml(f, quando)}`;
        box.querySelector('#lme-ficha').onchange = (e) => { fichaId = e.target.value; desenharFichas(); };
        box.querySelector('#lme-quando').onchange = (e) => { quando = e.target.value; desenharFichas(); };
        box.querySelector('#lme-lista-imp').onclick = () => PrintUtils.openPrintWindow(listaImpressaHtml(f, quando, { paciente: q('lme-nome').value }));
        box.querySelectorAll('[data-cid]').forEach((b) => { b.onclick = () => { q('lme-cid').value = b.dataset.cid; if (!q('lme-diag').value.trim()) q('lme-diag').value = f.condicao; }; });
    };
    // Busca de CID-10 (padrão do site): escolher na lista põe o código no LME e a descrição na hipótese diagnóstica (se estiver vazia)
    {
        const busca = q('lme-cid-busca'); const lista = q('lme-cid-lista'); let timer = null; let seq = 0;
        const fechar = () => lista.classList.add('hidden');
        busca.addEventListener('input', () => {
            clearTimeout(timer); const termo = busca.value.trim();
            if (termo.length < 2) return fechar();
            timer = setTimeout(async () => {
                const mine = ++seq;
                try {
                    const rows = await searchCid10(termo); if (mine !== seq) return;
                    lista.innerHTML = rows.length ? '' : '<div class="px-3 py-2 text-gray-400 text-xs">Nenhum resultado. Digite o código no campo ao lado.</div>';
                    rows.forEach((r) => {
                        const el = document.createElement('div');
                        el.className = 'px-3 py-2 hover:bg-teal-50 cursor-pointer border-b border-gray-100 text-xs';
                        el.innerHTML = `<span class="font-mono font-bold text-teal-700">${esc(r.code)}</span> <span class="ml-1 text-gray-700">${esc(r.name)}</span>`;
                        el.onmousedown = (e) => {
                            e.preventDefault();
                            q('lme-cid').value = String(r.code).toUpperCase();
                            if (!q('lme-diag').value.trim()) q('lme-diag').value = r.name || '';
                            q('lme-cid').dispatchEvent(new Event('input'));
                            busca.value = ''; fechar();
                        };
                        lista.appendChild(el);
                    });
                    lista.classList.remove('hidden');
                } catch { lista.innerHTML = '<div class="px-3 py-2 text-red-500 text-xs">Não foi possível buscar agora. Digite o código ao lado.</div>'; lista.classList.remove('hidden'); }
            }, 300);
        });
        busca.addEventListener('blur', () => setTimeout(fechar, 150));
        busca.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } });
    }
    for (let i = 0; i < MAX_MEDICAMENTOS; i++) q(`lme-med-${i}`).addEventListener('input', () => desenharFichas());
    q('lme-cid').addEventListener('input', () => { const f = fichaPorCid(fichasAtuais(), q('lme-cid').value); if (f && f.id !== fichaId) { fichaId = f.id; desenharFichas(); } });
    desenharFichas(true);

    q('lme-repetir').onclick = () => {
        for (let i = 0; i < MAX_MEDICAMENTOS; i++) { const v = q(`lme-q-${i}-0`).value; if (v) for (let k = 1; k < MESES; k++) q(`lme-q-${i}-${k}`).value = v; }
    };

    const montar = () => montarLme({
        estabelecimento: { cnes: q('lme-cnes').value, nome: q('lme-estab').value },
        paciente: { nome: q('lme-nome').value, mae: q('lme-mae').value, peso: q('lme-peso').value, altura: q('lme-altura').value },
        medicamentos: Array.from({ length: MAX_MEDICAMENTOS }, (_, i) => ({ nome: q(`lme-med-${i}`).value, qtdes: Array.from({ length: MESES }, (_, k) => q(`lme-q-${i}-${k}`).value) })),
        cid: q('lme-cid').value, diagnostico: q('lme-diag').value, anamnese: q('lme-anam').value,
        tratamentoPrevio: { resposta: q('lme-trat').value, relato: q('lme-trat-rel').value },
        incapaz: { resposta: q('lme-inc').value, responsavel: q('lme-resp').value },
        medico: { nome: q('lme-medico').value, cns: q('lme-medcns').value, data: dataBR(q('lme-data').value), conselho: q('lme-conselho').value, carimbo: q('lme-carimbo').checked },
        preenchidoPor: { tipo: q('lme-por').value, nome: q('lme-pornome').value, cpf: q('lme-porcpf').value },
        extras: { raca: q('lme-raca').value, etnia: q('lme-etnia').value, telefone1: q('lme-tel1').value, telefone2: q('lme-tel2').value, documentoTipo: q('lme-doctipo').value, documentoNumero: q('lme-docnum').value, email: q('lme-email').value },
    });
    q('lme-print').onclick = async () => {
        const lme = montar();
        const falta = faltandoObrigatorios(lme);
        if (falta.length) {
            const ok = await perguntar('Campos obrigatórios em branco', `O formulário marca como obrigatórios:\n• ${falta.join('\n• ')}\n\nImprimir assim mesmo?`, { confirmar: 'Imprimir assim mesmo', cancelar: 'Voltar e completar' });
            if (!ok) return;
        }
        PrintUtils.openPrintWindow(LmeView.getPrintHTML(lme, { fundo: q('lme-fundo').checked }));
    };
    mostrar();
    return fechar;
}
