// src/ui/EquipeClinicaView.js
// HTML da tela da equipe da clínica (etapa 1b). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import {
    PAPEIS, ROTULO_PAPEL, PROCEDIMENTOS, ROTULO_PROCEDIMENTO, UFS,
    rotuloPapeis, ordenarEquipe, textoRegistro, textoProcedimentos, conselhosExigidos, permiteProcedimentos, registrosDoMembro,
} from '../utils/clinicaEquipe.js';

const CONSELHOS = ['CRM', 'CRO', 'COREN'];
const NOME_CONSELHO = { CRM: 'CRM (médico)', CRO: 'CRO (dentista)', COREN: 'COREN (enfermagem)' };
const DICA_PAPEL = { admin: 'gerencia equipe e salas', medico: 'consulta e prescreve', odonto: 'consulta odontológica', enfermeiro: 'consulta de enfermagem e procedimentos', tecnico_enf: 'procedimentos e sinais vitais', atendente: 'agenda e cadastro, sem dado clínico' };

const nav = (pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="equipe">
    <button class="btn" data-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

/** Lista da equipe (10 por página). `souAdmin` mostra os botões de gerenciar; ninguém desativa a si mesmo pela tela. */
export function htmlEquipe({ clinica, membros, euUid, souAdmin, pagina = 1 }) {
    const pg = paginar(ordenarEquipe(membros), pagina);
    const linhas = pg.itens.map((m) => {
        const reg = textoRegistro(m), proc = textoProcedimentos(m.procedimentosHabilitados);
        const inativo = m.ativo === false;
        return `<div class="hist" style="padding:8px 0;${inativo ? 'opacity:.6' : ''}">
            <b>${esc(m.nome || m.email || m.uid)}</b>${m.uid === euUid ? ' <i>(você)</i>' : ''} · ${esc(rotuloPapeis(m.papeis))}${inativo ? ' · <i>desativado</i>' : ''}
            ${m.email && m.nome ? `<div style="font-size:12px;color:#475569">${esc(m.email)}</div>` : ''}
            ${reg ? `<div style="font-size:12px;color:#475569">${esc(reg)}${(m.especialidades?.length ? m.especialidades : (m.especialidade ? [m.especialidade] : [])).length ? ' · ' + esc((m.especialidades?.length ? m.especialidades : [m.especialidade]).join(', ')) : ''}</div>` : ''}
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

/** Formulário de membro (dentro do SweetAlert2), em seções. `m` = membro existente (edição) ou vazio (novo). */
export function htmlFormMembro(m = {}, { novo = false, salas = [] } = {}) {
    const salasMarcadas = new Set(m.salasIds || []);
    const papeis = new Set(m.papeis || []);
    const regs = Object.fromEntries(registrosDoMembro(m).map((r) => [r.conselho, r]));
    const marcados = new Set(m.procedimentosHabilitados || []);
    return `<div class="eq-form">
        ${novo ? `<section><h3>Quem é</h3><label class="eq-campo">E-mail da pessoa<input id="f-email" type="email" autocomplete="off" placeholder="nome@exemplo.com"><small>A pessoa precisa já ter conta no sistema.</small></label></section>` : ''}
        <section><h3>Papéis na clínica <small>(pode marcar mais de um)</small></h3>
            <div class="eq-grade">${PAPEIS.map((p) => `<label class="eq-opcao"><input type="checkbox" data-papel="${p}" ${papeis.has(p) ? 'checked' : ''}><span><b>${esc(ROTULO_PAPEL[p])}</b><small>${esc(DICA_PAPEL[p])}</small></span></label>`).join('')}</div>
        </section>
        <section id="f-bloco-reg"><h3>Registro profissional</h3>
            ${CONSELHOS.map((c) => `<div class="eq-linha" data-reg-bloco="${c}">
                <span class="eq-rotulo">${esc(NOME_CONSELHO[c])}</span>
                <input id="r-${c}-numero" data-num="int" inputmode="numeric" placeholder="Número" value="${esc(regs[c]?.numero || '')}" aria-label="Número do ${c}">
                <select id="r-${c}-uf" aria-label="UF do ${c}"><option value="">UF</option>${UFS.map((u) => `<option ${regs[c]?.uf === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
            </div>`).join('')}
            <label class="eq-campo">Especialidades <small>(separe por vírgula; a marcação escolhe a especialidade e depois o profissional)</small><input id="f-esp" maxlength="300" placeholder="Ex.: Reumatologia, Clínica médica" value="${esc((m.especialidades?.length ? m.especialidades : (m.especialidade ? [m.especialidade] : [])).join(', '))}"></label>
            <label class="eq-campo">Duração padrão do atendimento em minutos <small>(opcional; vazio = a da clínica)</small><input id="f-dur" data-num="int" inputmode="numeric" placeholder="Ex.: 30" value="${esc(m.duracaoMin ?? '')}"></label>
        </section>
        ${salas.length ? `<section id="f-bloco-salas"><h3>Salas onde atende <small>(define a fila da aba Atendimento)</small></h3>
            <div class="eq-grade eq-grade-proc">${salas.map((x) => `<label class="eq-opcao eq-curta"><input type="checkbox" data-sala="${esc(x.id)}" ${salasMarcadas.has(x.id) ? 'checked' : ''}><span>${esc(x.nome)}</span></label>`).join('')}</div>
        </section>` : ''}
        <section id="f-bloco-proc"><h3>Procedimentos que pode registrar</h3>
            <div class="eq-atalhos"><button type="button" class="btn" data-proc-todos="1">Marcar todos</button> <button type="button" class="btn" data-proc-todos="0">Limpar</button></div>
            <div class="eq-grade eq-grade-proc">${PROCEDIMENTOS.map((p) => `<label class="eq-opcao eq-curta"><input type="checkbox" data-proc="${p}" ${marcados.has(p) ? 'checked' : ''}><span>${esc(ROTULO_PROCEDIMENTO[p])}</span></label>`).join('')}</div>
        </section>
    </div>`;
}

/** Lê o formulário aberto (raiz = elemento do diálogo). */
export function lerFormMembro(raiz) {
    const v = (id) => raiz.querySelector('#' + id)?.value ?? '';
    const papeis = [...raiz.querySelectorAll('[data-papel]:checked')].map((c) => c.dataset.papel);
    const registros = Object.fromEntries(CONSELHOS.map((c) => [c, { numero: v(`r-${c}-numero`), uf: v(`r-${c}-uf`) }]));
    return {
        email: v('f-email'), papeis, registros, especialidades: v('f-esp'), duracaoMin: v('f-dur'),
        procedimentos: [...raiz.querySelectorAll('[data-proc]:checked')].map((c) => c.dataset.proc),
        salasIds: [...raiz.querySelectorAll('[data-sala]:checked')].map((c) => c.dataset.sala),
    };
}

/** Mostra só o que os papéis marcados pedem (registros por conselho, especialidade, procedimentos). */
export function ajustarFormMembro(raiz) {
    const papeis = [...raiz.querySelectorAll('[data-papel]:checked')].map((c) => c.dataset.papel);
    const exigidos = conselhosExigidos(papeis);
    raiz.querySelectorAll('[data-reg-bloco]').forEach((b) => { b.style.display = exigidos.includes(b.dataset.regBloco) ? '' : 'none'; });
    const reg = raiz.querySelector('#f-bloco-reg'), proc = raiz.querySelector('#f-bloco-proc');
    if (reg) reg.style.display = exigidos.length ? '' : 'none';
    if (proc) proc.style.display = permiteProcedimentos(papeis) ? '' : 'none';
    const sl = raiz.querySelector('#f-bloco-salas');
    if (sl) sl.style.display = papeis.some((p) => ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'].includes(p)) ? '' : 'none';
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
