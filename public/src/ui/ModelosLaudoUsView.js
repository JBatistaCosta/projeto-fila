// Tela "Meus modelos" da aba Laudos US: lista e editor de modelos pessoais. Só HTML (sem Firebase), para ter teste.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { LIM } from '../utils/modelosLaudoUs.js';

const AREA = 'display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px';

export function htmlLinhasModelosLaudo(modelos, pronto = true) {
    if (!modelos.length) return '<p class="ajuda">Você ainda não tem modelos próprios. Use "Copiar para editar" em um exame pronto, "+ Novo modelo" ou "Importar modelo".</p>';
    return `<div class="locais">${modelos.map((m) => `
        <div class="local"><div><b>${esc(m.titulo)}</b><span>${m.orgaos.length} estrutura(s) · modelo próprio</span></div>
            <div class="linhas" style="margin:0"><button class="btn prim" data-usm-usar="${esc(m.id)}" ${pronto ? '' : 'disabled'}>Usar</button>
                <button class="btn" data-usm-editar="${esc(m.id)}">Editar</button>
                <button class="btn" data-usm-duplicar="${esc(m.id)}">Duplicar</button>
                <button class="btn" data-usm-exportar="${esc(m.id)}" title="Baixa um arquivo .json para guardar ou passar a um colega">Exportar</button>
                <button class="btn" data-usm-excluir="${esc(m.id)}">Excluir</button></div></div>`).join('')}</div>`;
}

function htmlOpcao(i, j, op) {
    const c = (campo, rotulo, max, area) => `<label class="campo ${area ? 'largo' : ''}">${rotulo}${area
        ? `<textarea data-ml-op="${i}:${j}:${campo}" rows="2" maxlength="${max}" style="${AREA}">${esc(op[campo] || '')}</textarea>`
        : `<input data-ml-op="${i}:${j}:${campo}" maxlength="${max}" value="${esc(op[campo] || '')}">`}</label>`;
    return `<div class="local" style="display:block;background:#f8fafc">
        <div class="linhas" style="margin:0"><b>Opção ${j + 1}</b><button class="btn" data-ml-op-rem="${i}:${j}">Remover opção</button></div>
        ${c('rotulo', 'Nome da opção (lista "Alterado")', LIM.rotulo)}${c('achado', 'Frase do achado (sai nos Achados)', LIM.achado, true)}${c('impressao', 'Frase sugerida na impressão (opcional)', LIM.impressao)}
        ${c('grupo', 'Grupo (opções do mesmo grupo se excluem; opcional)', LIM.grupo)}</div>`;
}

function htmlOrgao(i, o) {
    const med = (o.medidas || []).length ? `<p class="ajuda">Medidas deste exame (mantidas): ${o.medidas.map((m) => esc(m.rotulo)).join(', ')}${(o.calculos || []).length ? ` · cálculos: ${o.calculos.map((c) => esc(c.rotulo)).join(', ')}` : ''}.</p>` : '';
    return `<div class="local" style="display:block"><div class="linhas" style="margin:0"><b>Estrutura ${i + 1}</b><button class="btn" data-ml-orgao-rem="${i}">Remover estrutura</button></div>
        <label class="campo">Nome<input data-ml-orgao="${i}:nome" maxlength="${LIM.nome}" value="${esc(o.nome)}"></label>
        <label class="campo largo">Frase quando "Normal"<textarea data-ml-orgao="${i}:normal" rows="2" maxlength="${LIM.normal}" style="${AREA}">${esc(o.normal)}</textarea></label>${med}
        ${o.opcoes.map((op, j) => htmlOpcao(i, j, op)).join('')}
        <button class="btn" data-ml-op-add="${i}" ${o.opcoes.length >= LIM.opcoes ? 'disabled' : ''}>+ Opção</button></div>`;
}

/** Editor de modelo pessoal. `ed` = { id, modelo }. */
export function htmlEditorModeloLaudo(ed, erros = []) {
    const m = ed.modelo;
    return `<section class="card">
        <div class="linhas"><button class="btn" id="btn-ml-voltar">← Voltar</button><h2 style="margin:0">${ed.id ? 'Editar modelo' : 'Novo modelo'}</h2></div>
        <p class="ajuda">Edite as frases do seu jeito. O que você escreve aqui é seu: <b>não é revisado pelo sistema</b>. Ao usar o modelo, a tela e a impressão trazem exatamente estas frases.</p>
        ${erros.length ? `<div class="aviso">${erros.map(esc).join('<br>')}</div>` : ''}
        <label class="campo largo">Título do exame (sai impresso)<input id="ml-titulo" maxlength="${LIM.titulo}" value="${esc(m.titulo)}"></label>
        <div class="locais">${m.orgaos.map((o, i) => htmlOrgao(i, o)).join('')}</div>
        <div class="linhas" style="margin-top:8px"><button class="btn" id="btn-ml-orgao-add" ${m.orgaos.length >= LIM.orgaos ? 'disabled' : ''}>+ Estrutura</button></div>
        <div class="linhas" style="margin-top:10px"><button class="btn prim" id="btn-ml-salvar">Salvar modelo</button></div>
    </section>`;
}
