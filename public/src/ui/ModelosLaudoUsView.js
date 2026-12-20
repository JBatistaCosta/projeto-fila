// Tela "Meus modelos" da aba Laudos US: lista e editor de modelos pessoais. Só HTML (sem Firebase), para ter teste.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { LIM } from '../utils/modelosLaudoUs.js';
import { MODALIDADES_LAUDO, ESPECIALIDADES_LAUDO, modalidadeDe, especialidadeDe } from '../data/modalidadesLaudo.js';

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

const TIPOS_CALC = { elipsoide: ['Volume (3 medidas, fórmula do elipsoide)', 3, 'mL'], razao: ['Razão entre 2 medidas (A ÷ B)', 2, ''] };

/** Medidas, cálculos simples e lista de lesões da estrutura (o médico monta o próprio exame). */
function htmlMedidasEditor(i, o) {
    const meds = o.medidas || [], calcs = o.calculos || [];
    const opMed = (sel) => `<option value="">— medida —</option>${meds.map((m) => `<option value="${esc(m.id)}"${m.id === sel ? ' selected' : ''}>${esc(m.rotulo || m.id)}</option>`).join('')}`;
    return `<div class="local" style="display:block;background:#f8fafc"><b>Medidas, cálculos e nódulos</b>
        <label class="campo" style="display:flex;gap:6px;align-items:center"><input type="checkbox" class="sw" data-ml-les="${i}" ${o.lesoes ? 'checked' : ''}> Lista de nódulos/lesões (local, 3 medidas em mm, características)</label>
        ${meds.map((m, k) => `<div class="linhas" style="margin:4px 0"><input data-ml-med="${i}:${k}:rotulo" maxlength="${LIM.nome}" placeholder="Nome da medida" value="${esc(m.rotulo)}">
            <input data-ml-med="${i}:${k}:unid" maxlength="10" placeholder="unid." style="width:70px" value="${esc(m.unid || '')}">
            <label><input type="checkbox" class="sw" data-ml-med-dec="${i}:${k}" ${m.dec ? 'checked' : ''}> decimal</label>
            <button class="btn" data-ml-med-rem="${i}:${k}">Remover</button></div>`).join('')}
        <button class="btn" data-ml-med-add="${i}" ${meds.length >= LIM.medidas ? 'disabled' : ''}>+ Medida</button>
        ${calcs.map((c, k) => `<div class="linhas" style="margin:4px 0"><b>${esc((TIPOS_CALC[c.tipo] || [c.tipo])[0])}</b>
            <input data-ml-calc="${i}:${k}:rotulo" maxlength="${LIM.nome}" placeholder="Nome do resultado" value="${esc(c.rotulo)}">
            ${(TIPOS_CALC[c.tipo] ? Array.from({ length: TIPOS_CALC[c.tipo][1] }, (_, n) => `<select data-ml-calc-de="${i}:${k}:${n}">${opMed((c.de || [])[n])}</select>`).join('') : '<span class="ajuda">cálculo do exame original (mantido)</span>')}
            <button class="btn" data-ml-calc-rem="${i}:${k}">Remover</button></div>`).join('')}
        <div class="linhas" style="margin-top:4px"><button class="btn" data-ml-calc-add="${i}:elipsoide" ${meds.length < 3 ? 'disabled' : ''}>+ Volume</button><button class="btn" data-ml-calc-add="${i}:razao" ${meds.length < 2 ? 'disabled' : ''}>+ Razão</button></div></div>`;
}

function htmlOrgao(i, o) {
    const med = htmlMedidasEditor(i, o);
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
        <label class="campo">Categoria<select id="ml-modalidade">${MODALIDADES_LAUDO.map((x) => `<option value="${x.id}" ${modalidadeDe(m) === x.id ? 'selected' : ''}>${esc(x.nome)}${x.id === 'outros' ? '' : ` (${esc(x.sigla)})`}</option>`).join('')}</select></label>
        <label class="campo">Especialidade<select id="ml-especialidade">${ESPECIALIDADES_LAUDO.map((x) => `<option value="${x.id}" ${especialidadeDe(m) === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
        <div class="locais">${m.orgaos.map((o, i) => htmlOrgao(i, o)).join('')}</div>
        <div class="linhas" style="margin-top:8px"><button class="btn" id="btn-ml-orgao-add" ${m.orgaos.length >= LIM.orgaos ? 'disabled' : ''}>+ Estrutura</button></div>
        <div class="linhas" style="margin-top:10px"><button class="btn prim" id="btn-ml-salvar">Salvar modelo</button></div>
    </section>`;
}
