// src/ui/EquipeClinicaView.js
// HTML da tela da equipe da clínica (etapa 1b). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import {
    PAPEIS, ROTULO_PAPEL, PROCEDIMENTOS, ROTULO_PROCEDIMENTO, CONSELHO_DO_PAPEL, PAPEIS_COM_PROCEDIMENTO, UFS,
    papelPrincipal, rotuloPapeis, ordenarEquipe, textoRegistro, textoProcedimentos, ehAdmin,
} from '../utils/clinicaEquipe.js';

const nav = (pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="equipe">
    <button class="btn" data-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

/** Lista da equipe (10 por página). `souAdmin` mostra os botões de gerenciar; ninguém desativa a si mesmo pela tela. */
export function htmlEquipe({ clinica, membros, euUid, souAdmin, pagina = 1 }) {
    const pg = paginar(ordenarEquipe(membros), pagina);
    const linhas = pg.itens.map((m) => {
        const reg = textoRegistro(m.registro), proc = textoProcedimentos(m.procedimentosHabilitados);
        const inativo = m.ativo === false;
        return `<div class="hist" style="padding:8px 0;${inativo ? 'opacity:.6' : ''}">
            <b>${esc(m.nome || m.email || m.uid)}</b>${m.uid === euUid ? ' <i>(você)</i>' : ''} · ${esc(rotuloPapeis(m.papeis))}${inativo ? ' · <i>desativado</i>' : ''}
            ${m.email && m.nome ? `<div style="font-size:12px;color:#475569">${esc(m.email)}</div>` : ''}
            ${reg ? `<div style="font-size:12px;color:#475569">${esc(reg)}${m.especialidade ? ' · ' + esc(m.especialidade) : ''}</div>` : ''}
            ${proc ? `<div style="font-size:12px;color:#475569">Habilitado(a) para: ${esc(proc)}</div>` : ''}
            ${souAdmin ? `<div class="linhas" style="margin-top:6px">
                <button class="btn" data-editar="${esc(m.uid)}">Editar</button>
                ${m.uid === euUid ? '' : `<button class="btn ${inativo ? '' : 'perigo'}" data-${inativo ? 'reativar' : 'desativar'}="${esc(m.uid)}">${inativo ? 'Reativar' : 'Desativar'}</button>`}
            </div>` : ''}
        </div>`;
    }).join('');
    return `<div class="card"><h2>Equipe · ${esc(clinica?.nome || 'Clínica')}</h2>
        <p class="ajuda">${souAdmin ? 'Quem entra aqui só vê o que o papel permite. Para adicionar alguém, a pessoa precisa já ter conta no sistema.' : 'Somente administradores alteram a equipe.'}</p>
        ${linhas || '<p class="ajuda">Nenhum membro.</p>'}${nav(pg)}
        ${souAdmin ? '<div class="linhas"><button class="btn prim" id="btn-add-membro">+ Adicionar pessoa</button></div>' : ''}</div>`;
}

/** Formulário de membro (dentro do SweetAlert2). `m` = membro existente (edição) ou vazio (novo). */
export function htmlFormMembro(m = {}, { novo = false } = {}) {
    const papel = papelPrincipal(m.papeis) || (ehAdmin(m) ? 'admin' : '');
    const admin = (m.papeis || []).includes('admin');
    const opcoes = PAPEIS.filter((p) => p !== 'admin').map((p) => `<option value="${p}" ${papel === p ? 'selected' : ''}>${esc(ROTULO_PAPEL[p])}</option>`).join('');
    const reg = m.registro || {};
    const marcados = new Set(m.procedimentosHabilitados || []);
    return `<div style="text-align:left;display:grid;gap:10px;font-size:13px">
        ${novo ? '<label class="campo">E-mail da pessoa (já com conta)<input id="f-email" type="email" autocomplete="off"></label>' : ''}
        <label class="campo">Papel<select id="f-papel"><option value="">— só administração —</option>${opcoes}</select></label>
        <label class="campo" style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="sw" id="f-admin" ${admin ? 'checked' : ''}> Também é administrador(a) da clínica</label>
        <div id="f-bloco-reg" style="display:grid;gap:10px">
            <div class="grade">
                <label class="campo"><span id="f-conselho">Registro</span> · número<input id="f-numero" data-num="int" inputmode="numeric" value="${esc(reg.numero || '')}"></label>
                <label class="campo">UF<select id="f-uf"><option value="">—</option>${UFS.map((u) => `<option ${reg.uf === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
            </div>
            <label class="campo">Especialidade (opcional)<input id="f-esp" maxlength="80" value="${esc(m.especialidade || '')}"></label>
        </div>
        <fieldset id="f-bloco-proc" class="calc-cartoes"><legend>Habilitado(a) a registrar</legend>
            ${PROCEDIMENTOS.map((p) => `<label class="calc-item"><input type="checkbox" data-proc="${p}" ${marcados.has(p) ? 'checked' : ''}> ${esc(ROTULO_PROCEDIMENTO[p])}</label>`).join('')}
        </fieldset>
    </div>`;
}

/** Lê o formulário aberto (raiz = elemento do diálogo). */
export function lerFormMembro(raiz) {
    const v = (id) => raiz.querySelector('#' + id)?.value ?? '';
    return {
        email: v('f-email'), papel: v('f-papel'), admin: !!raiz.querySelector('#f-admin')?.checked,
        numero: v('f-numero'), uf: v('f-uf'), especialidade: v('f-esp'),
        procedimentos: [...raiz.querySelectorAll('[data-proc]:checked')].map((c) => c.dataset.proc),
    };
}

/** Mostra/esconde registro e procedimentos conforme o papel escolhido. */
export function ajustarFormMembro(raiz) {
    const papel = raiz.querySelector('#f-papel')?.value || '';
    const reg = raiz.querySelector('#f-bloco-reg'), proc = raiz.querySelector('#f-bloco-proc'), con = raiz.querySelector('#f-conselho');
    if (reg) reg.style.display = CONSELHO_DO_PAPEL[papel] ? 'grid' : 'none';
    if (proc) proc.style.display = PAPEIS_COM_PROCEDIMENTO.includes(papel) ? '' : 'none';
    if (con) con.textContent = CONSELHO_DO_PAPEL[papel] || 'Registro';
}

/** Tela inicial de quem não está em nenhuma clínica. */
export function htmlSemClinica({ superAdmin }) {
    return `<div class="card"><h2>Clínica</h2>
        <p class="ajuda">Você ainda não faz parte de uma clínica. Peça a um administrador para adicionar o seu e-mail.</p>
        ${superAdmin ? `<div class="grade" style="margin-top:8px">
            <label class="campo largo">Nome da nova clínica<input id="nc-nome" maxlength="120"></label>
            <label class="campo largo">E-mail do administrador (já com conta)<input id="nc-email" type="email"></label></div>
            <div class="linhas"><button class="btn prim" id="btn-criar-clinica">Criar clínica</button></div>` : ''}</div>`;
}
