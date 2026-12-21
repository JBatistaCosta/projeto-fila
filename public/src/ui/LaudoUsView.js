// Tela da aba "Laudos US" (módulo do médico): lista de exames e formulário por órgão.
// Só gera HTML (sem Firebase), para ter teste (LaudoUsView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { ESTADOS, MAX, normalizarEstado, medidasPreenchidas, podeTabela, temLateralidade, lateralidadeDoLaudo, temLesoes, textoOrgao, tituloLaudo } from '../utils/laudoUs.js';
import { REFERENCIAS_LAUDO_US } from '../data/laudosUs.js';
import { LEXICO_BIRADS, temLexico, normalizarLexico } from '../utils/lexicoBirads.js';
import { TIRADS, BIRADS_US, calcularTirads } from '../utils/classificacaoUs.js';
import { CAMPOS_ECG, MORFOLOGIAS_ECG, GRUPOS_MORFOLOGIA, VELOCIDADES, GANHOS, unidadeCampo, analisarEcg } from '../utils/ecgCriterios.js';

const ROTULO_GRUPO = { geral: 'Exames gerais', segmentar: 'Exames segmentares', obstetricia: 'Obstetrícia', radiografia: 'Radiografias osteoarticulares', eletrocardiograma: 'Eletrocardiograma' };

export function htmlListaModelosLaudo(modelos) {
    const grupos = Object.keys(ROTULO_GRUPO).filter((g) => modelos.some((m) => m.grupo === g));
    return grupos.map((g) => `<h3 style="margin:14px 0 6px;font-size:13px">${ROTULO_GRUPO[g]}</h3><div class="locais">${modelos.filter((m) => m.grupo === g).map((m) => `
        <div class="local"><div><b>${esc(m.titulo)}</b><span>${m.orgaos.length} estrutura(s)${m.status === 'a_conferir' ? ' · texto a conferir' : ''}</span></div>
            <div class="linhas" style="margin:0"><button class="btn prim" data-us-novo="${esc(m.id)}">Novo laudo</button>
                <button class="btn" data-usm-copiar="${esc(m.id)}" title="Cria uma cópia para você editar as frases">Copiar para editar</button></div></div>`).join('')}</div>`).join('');
}

/** Texto do cálculo (volume...) de um órgão, ou vazio enquanto faltam medidas. */
export function htmlCalculo(o, e, c, ctx = {}) {
    const r = medidasPreenchidas(o, e, ctx).find((x) => x.calculado && x.rotulo === c.rotulo);
    return r ? `${esc(r.rotulo)}: <b>${esc(r.valor)}${r.unid ? ' ' + esc(r.unid) : ''}</b> (calculado)` : '';
}

function htmlMedida(o, e, m) {
    const rotulo = `${esc(m.rotulo)}${m.unid ? ` (${esc(m.unid)})` : ''}`;
    const id = `data-us-medida="${esc(o.id)}:${esc(m.id)}"`;
    if (m.data) return `<label class="campo" style="min-width:140px">${rotulo}<input type="date" ${id} value="${esc(e.medidas[m.id] || '')}" style="max-width:150px"></label>`;
    return `<label class="campo" style="min-width:110px">${rotulo}<input ${id} data-num="${m.int ? 'int' : 'dec'}" inputmode="${m.int ? 'numeric' : 'decimal'}" maxlength="${MAX.medida}" value="${esc(e.medidas[m.id] || '')}" style="max-width:100px"></label>`;
}

