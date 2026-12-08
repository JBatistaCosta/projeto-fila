// src/ui/SalasClinicaView.js
// HTML da área de salas da clínica (etapa 2). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { TIPOS_SALA, ROTULO_TIPO_SALA, EQUIPAMENTOS_SUGERIDOS, MODALIDADES_EXAME, ROTULO_MODALIDADE, rotuloModalidade, ordenarSalas, resumoSalas } from '../utils/clinicaSalas.js';

const nav = (pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="salas">
    <button class="btn" data-pag-salas="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag-salas="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

/** Lista de salas (10 por página). Só admin vê os botões de gerenciar. */
export function htmlSalas({ salas, souAdmin, pagina = 1 }) {
    const pg = paginar(ordenarSalas(salas), pagina);
    const linhas = pg.itens.map((s) => {
        const off = s.ativa === false;
        return `<div class="hist" style="padding:8px 0;${off ? 'opacity:.6' : ''}">
            <b>${esc(s.nome)}</b> · ${esc(ROTULO_TIPO_SALA[s.tipo] || s.tipo)}${off ? ' · <i>desativada</i>' : ''}
            ${(s.modalidades || []).length ? `<div style="font-size:12px;color:#475569">Exames: ${esc(s.modalidades.map(rotuloModalidade).join(', '))}</div>` : ''}
            ${(s.equipamentos || []).length ? `<div style="font-size:12px;color:#475569">Equipamentos: ${esc(s.equipamentos.join(', '))}</div>` : ''}
            ${s.observacao ? `<div style="font-size:12px;color:#475569">${esc(s.observacao)}</div>` : ''}
            ${souAdmin ? `<div class="linhas" style="margin-top:6px">
                <button class="btn" data-editar-sala="${esc(s.id)}">Editar</button>
                <button class="btn ${off ? '' : 'perigo'}" data-${off ? 'reativar' : 'desativar'}-sala="${esc(s.id)}">${off ? 'Reativar' : 'Desativar'}</button>
            </div>` : ''}
        </div>`;
    }).join('');
    return `<div class="card"><h2>Salas · ${esc(resumoSalas(salas))}</h2>
        <p class="ajuda">Consultórios e salas de procedimento usados na agenda. Sala desativada some da agenda, mas o histórico fica.</p>
        ${linhas || '<p class="ajuda">Nenhuma sala cadastrada.</p>'}${nav(pg)}
        ${souAdmin ? '<div class="linhas"><button class="btn prim" id="btn-add-sala">+ Adicionar sala</button></div>' : ''}</div>`;
}

/** Formulário da sala (dentro do SweetAlert2). `s` = sala existente (edição) ou vazio (nova). */
export function htmlFormSala(s = {}) {
    const marcados = new Set(s.equipamentos || []);
    const outros = (s.equipamentos || []).filter((e) => !EQUIPAMENTOS_SUGERIDOS.includes(e));
    const mods = new Set(s.modalidades || []);
    const outrosExames = (s.modalidades || []).filter((m) => !MODALIDADES_EXAME.includes(m));
    return `<div class="eq-form">
        <section><h3>Sala</h3>
            <label class="eq-campo">Nome<input id="s-nome" maxlength="60" value="${esc(s.nome || '')}" placeholder="Ex.: Consultório 1"></label>
            <label class="eq-campo">Tipo<select id="s-tipo"><option value="">Escolha…</option>${TIPOS_SALA.map((t) => `<option value="${t}" ${s.tipo === t ? 'selected' : ''}>${esc(ROTULO_TIPO_SALA[t])}</option>`).join('')}</select></label>
            <label class="eq-campo">Observação <small>(opcional)</small><input id="s-obs" maxlength="300" value="${esc(s.observacao || '')}" placeholder="Ex.: térreo, ao lado da recepção"></label>
        </section>
        <section id="s-bloco-exames"><h3>Exames realizados nesta sala</h3>
            <div class="eq-grade eq-grade-proc">${MODALIDADES_EXAME.map((m) => `<label class="eq-opcao eq-curta"><input type="checkbox" data-modal="${m}" ${mods.has(m) ? 'checked' : ''}><span>${esc(ROTULO_MODALIDADE[m])}</span></label>`).join('')}</div>
            <label class="eq-campo">Outros exames <small>(separe por vírgula)</small><input id="s-outros-exames" value="${esc(outrosExames.join(', '))}"></label>
        </section>
        <section><h3>Equipamentos</h3>
            <div class="eq-grade eq-grade-proc">${EQUIPAMENTOS_SUGERIDOS.map((e) => `<label class="eq-opcao eq-curta"><input type="checkbox" data-equip="${esc(e)}" ${marcados.has(e) ? 'checked' : ''}><span>${esc(e)}</span></label>`).join('')}</div>
            <label class="eq-campo">Outros <small>(separe por vírgula)</small><input id="s-outros" value="${esc(outros.join(', '))}"></label>
        </section>
    </div>`;
}

/** Lê o formulário aberto (raiz = elemento do diálogo). Devolve valores crus para `normalizarSala`. */
export function lerFormSala(raiz) {
    const v = (id) => raiz.querySelector('#' + id)?.value ?? '';
    const marcados = [...raiz.querySelectorAll('[data-equip]:checked')].map((c) => c.dataset.equip);
    const outros = v('s-outros').split(/[,\n;]/);
    const modal = [...raiz.querySelectorAll('[data-modal]:checked')].map((c) => c.dataset.modal);
    return { nome: v('s-nome'), tipo: v('s-tipo'), observacao: v('s-obs'), equipamentos: [...marcados, ...outros], modalidades: [...modal, ...v('s-outros-exames').split(/[,\n;]/)] };
}

/** Mostra a lista de exames só quando o tipo escolhido é "Sala de exames". */
export function ajustarFormSala(raiz) {
    const bloco = raiz.querySelector('#s-bloco-exames');
    if (bloco) bloco.style.display = raiz.querySelector('#s-tipo')?.value === 'exames' ? '' : 'none';
}
