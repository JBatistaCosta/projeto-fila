// Tela da aba "Documentos" (módulo do médico): lista de documentos personalizados e formulário de preenchimento.
// Só gera HTML (sem Firebase), para ter teste (DocumentosView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { TIPOS_DOCUMENTO, acharTipo, campoVisivel, normalizarValores } from '../utils/documentosPersonalizados.js';

export function htmlListaTipos() {
    return `<div class="locais">${TIPOS_DOCUMENTO.map((t) => `
        <div class="local"><div><b>${esc(t.rotulo)}</b><span>${esc(t.descricao)}</span></div>
            <button class="btn prim" data-doc-novo="${esc(t.id)}">Novo</button></div>`).join('')}</div>`;
}

function htmlCampo(c, v) {
    const id = `doc-${c.id}`;
    const rotulo = `<label for="${id}">${esc(c.rotulo)}</label>`;
    if (c.tipo === 'numero') return `<div class="campo">${rotulo}<input id="${id}" data-doc-campo="${esc(c.id)}" data-num="int" inputmode="numeric" value="${esc(v)}" style="max-width:90px"></div>`;
    if (c.tipo === 'selecao') return `<div class="campo">${rotulo}<select id="${id}" data-doc-campo="${esc(c.id)}">${c.opcoes.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
    if (c.tipo === 'multi') return `<div class="campo"><label>${esc(c.rotulo)}</label><div class="linhas" style="gap:12px">${c.opcoes.map(([k, n]) => `<label style="font-weight:400"><input type="checkbox" data-doc-multi="${esc(c.id)}" value="${esc(k)}" ${v.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div></div>`;
    if (c.tipo === 'sim') return `<div class="campo"><label style="font-weight:400"><input type="checkbox" class="sw" id="${id}" data-doc-campo="${esc(c.id)}" ${v ? 'checked' : ''}> ${esc(c.rotulo)}</label></div>`;
    if (c.tipo === 'longo') return `<div class="campo">${rotulo}<textarea id="${id}" data-doc-campo="${esc(c.id)}" rows="3" maxlength="600">${esc(v)}</textarea></div>`;
    return `<div class="campo">${rotulo}<input id="${id}" data-doc-campo="${esc(c.id)}" maxlength="120" value="${esc(v)}"></div>`;
}

/** Formulário de um documento: paciente + campos do tipo + botões. */
export function htmlFormulario(tipoId, valores, { paciente = '', pronto = true } = {}) {
    const t = acharTipo(tipoId);
    if (!t) return '';
    const v = normalizarValores(tipoId, valores);
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-doc-voltar">← Voltar</button><h2 style="margin:0">${esc(t.rotulo)}</h2></div>
        <p class="ajuda">${esc(t.descricao)} Nada é interpretado: a folha sai em branco para anotar.</p>
        <div class="campo"><label for="doc-paciente">Paciente</label><div class="ac-wrap"><input id="doc-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(paciente)}"></div></div>
        ${t.campos.filter((c) => campoVisivel(c, v)).map((c) => htmlCampo(c, v[c.id])).join('')}
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="linhas">
            <button class="btn prim" id="btn-doc-imprimir" ${pronto ? '' : 'disabled'}>🖨 Imprimir</button>
            <button class="btn" id="btn-doc-copiar">Copiar texto</button>
        </div>
    </section>`;
}