/** Registro estruturado de nódulos/lesões de uma estrutura marcada como alterada (local, 3 medidas em mm e características). */
export function htmlLesoes(o, e) {
    const campo = (i, k, rot, extra = '') => `<label class="campo" style="${k === 'local' || k === 'carac' ? 'min-width:150px;flex:1' : 'min-width:70px'}">${rot}<input data-us-les="${esc(o.id)}:${i}:${k}" ${extra} value="${esc(e.lesoes[i][k] || '')}" ${k === 'local' || k === 'carac' ? `maxlength="${k === 'local' ? MAX.lesaoLocal : MAX.lesaoCarac}"` : `data-num="dec" inputmode="decimal" maxlength="${MAX.medida}" style="max-width:80px"`}></label>`;
    const lexico = (i) => {
        if (!temLexico(o)) return '';
        const lex = normalizarLexico(e.lesoes[i].lexico);
        const campos = LEXICO_BIRADS.map((c) => c.multi
            ? `<fieldset style="border:1px solid #e2e8f0;border-radius:6px;padding:2px 8px;margin:0"><legend style="font-size:11px">${esc(c.nome)}</legend>${c.opcoes.map(([v, r]) => `<label style="margin-right:8px;font-size:12px"><input type="checkbox" data-us-lex-m="${esc(o.id)}:${i}:${v}" ${(lex[c.id] || []).includes(v) ? 'checked' : ''}> ${esc(r)}</label>`).join('')}</fieldset>`
            : `<label class="campo" style="min-width:120px">${esc(c.nome)}<select data-us-lex="${esc(o.id)}:${i}:${c.id}"><option value="">—</option>${c.opcoes.map(([v, r]) => `<option value="${v}" ${lex[c.id] === v ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>`).join('');
        return `<div class="linhas" style="gap:8px;margin:0 0 6px 28px;align-items:end;flex-wrap:wrap" title="Léxico de ultrassom do ACR BI-RADS 2013 (só terminologia)">${campos}</div>`;
    };
    const linhas = (e.lesoes || []).map((l, i) => `<div class="linhas" style="gap:8px;margin:4px 0;align-items:end"><b style="min-width:20px">${i + 1}</b>
        ${campo(i, 'local', 'Local')}${campo(i, 'comp', 'Comp. (mm)')}${campo(i, 'larg', 'Larg. (mm)')}${campo(i, 'ap', 'AP (mm)')}${campo(i, 'carac', 'Características')}
        <button class="btn" data-us-les-del="${esc(o.id)}:${i}" title="Remover esta lesão">✕</button></div>${lexico(i)}`).join('');
    return `<div style="margin:8px 0" data-us-lesoes="${esc(o.id)}"><b style="font-size:12px">Nódulos e lesões</b> <span class="ajuda">(a numeração serve para comparar com exames anteriores)</span>${linhas}
        ${(e.lesoes || []).length < MAX.lesoes ? `<button class="btn" data-us-les-add="${esc(o.id)}">+ Lesão</button>` : ''}</div>`;
}

/** Tabela "Comparação com exames anteriores" (só números e diferença, sem interpretação). */
export function htmlComparacao(cmp, { nAnteriores = 0 } = {}) {
    if (!nAnteriores) return '<p class="ajuda" style="margin:6px 0 0">Não há exame anterior deste paciente com este mesmo modelo no histórico.</p>';
    const cab = (extra) => `<tr><th style="text-align:left">${extra}</th>${cmp.colunas.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Diferença para o anterior</th></tr>`;
    const tabela = (titulo, linhas) => (linhas.length ? `<table class="tabela-cmp" style="border-collapse:collapse;width:100%;font-size:12px;margin:6px 0"><thead>${cab(titulo)}</thead><tbody>${linhas.join('')}</tbody></table>` : '');
    const tds = (vs) => vs.map((v) => `<td style="border-top:1px solid #e2e8f0;padding:3px 6px;text-align:center">${v ? esc(v) : '—'}</td>`).join('');
    const med = cmp.medidas.map((m) => `<tr><td style="border-top:1px solid #e2e8f0;padding:3px 6px">${esc(m.orgao)}: ${esc(m.rotulo)}${m.unid ? ` (${esc(m.unid)})` : ''}</td>${tds(m.valores)}<td style="border-top:1px solid #e2e8f0;padding:3px 6px;text-align:center"><b>${esc(m.variacao)}</b></td></tr>`);
    const les = cmp.lesoes.map((l) => `<tr><td style="border-top:1px solid #e2e8f0;padding:3px 6px">${esc(l.orgao)}: lesão ${l.numero}</td>${tds(l.itens)}<td style="border-top:1px solid #e2e8f0;padding:3px 6px;text-align:center"><b>${esc(l.variacao)}</b></td></tr>`);
    const corpo = tabela('Medidas', med) + tabela('Nódulos e lesões', les);
    return `${corpo || '<p class="ajuda" style="margin:6px 0 0">Ainda não há valores em comum para comparar (digite as medidas deste exame).</p>'}
        <p class="ajuda">Só mostra os números e a diferença. A interpretação é sua. Lesões são ligadas pelo número da lista.</p>`;
}

function htmlOrgao(o, e, ctx = {}) {
    const alt = e.estado === 'alterado';
    const estados = ESTADOS.map(([k, n]) => `<label style="font-weight:400;margin-right:12px"><input type="radio" name="us-est-${esc(o.id)}" data-us-estado="${esc(o.id)}" value="${k}" ${e.estado === k ? 'checked' : ''}> ${n}</label>`).join('');
    const medidas = (o.medidas || []).length ? `${o.ajuda ? `<p class="ajuda" style="margin:6px 0 0">${esc(o.ajuda)}</p>` : ''}<div class="linhas" style="gap:10px;margin:6px 0">${o.medidas.map((m) => htmlMedida(o, e, m)).join('')}
        ${(o.calculos || []).map((c) => `<span class="ajuda" data-us-calc="${esc(o.id)}:${esc(c.id)}" style="align-self:end;margin:0 0 6px">${htmlCalculo(o, e, c, ctx)}</span>`).join('')}</div>` : '';
    const opcoes = alt ? `<div style="margin:6px 0">${temLesoes(o) ? htmlLesoes(o, e) : ''}${(o.opcoes || []).map((op) => `
        <label style="display:block;font-weight:400;margin:2px 0"><input type="checkbox" data-us-opcao="${esc(o.id)}:${esc(op.id)}" ${e.opcoes.includes(op.id) ? 'checked' : ''}> ${esc(op.rotulo)}</label>`).join('')}
        <label class="campo largo">Descrição livre deste órgão<textarea data-us-livre="${esc(o.id)}" rows="2" maxlength="${MAX.livre}" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(e.livre)}</textarea></label></div>`
        : (e.estado === 'normal' ? `<p class="ajuda" style="margin:4px 0">${esc(o.normal)}</p>` : '');
    const final = e.estado === 'nao' ? '' : `<label class="campo largo" style="margin-top:6px">Texto que vai no laudo <span class="ajuda" style="margin:0">${e.textoEditado ? '(escrito por você; não muda mais sozinho)' : '(montado automaticamente; pode editar)'}</span>
        <textarea data-us-texto="${esc(o.id)}" data-editado="${e.textoEditado ? '1' : '0'}" rows="3" maxlength="${MAX.textoFinal}" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(textoOrgao(o, e, { ...ctx, soProsa: true }))}</textarea></label>
        ${e.textoEditado ? `<button class="btn" data-us-texto-reset="${esc(o.id)}">Refazer texto automático</button>` : ''}`;
    const tab = e.estado !== 'nao' && podeTabela(o) ? `<label style="display:flex;gap:8px;align-items:center;font-size:12px;color:#334155;margin-top:6px" title="Liga: as medidas desta estrutura saem em tabela no laudo impresso e no texto copiado. Desliga: texto corrido."><input type="checkbox" class="sw" data-us-tabela="${esc(o.id)}" ${(e.tabela ?? ctx.tabela) ? 'checked' : ''}> Mostrar valores como tabela</label>` : '';
    return `<div class="local" style="display:block"><b>${esc(o.nome)}</b><div style="margin-top:4px">${estados}</div>${opcoes}${e.estado === 'nao' ? '' : medidas}${tab}${final}</div>`;
}

/** Classificações do exame (TI-RADS por pontos; BI-RADS por categoria). Só aparece nos modelos que declaram `classificacoes`. */
export function htmlClassificacoes(modelo, est) {
    const ids = modelo.classificacoes || [];
    if (!ids.length) return '';
    const cl = est.classificacoes || {};
    let h = '';
    if (ids.includes('tirads')) {
        const t = cl.tirads || {};
        const r = calcularTirads(t);
        h += `<div class="local" style="display:block"><b>${esc(TIRADS.nome)}</b> <span class="ajuda" style="margin:0">(escolha os achados do nódulo; o sistema só soma os pontos)</span>
            <div class="linhas" style="gap:10px;margin:6px 0">${TIRADS.criterios.map((c) => c.multi
        ? `<div><div class="ajuda" style="margin:0">${esc(c.nome)}</div>${c.opcoes.map((o) => `<label style="display:block;font-weight:400"><input type="checkbox" data-us-tirads-multi="${esc(c.id)}:${esc(o.id)}" ${(t[c.id] || []).includes(o.id) ? 'checked' : ''}> ${esc(o.rotulo)} (${o.pontos})</label>`).join('')}</div>`
        : `<label class="campo">${esc(c.nome)}<select data-us-tirads="${esc(c.id)}"><option value="">—</option>${c.opcoes.map((o) => `<option value="${esc(o.id)}" ${t[c.id] === o.id ? 'selected' : ''}>${esc(o.rotulo)} (${o.pontos})</option>`).join('')}</select></label>`).join('')}</div>
            <p class="ajuda" style="margin:4px 0" id="us-tirads-res">${r ? `<b>${esc(r.tr)} · ${esc(r.nome)}</b> · ${r.total} ponto(s)` : 'Preencha todos os critérios para ver o nível.'}</p></div>`;
    }
    if (ids.includes('birads')) {
        h += `<div class="local" style="display:block"><label class="campo largo"><b>${esc(BIRADS_US.nome)}</b> · categoria de avaliação (escolhida por você)
            <select data-us-birads><option value="">— não informar —</option>${BIRADS_US.categorias.map((c) => `<option value="${esc(c.id)}" ${cl.birads === c.id ? 'selected' : ''}>${esc(c.rotulo)}</option>`).join('')}</select></label></div>`;
    }
    return h;
}

/** Bloco recolhível "Referências bibliográficas" do exame (não vai para a impressão). */
export function htmlReferencias(modelo) {
    const refs = (modelo.referencias || []).map((id) => REFERENCIAS_LAUDO_US.find((r) => r.id === id)).filter(Boolean);
    const itens = refs.length
        ? `<ul style="margin:6px 0 0;padding-left:18px">${refs.map((r) => `<li style="margin:4px 0">${esc(r.citacao)} ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">link</a> ` : ''}<span class="ajuda">(${esc(r.uso)})</span></li>`).join('')}</ul>`
        : '';
    return `<details class="hist" style="margin-top:12px"><summary><b>Referências bibliográficas</b></summary>${itens}
        <p class="ajuda" style="margin-top:6px">As frases de normalidade, achados e impressões são texto de partida a conferir e não têm fonte própria. As referências acima sustentam as fórmulas e a estrutura do exame. Fórmulas de volume e idade gestacional são só cálculo: a interpretação é do médico.</p></details>`;
}


/** Resultado dos critérios do ECG (sugestões marcáveis + avisos). */
export function htmlAnaliseEcg(ecg) {
    const r = analisarEcg(ecg);
    if (!r.sugestoes.length && !r.avisos.length) return '<p class="ajuda" style="margin:6px 0 0">Digite os valores medidos no traçado; os critérios atendidos aparecem aqui.</p>';
    const lin = r.sugestoes.map((x) => `<label style="display:block;font-weight:400;margin:4px 0">${x.opcao ? `<input type="checkbox" data-ecg-sug="${esc(x.id)}" checked> ` : '• '}<b>${esc(x.texto)}</b> <span class="ajuda">${esc(x.motivo)} (${esc(x.fonte)})</span></label>`).join('');
    return `${lin || '<p class="ajuda">Nenhum critério numérico atendido com os valores digitados.</p>'}${r.avisos.map((a) => `<p class="ajuda" style="margin:4px 0;color:#92400e">${esc(a)}</p>`).join('')}`;
}

/** Painel "Medidas do traçado": valores em mm do papel ou em ms e mV; os critérios da diretriz geram sugestões que o médico aplica. */
export function htmlPainelEcg(est) {
    const ecg = est.ecg; if (!ecg) return '';
    const grupos = [...new Set(CAMPOS_ECG.map((c) => c.grupo))];
    const campo = (c) => `<label class="campo" style="min-width:150px">${esc(c.rotulo)} (${esc(unidadeCampo(ecg, c))})<input data-ecg="${c.id}" ${c.t === 'grau' ? '' : 'data-num="dec"'} inputmode="decimal" maxlength="6" value="${esc(ecg.v[c.id] || '')}" style="max-width:100px"></label>`;
    const sel = (id, lista, atual, un) => `<label class="campo" style="min-width:90px">${id === 'vel' ? 'Velocidade' : 'Ganho'}<select data-ecg-${id}>${lista.map((x) => `<option value="${x}" ${x === atual ? 'selected' : ''}>${x} ${un}</option>`).join('')}</select></label>`;
    return `<details class="hist" style="margin:12px 0" open><summary><b>Medidas do traçado e critérios da diretriz</b></summary>
        <p class="ajuda" style="margin:6px 0">Informe os valores medidos em <b>mm</b> (1 mm = 1 quadradinho do papel) ou direto em <b>ms e mV</b>. O sistema converte pela velocidade e pelo ganho do papel (padrão 25 mm/s e 10 mm/mV: 1 mm = 40 ms e 0,1 mV) e confere os critérios numéricos da Diretriz SBC 2022. O resultado é <b>sugestão a conferir</b>: você escolhe o que aplicar e escreve a impressão.</p>
        <div class="linhas" style="gap:14px;align-items:flex-end">
            <div><span style="font-size:11px;font-weight:700;color:#475569">Informar em</span><div style="margin-top:3px"><label style="font-weight:400;margin-right:12px"><input type="radio" name="ecg-un" data-ecg-papel value="1" ${ecg.papel ? 'checked' : ''}> mm do papel</label><label style="font-weight:400"><input type="radio" name="ecg-un" data-ecg-papel value="0" ${ecg.papel ? '' : 'checked'}> ms e mV</label></div></div>
            ${sel('vel', VELOCIDADES, ecg.vel, 'mm/s')}${sel('ganho', GANHOS, ecg.ganho, 'mm/mV')}
            <div><span style="font-size:11px;font-weight:700;color:#475569">Sexo</span><div style="margin-top:3px"><label style="font-weight:400;margin-right:10px"><input type="radio" name="ecg-sexo" data-ecg-sexo value="M" ${ecg.sexo === 'M' ? 'checked' : ''}> M</label><label style="font-weight:400"><input type="radio" name="ecg-sexo" data-ecg-sexo value="F" ${ecg.sexo === 'F' ? 'checked' : ''}> F</label></div></div>
            <div><span style="font-size:11px;font-weight:700;color:#475569">Onda delta</span><div style="margin-top:3px">${[['', 'não avaliada'], ['ausente', 'ausente'], ['presente', 'presente']].map(([k, n]) => `<label style="font-weight:400;margin-right:10px"><input type="radio" name="ecg-delta" data-ecg-delta value="${k}" ${ecg.delta === k ? 'checked' : ''}> ${n}</label>`).join('')}</div></div>
            <label class="campo" style="min-width:80px">Idade (anos)<input data-ecg-idade data-num="int" inputmode="numeric" maxlength="3" value="${esc(ecg.idade)}" style="max-width:70px"></label><label class="campo" style="min-width:110px">Idade em dias (só se &lt; 1 ano)<input data-ecg-idadedias data-num="int" inputmode="numeric" maxlength="3" value="${esc(ecg.idadeDias)}" style="max-width:70px"></label></div>
        ${grupos.map((g) => `<h4 style="margin:10px 0 2px;font-size:12px">${esc(g)}</h4><div class="linhas" style="gap:10px">${CAMPOS_ECG.filter((c) => c.grupo === g).map(campo).join('')}</div>`).join('')}
        <h4 style="margin:10px 0 2px;font-size:12px">Morfologia e contexto vistos no traçado</h4>
        ${GRUPOS_MORFOLOGIA.map(([g, nome]) => `<div style="margin:2px 0"><span class="ajuda">${esc(nome)}:</span> ${MORFOLOGIAS_ECG.filter((x) => x.grupo === g).map((x) => `<label style="font-weight:400;margin-right:12px;display:inline-block"><input type="checkbox" data-ecg-morf="${x.id}" ${ecg.morf.includes(x.id) ? 'checked' : ''}> ${esc(x.rotulo)}</label>`).join('')}</div>`).join('')}
        <h4 style="margin:12px 0 2px;font-size:12px">Critérios atendidos</h4>
        <div id="ecg-analise">${htmlAnaliseEcg(ecg)}</div>
        <div class="linhas" style="margin-top:8px"><button class="btn" id="btn-ecg-aplicar" title="Grava as medidas nas estruturas e marca como alteradas as opções escolhidas">Aplicar ao laudo</button></div></details>`;
}

/** Escolha do lado estudado (só nos exames com estruturas por lado). O título do laudo acompanha. */
function htmlLateralidade(modelo, est) {
    if (!temLateralidade(modelo)) return '';
    const atual = lateralidadeDoLaudo(modelo, est) || 'bilateral';
    const op = [['bilateral', 'Bilateral'], ['direito', 'Direito'], ['esquerdo', 'Esquerdo']];
    return `<div style="margin:12px 0 0"><span style="font-size:11px;font-weight:700;color:#475569">Lado estudado</span><div style="margin-top:3px">${op.map(([k, n]) => `<label style="font-weight:400;margin-right:14px"><input type="radio" name="us-lado" data-us-lado value="${k}" ${atual === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
        <p class="ajuda" style="margin:2px 0 0">O lado que não for estudado fica como "Não avaliado" e o título do laudo acompanha.</p></div>`;
}

/** Formulário de um laudo: paciente, dados do exame, um bloco por órgão, comentários e impressão diagnóstica. */
export function htmlFormularioLaudo(modelo, estado, { paciente = '', pronto = true, erros = [], comparacao = '' } = {}) {
    const est = normalizarEstado(modelo, estado);
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-us-voltar">← Voltar</button><h2 style="margin:0">${esc(tituloLaudo(modelo, est))}</h2></div>
        <p class="ajuda">Cada estrutura já vem como <b>Normal</b>, com a frase padrão. Mude só o que for diferente. As frases são ponto de partida <b>a conferir</b>; o laudo é seu e você assina. Nada é gravado até imprimir.</p>
        ${erros.length ? `<div class="aviso">${erros.map(esc).join('<br>')}</div>` : ''}
        <div class="grade"><div class="largo"><span style="font-size:11px;font-weight:700;color:#475569">Paciente</span><div class="ac-wrap"><input id="us-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(paciente)}"></div></div>
            <label class="campo">Data do exame<input type="date" id="us-data" value="${esc(est.dataExame)}"></label>
            <label class="campo largo">Indicação clínica<input id="us-indicacao" maxlength="${MAX.indicacao}" value="${esc(est.indicacao)}"></label></div>
        ${htmlLateralidade(modelo, est)}
        ${htmlPainelEcg(est)}
        <h3 style="margin:14px 0 6px;font-size:13px">Achados</h3>
        <div class="locais">${modelo.orgaos.map((o) => htmlOrgao(o, est.orgaos[o.id], { dataExame: est.dataExame, tabela: est.tabela })).join('')}</div>
        <details class="hist" style="margin-top:12px" ${comparacao ? 'open' : ''}><summary><b>Comparar com exames anteriores do paciente</b></summary><div id="us-comparacao">${comparacao}</div></details>
        ${htmlClassificacoes(modelo, est)}
        <label class="campo largo" style="margin-top:10px">Comentários (opcional)<textarea id="us-comentarios" rows="2" maxlength="${MAX.comentarios}" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(est.comentarios)}</textarea></label>
        <div class="linhas" style="margin-top:10px"><h3 style="margin:0;font-size:13px">Impressão diagnóstica</h3><button class="btn" id="btn-us-sugerir" title="Preenche com as frases das opções marcadas como alteradas; você edita">Sugerir a partir dos achados</button></div>
        <textarea id="us-impressao" rows="4" maxlength="${MAX.impressao}" placeholder="Uma conclusão por linha" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(est.impressao)}</textarea>
        ${htmlReferencias(modelo)}
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="linhas" style="margin-top:10px">
            <button class="btn" id="btn-us-revisar" ${pronto ? '' : 'disabled'} title="Abre a folha final, igual à impressão, com o texto editável">👁 Revisar e editar antes de imprimir</button>
            <button class="btn prim" id="btn-us-imprimir" ${pronto ? '' : 'disabled'}>🖨 Imprimir</button>
            <button class="btn" id="btn-us-copiar">Copiar texto</button>
        </div>
    </section>`;
}
