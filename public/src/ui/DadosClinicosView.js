// src/ui/DadosClinicosView.js
// Alergias e medidas do paciente da clínica (etapa 3b). Funções puras (string) para testar sem navegador.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';

export const SITUACOES = [['ativa', 'Ativa'], ['latente', 'Latente'], ['resolvida', 'Resolvida']];
const PAPEIS_LEITURA = ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'];
const PAPEIS_ESCRITA = ['medico', 'odonto', 'enfermeiro'];   // espelha functions/clinicaClinico.js
export const podeLerClinico = (papeis = []) => papeis.some((p) => PAPEIS_LEITURA.includes(p));
export const podeEditarClinico = (papeis = []) => papeis.some((p) => PAPEIS_ESCRITA.includes(p));

const dataBR = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
const num = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));

/** Uma linha de alergia (editável). */
export function htmlLinhaAlergia(a = {}) {
    return `<div class="linhas" data-linha-alergia style="align-items:center;margin:4px 0">
        <input data-al-nome maxlength="80" placeholder="Substância (ex.: dipirona)" value="${esc(a.substancia || '')}" style="flex:2;min-width:140px">
        <select data-al-sit>${SITUACOES.map(([v, r]) => `<option value="${v}" ${(a.situacao || 'ativa') === v ? 'selected' : ''}>${r}</option>`).join('')}</select>
        <button type="button" class="btn" data-al-remover aria-label="Remover alergia">✕</button></div>`;
}

/** Histórico de medidas, 10 por página (somente leitura). */
export function htmlHistoricoMedidas(medidas = [], pagina = 1) {
    const pg = paginar(medidas, pagina);
    if (!medidas.length) return '<p class="ajuda">Nenhuma medida registrada.</p>';
    const nav = pg.paginas > 1 ? `<div class="linhas"><button type="button" class="btn" data-pag-med="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹</button>
        <span style="font-size:12px">${pg.de}–${pg.ate} de ${pg.total}</span>
        <button type="button" class="btn" data-pag-med="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>›</button></div>` : '';
    return pg.itens.map((m) => `<div style="font-size:13px;padding:2px 0">${esc(dataBR(m.data))}: ${m.pesoKg != null ? esc(num(m.pesoKg)) + ' kg' : ''}${m.pesoKg != null && m.alturaCm != null ? ' · ' : ''}${m.alturaCm != null ? esc(num(m.alturaCm)) + ' cm' : ''}</div>`).join('') + nav;
}

/** Janela dos dados clínicos. `podeEditar` false = só leitura. */
export function htmlDadosClinicos({ alergias = [], medidas = [], podeEditar = false } = {}) {
    const ativas = alergias.filter((a) => a.situacao !== 'resolvida');
    const lista = podeEditar
        ? `<div id="cl-alergias">${alergias.map(htmlLinhaAlergia).join('')}</div><button type="button" class="btn" id="cl-add-alergia">+ Alergia</button>`
        : (alergias.length ? alergias.map((a) => `<div style="font-size:13px">${esc(a.substancia)} · ${esc((SITUACOES.find(([v]) => v === a.situacao) || [, 'Ativa'])[1])}</div>`).join('') : '<p class="ajuda">Nenhuma alergia registrada.</p>');
    return `<div style="text-align:left">
        <h3 style="font-size:14px;margin:4px 0;${ativas.length ? 'color:#b91c1c' : ''}">Alergias${ativas.length ? ` (${ativas.length} ativa(s) ou latente(s))` : ''}</h3>${lista}
        <h3 style="font-size:14px;margin:14px 0 4px">Medidas</h3>
        <div id="cl-hist">${htmlHistoricoMedidas(medidas)}</div>
        ${podeEditar ? `<div class="linhas" style="align-items:end;margin-top:8px">
            <label class="campo">Data<input id="cl-m-data" type="date"></label>
            <label class="campo">Peso (kg)<input id="cl-m-peso" data-num="dec" inputmode="decimal"></label>
            <label class="campo">Altura (cm)<input id="cl-m-altura" data-num="dec" inputmode="decimal"></label></div>
            <p class="ajuda">Preencha para acrescentar uma medida nova. O histórico não é apagado.</p>` : ''}
    </div>`;
}

/** Lê o formulário aberto: alergias da tela + medidas antigas + (se preenchida) a medida nova. */
export function lerDadosClinicos(raiz, medidasAntigas = []) {
    const alergias = [...raiz.querySelectorAll('[data-linha-alergia]')].map((l) => ({
        substancia: l.querySelector('[data-al-nome]').value, situacao: l.querySelector('[data-al-sit]').value,
    })).filter((a) => String(a.substancia).trim());
    const v = (id) => String(raiz.querySelector('#' + id)?.value ?? '').trim();
    const medidas = [...medidasAntigas];
    if (v('cl-m-data') || v('cl-m-peso') || v('cl-m-altura')) {
        medidas.push({ data: v('cl-m-data'), pesoKg: v('cl-m-peso') || null, alturaCm: v('cl-m-altura') || null });
    }
    return { alergias, medidas };
}
