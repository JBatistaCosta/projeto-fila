// Tela da aba "Documentos" (módulo do médico): lista de documentos personalizados e formulário de preenchimento.
// Só gera HTML (sem Firebase), para ter teste (DocumentosView.test.mjs). A ligação dos eventos fica em prescricaoApp.js.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { TIPOS_DOCUMENTO, acharTipo, campoVisivel, normalizarValores } from '../utils/documentosPersonalizados.js';
import { TIPOS_CAMPO, VARIAVEIS_PACIENTE, normalizarModelo, normalizarValoresModelo } from '../utils/modelosDocumento.js';

export function htmlListaTipos() {
    return `<div class="locais">${TIPOS_DOCUMENTO.map((t) => `
        <div class="local"><div><b>${esc(t.rotulo)}</b><span>${esc(t.descricao)}</span></div>
            <button class="btn prim" data-doc-novo="${esc(t.id)}">Novo</button></div>`).join('')}</div>`;
}

function htmlCampo(c, v) {
    const id = `doc-${c.id}`;
    const rotulo = esc(c.rotulo);
    if (c.tipo === 'numero') return `<label class="campo">${rotulo}<input id="${id}" data-doc-campo="${esc(c.id)}" data-num="${c.dec ? 'decneg' : 'int'}" inputmode="decimal" value="${esc(v)}" style="max-width:120px"></label>`;
    if (c.tipo === 'data') return `<label class="campo">${rotulo}<input type="date" id="${id}" data-doc-campo="${esc(c.id)}" value="${esc(v)}"></label>`;
    if (c.tipo === 'lista') return `<label class="campo">${rotulo}<select id="${id}" data-doc-campo="${esc(c.id)}"><option value="">— escolha —</option>${c.opcoes.map((o) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    if (c.tipo === 'selecao') return `<label class="campo">${rotulo}<select id="${id}" data-doc-campo="${esc(c.id)}">${c.opcoes.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    if (c.tipo === 'multi') return `<div class="largo"><span style="font-size:11px;font-weight:700;color:#475569">${esc(c.rotulo)}</span><div class="linhas" style="gap:12px;margin-top:4px">${c.opcoes.map(([k, n]) => `<label style="font-weight:400"><input type="checkbox" data-doc-multi="${esc(c.id)}" value="${esc(k)}" ${v.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div></div>`;
    if (c.tipo === 'sim') return `<label class="campo">${rotulo}<span style="display:block;margin-top:3px"><input type="checkbox" class="sw" id="${id}" data-doc-campo="${esc(c.id)}" ${v ? 'checked' : ''}></span></label>`;
    if (c.tipo === 'longo') return `<label class="campo largo">${rotulo}<textarea id="${id}" data-doc-campo="${esc(c.id)}" rows="3" maxlength="1200" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font:inherit">${esc(v)}</textarea></label>`;
    return `<label class="campo">${rotulo}<input id="${id}" data-doc-campo="${esc(c.id)}" maxlength="120" value="${esc(v)}"></label>`;
}

/** Formulário de um documento: paciente + campos do tipo + botões. */
export function htmlFormulario(tipoId, valores, { paciente = '', pronto = true } = {}) {
    const t = acharTipo(tipoId);
    if (!t) return '';
    const v = normalizarValores(tipoId, valores);
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-doc-voltar">← Voltar</button><h2 style="margin:0">${esc(t.rotulo)}</h2></div>
        <p class="ajuda">${esc(t.descricao)} Nada é interpretado: a folha sai em branco para anotar.</p>
        <div class="grade"><div class="largo"><span style="font-size:11px;font-weight:700;color:#475569">Paciente</span><div class="ac-wrap"><input id="doc-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(paciente)}"></div></div>
        ${t.campos.filter((c) => campoVisivel(c, v)).map((c) => htmlCampo(c, v[c.id])).join('')}</div>
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="linhas">
            <button class="btn prim" id="btn-doc-imprimir" ${pronto ? '' : 'disabled'}>🖨 Imprimir</button>
            <button class="btn" id="btn-doc-copiar">Copiar texto</button>
        </div>
    </section>`;
}

/** Linhas da lista "Meus modelos" (a paginação é montada por quem chama). */
export function htmlLinhasModelos(modelos, pronto = true) {
    if (!modelos.length) return '<p class="ajuda">Você ainda não criou nenhum modelo. Use "+ Novo modelo" para montar um documento ou formulário seu.</p>';
    return `<div class="locais">${modelos.map((m) => `
        <div class="local"><div><b>${esc(m.nome)}</b><span>${esc(m.titulo || '')} · ${(m.campos || []).length} campo(s)</span></div>
            <div class="linhas" style="margin:0"><button class="btn prim" data-modelo-usar="${esc(m.id)}" ${pronto ? '' : 'disabled'}>Usar</button>
                <button class="btn" data-modelo-editar="${esc(m.id)}">Editar</button>
                <button class="btn" data-modelo-duplicar="${esc(m.id)}">Duplicar</button>
                <button class="btn" data-modelo-excluir="${esc(m.id)}">Excluir</button></div></div>`).join('')}</div>`;
}

/** Editor de modelo: nome, título, campos e texto com {{campo}} e @{variável}. */
export function htmlEditorModelo(ed, erros = []) {
    const m = ed.modelo;
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-mod-voltar">← Voltar</button><h2 style="margin:0">${ed.id ? 'Editar modelo' : 'Novo modelo'}</h2></div>
        <p class="ajuda">Escreva o texto do documento e crie os campos que serão preenchidos a cada uso. No texto, use <b>{{nome_do_campo}}</b> para o valor do campo e <b>@{Nome do paciente}</b> para dados do paciente.</p>
        ${erros.length ? `<div class="aviso">${erros.map((e) => esc(e)).join('<br>')}</div>` : ''}
        <div class="grade"><label class="campo">Nome do modelo (só para você achar)<input id="mod-nome" maxlength="80" value="${esc(m.nome)}"></label>
        <label class="campo">Título que sai impresso<input id="mod-titulo" maxlength="80" placeholder="Ex.: DECLARAÇÃO" value="${esc(m.titulo)}"></label></div>
        <h3 style="margin:12px 0 4px">Campos do formulário</h3>
        ${m.campos.length ? '' : '<p class="ajuda">Nenhum campo ainda. Documento sem campos sai só com o texto e os dados do paciente.</p>'}
        ${m.campos.map((c, i) => `<div class="linhas" style="align-items:flex-end" data-mod-campo="${i}">
            <label class="campo" style="flex:2;min-width:150px">Nome do campo<input data-mod-rotulo maxlength="80" value="${esc(c.rotulo)}"></label>
            <label class="campo" style="flex:1;min-width:170px">Tipo<select data-mod-tipo>${TIPOS_CAMPO.map((t) => `<option value="${t.id}" ${t.id === c.tipo ? 'selected' : ''}>${esc(t.rotulo)}</option>`).join('')}</select></label>
            ${c.tipo === 'lista' ? `<label class="campo" style="flex:2;min-width:150px">Opções (separe por vírgula)<input data-mod-opcoes value="${esc(Array.isArray(c.opcoes) ? c.opcoes.join(', ') : c.opcoes)}"></label>` : ''}
            <button class="btn" data-mod-inserir="${i}" title="Coloca {{campo}} no texto, onde está o cursor">↧ Inserir no texto</button>
            <button class="btn" data-mod-remover="${i}" title="Remove o campo">✕</button></div>`).join('')}
        <div class="linhas"><button class="btn" id="btn-mod-add">+ Campo</button></div>
        <label class="campo" style="margin-top:12px">Texto do documento
            <span class="linhas" style="margin:4px 0"><select id="mod-var" style="width:auto"><option value="">Inserir dado do paciente…</option>${VARIAVEIS_PACIENTE.map((v) => `<option>${esc(v)}</option>`).join('')}</select></span>
            <textarea id="mod-corpo" rows="10" maxlength="6000" style="display:block;width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font:inherit" placeholder="Ex.: Declaro que @{Nome do paciente}, CPF @{CPF}, compareceu em {{data}} por {{motivo}}.">${esc(m.corpo)}</textarea></label>
        <div class="linhas"><button class="btn prim" id="btn-mod-salvar">Salvar modelo</button><button class="btn" id="btn-mod-previa">Ver prévia do texto</button></div>
        <div id="mod-previa"></div>
    </section>`;
}

/** Formulário de uso de um modelo próprio. */
export function htmlFormularioModelo(modelo, valores, { paciente = '', pronto = true } = {}) {
    const m = normalizarModelo(modelo);
    const v = normalizarValoresModelo(m, valores);
    const campos = m.campos.map((c) => ({ id: c.id, rotulo: c.rotulo, tipo: c.tipo, opcoes: c.opcoes, dec: c.tipo === 'numero' }));
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-doc-voltar">← Voltar</button><h2 style="margin:0">${esc(m.nome || m.titulo)}</h2></div>
        <p class="ajuda">Preencha os campos. O que ficar vazio sai como linha para escrever à mão.</p>
        <div class="grade"><div class="largo"><span style="font-size:11px;font-weight:700;color:#475569">Paciente</span><div class="ac-wrap"><input id="doc-paciente" class="busca" autocomplete="off" placeholder="Digite o nome; aparecem os parecidos" value="${esc(paciente)}"></div></div>
        ${campos.map((c) => htmlCampo(c, v[c.id])).join('')}</div>
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="linhas">
            <button class="btn prim" id="btn-doc-imprimir" ${pronto ? '' : 'disabled'}>🖨 Imprimir</button>
            <button class="btn" id="btn-doc-copiar">Copiar texto</button>
        </div>
    </section>`;
}

/** Lista de modelos de exemplo, com botão para copiar para os modelos do médico. `jaTem`: nomes que ele já tem. */
export function htmlModelosIniciais(modelos, jaTem = new Set()) {
    return `<div class="locais">${modelos.map((m, i) => `
        <div class="local"><div><b>${esc(m.nome)}</b><span>${esc(m.titulo)} · ${m.campos.length} campo(s)</span></div>
            <button class="btn prim" data-modelo-inicial="${i}" ${jaTem.has(m.nome) ? 'disabled title="Você já tem um modelo com este nome"' : ''}>${jaTem.has(m.nome) ? 'Já adicionado' : 'Adicionar aos meus modelos'}</button></div>`).join('')}</div>`;
}
