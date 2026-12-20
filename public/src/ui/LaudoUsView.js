// Tela da aba "Laudos US" (módulo do médico): lista de exames e formulário por órgão.
// Só gera HTML (sem Firebase), para ter teste (LaudoUsView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { ESTADOS, MAX, normalizarEstado, medidasPreenchidas } from '../utils/laudoUs.js';
import { REFERENCIAS_LAUDO_US } from '../data/laudosUs.js';

const ROTULO_GRUPO = { geral: 'Exames gerais', segmentar: 'Exames segmentares', obstetricia: 'Obstetrícia' };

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

function htmlOrgao(o, e, ctx = {}) {
    const alt = e.estado === 'alterado';
    const estados = ESTADOS.map(([k, n]) => `<label style="font-weight:400;margin-right:12px"><input type="radio" name="us-est-${esc(o.id)}" data-us-estado="${esc(o.id)}" value="${k}" ${e.estado === k ? 'checked' : ''}> ${n}</label>`).join('');
    const medidas = (o.medidas || []).length ? `${o.ajuda ? `<p class="ajuda" style="margin:6px 0 0">${esc(o.ajuda)}</p>` : ''}<div class="linhas" style="gap:10px;margin:6px 0">${o.medidas.map((m) => htmlMedida(o, e, m)).join('')}
        ${(o.calculos || []).map((c) => `<span class="ajuda" data-us-calc="${esc(o.id)}:${esc(c.id)}" style="align-self:end;margin:0 0 6px">${htmlCalculo(o, e, c, ctx)}</span>`).join('')}</div>` : '';
    const opcoes = alt ? `<div style="margin:6px 0">${(o.opcoes || []).map((op) => `
        <label style="display:block;font-weight:400;margin:2px 0"><input type="checkbox" data-us-opcao="${esc(o.id)}:${esc(op.id)}" ${e.opcoes.includes(op.id) ? 'checked' : ''}> ${esc(op.rotulo)}</label>`).join('')}
        <label class="campo largo">Descrição livre deste órgão<textarea data-us-livre="${esc(o.id)}" rows="2" maxlength="${MAX.livre}" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(e.livre)}</textarea></label></div>`
        : (e.estado === 'normal' ? `<p class="ajuda" style="margin:4px 0">${esc(o.normal)}</p>` : '');
    return `<div class="local" style="display:block"><b>${esc(o.nome)}</b><div style="margin-top:4px">${estados}</div>${opcoes}${e.estado === 'nao' ? '' : medidas}</div>`;
}

/** Bloco recolhível "Referências bibliográficas" do exame (não vai para a impressão). */
export function htmlReferencias(modelo) {
    const refs = (modelo.referencias || []).map((id) => REFERENCIAS_LAUDO_US.find((r) => r.id === id)).filter(Boolean);
    const itens = refs.length
        ? `<ul style="margin:6px 0 0;padding-left:18px">${refs.map((r) => `<li style="margin:4px 0">${esc(r.citacao)} <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">link</a> <span class="ajuda">(${esc(r.uso)})</span></li>`).join('')}</ul>`
        : '';
    return `<details class="hist" style="margin-top:12px"><summary><b>Referências bibliográficas</b></summary>${itens}
        <p class="ajuda" style="margin-top:6px">As frases de normalidade, achados e impressões são texto de partida a conferir e não têm fonte própria. As referências acima sustentam as fórmulas e a estrutura do exame. Fórmulas de volume e idade gestacional são só cálculo: a interpretação é do médico.</p></details>`;
}

/** Formulário de um laudo: paciente, dados do exame, um bloco por órgão, comentários e impressão diagnóstica. */
export function htmlFormularioLaudo(modelo, estado, { paciente = '', pronto = true, erros = [] } = {}) {
    const est = normalizarEstado(modelo, estado);
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-us-voltar">← Voltar</button><h2 style="margin:0">${esc(modelo.titulo)}</h2></div>
        <p class="ajuda">Cada estrutura já vem como <b>Normal</b>, com a frase padrão. Mude só o que for diferente. As frases são ponto de partida <b>a conferir</b>; o laudo é seu e você assina. Nada é gravado até imprimir.</p>
        ${erros.length ? `<div class="aviso">${erros.map(esc).join('<br>')}</div>` : ''}
        <div class="grade"><div class="largo"><span style="font-size:11px;font-weight:700;color:#475569">Paciente</span><div class="ac-wrap"><input id="us-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(paciente)}"></div></div>
            <label class="campo">Data do exame<input type="date" id="us-data" value="${esc(est.dataExame)}"></label>
            <label class="campo largo">Indicação clínica<input id="us-indicacao" maxlength="${MAX.indicacao}" value="${esc(est.indicacao)}"></label></div>
        <h3 style="margin:14px 0 6px;font-size:13px">Achados</h3>
        <div class="locais">${modelo.orgaos.map((o) => htmlOrgao(o, est.orgaos[o.id], { dataExame: est.dataExame })).join('')}</div>
        <label class="campo largo" style="margin-top:10px">Comentários (opcional)<textarea id="us-comentarios" rows="2" maxlength="${MAX.comentarios}" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(est.comentarios)}</textarea></label>
        <div class="linhas" style="margin-top:10px"><h3 style="margin:0;font-size:13px">Impressão diagnóstica</h3><button class="btn" id="btn-us-sugerir" title="Preenche com as frases das opções marcadas como alteradas; você edita">Sugerir a partir dos achados</button></div>
        <textarea id="us-impressao" rows="4" maxlength="${MAX.impressao}" placeholder="Uma conclusão por linha" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px">${esc(est.impressao)}</textarea>
        ${htmlReferencias(modelo)}
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="linhas" style="margin-top:10px">
            <button class="btn prim" id="btn-us-imprimir" ${pronto ? '' : 'disabled'}>🖨 Imprimir</button>
            <button class="btn" id="btn-us-copiar">Copiar texto</button>
        </div>
    </section>`;
}
