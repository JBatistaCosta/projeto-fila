// src/ui/ExpedienteClinicaView.js
// HTML do expediente, da duração padrão e dos bloqueios de horário da clínica (etapa 4b). Funções puras (string).
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { hhmm, minutosDeHora, diaBR } from '../utils/clinicaAgenda.js';
import { ORDEM_DIAS, NOME_DIA, ROTULO_ALVO, ALVOS_BLOQUEIO, DURACAO_PADRAO_MIN, normalizarExpediente, temExpediente, textoDia } from '../utils/clinicaExpediente.js';

/** Cartão "Expediente e duração". Só admin vê o botão de editar. */
export function htmlConfigAgenda({ config = {}, souAdmin = false } = {}) {
    const exp = config.expediente;
    const linhas = temExpediente(exp)
        ? ORDEM_DIAS.map((d) => `<div style="display:flex;gap:10px;font-size:13px;padding:2px 0"><span style="min-width:120px;font-weight:700">${esc(NOME_DIA[d])}</span><span style="${textoDia(exp, d) === 'Fechado' ? 'color:#94a3b8' : ''}">${esc(textoDia(exp, d))}</span></div>`).join('')
        : '<p class="ajuda">Expediente não definido: a agenda aceita qualquer horário. Defina para impedir marcações fora do expediente.</p>';
    return `<div class="card"><h2>Expediente e duração</h2>
        <p style="margin:0 0 8px;font-size:13px"><b>Duração padrão do atendimento:</b> ${esc(config.duracaoPadraoMin || DURACAO_PADRAO_MIN)} min <span class="ajuda">(cada profissional pode ter a sua, em Equipe)</span></p>
        ${linhas}
        ${souAdmin ? '<div class="linhas"><button class="btn prim" id="btn-config-agenda">Editar expediente e duração</button></div>' : ''}</div>`;
}

const par = (d, n, ini, fim) => `<input type="time" data-exp="${d}-${n}-i" value="${esc(ini != null ? hhmm(ini) : '')}" aria-label="${esc(NOME_DIA[d])}, período ${n + 1}, início"><span aria-hidden="true">até</span><input type="time" data-exp="${d}-${n}-f" value="${esc(fim != null ? hhmm(fim) : '')}" aria-label="${esc(NOME_DIA[d])}, período ${n + 1}, fim">`;

export function htmlFormConfig({ config = {} } = {}) {
    const exp = normalizarExpediente(config.expediente);
    return `<div class="eq-form">
        <section><h3>Duração padrão</h3>
            <label class="eq-campo">Minutos por atendimento<input id="cfg-dur" data-num="int" inputmode="numeric" placeholder="${DURACAO_PADRAO_MIN}" value="${esc(config.duracaoPadraoMin || '')}"></label>
        </section>
        <section><h3>Logo da clínica <small>(recibos, caixa e agenda impressos)</small></h3>
            <div class="linhas" style="align-items:center"><div id="cfg-logo-prev" style="min-width:120px;min-height:56px;border:1px dashed #94a3b8;border-radius:8px;padding:6px;display:flex;align-items:center;justify-content:center"></div>
            <button type="button" class="btn" id="cfg-logo-btn">🎨 Logo em código</button><button type="button" class="btn perigo" id="cfg-logo-rem">Remover</button></div>
            <p class="ajuda" style="margin:4px 0 0">Converta uma imagem em desenho (SVG) ou crie um logo com texto. Não usa envio de arquivo.</p>
            <div class="linhas" style="margin-top:6px"><input type="text" id="cfg-logo-link" inputmode="url" maxlength="500" placeholder="ou cole o link da imagem: https://…" aria-label="Link da imagem do logo" style="flex:1;min-width:180px"><button type="button" class="btn" id="cfg-logo-usar-link">🔗 Usar link</button></div>
        </section>
        <section><h3>Expediente semanal</h3>
            <p class="ajuda" style="margin:0 0 6px">Preencha até 2 períodos por dia (ex.: manhã e tarde). Dia sem horário = fechado. Tudo vazio = sem restrição.</p>
            <div class="eq-atalhos"><button type="button" class="btn" id="cfg-copiar">Repetir segunda-feira de terça a sexta</button> <button type="button" class="btn" id="cfg-limpar">Limpar tudo</button></div>
            ${ORDEM_DIAS.map((d) => `<div class="eq-exp"><span class="eq-rotulo">${esc(NOME_DIA[d])}</span><div class="eq-exp-periodos">${par(d, 0, exp[d]?.[0]?.ini, exp[d]?.[0]?.fim)}</div><div class="eq-exp-periodos">${par(d, 1, exp[d]?.[1]?.ini, exp[d]?.[1]?.fim)}</div></div>`).join('')}
        </section></div>`;
}

/** Lê o formulário do expediente: { duracaoPadraoMin|null, dados } (dados = { d: [[ini, fim], [ini, fim]] } em texto). */
export function lerFormConfig(raiz) {
    const dur = String(raiz.querySelector('#cfg-dur')?.value ?? '').trim();
    const dados = {};
    for (const d of ORDEM_DIAS) dados[d] = [0, 1].map((n) => [raiz.querySelector(`[data-exp="${d}-${n}-i"]`)?.value ?? '', raiz.querySelector(`[data-exp="${d}-${n}-f"]`)?.value ?? '']);
    return { duracaoPadraoMin: dur === '' ? null : Number(dur), dados };
}

const nav = (pg) => (pg.paginas > 1 ? `<div class="linhas">
    <button class="btn" data-pag-bloq="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-pag-bloq="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

/** Texto de um bloqueio: "Sala 1 · 10:00–11:00" etc. */
export const textoAlvo = (b, { salas = {}, nomes = {} } = {}) => (b.alvo === 'clinica' ? 'Clínica toda' : b.alvo === 'sala' ? (salas[b.alvoId] || 'Sala removida') : (nomes[b.alvoId] || 'Profissional'));

/** Cartão "Bloqueios de horário": mais recentes primeiro, 10 por página. */
export function htmlBloqueios({ bloqueios = [], salas = {}, nomes = {}, souAdmin = false, pagina = 1 } = {}) {
    const ord = bloqueios.slice().sort((a, b) => (a.ativo === false) - (b.ativo === false) || (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : a.inicioMin - b.inicioMin));
    const pg = paginar(ord, pagina);
    const linhas = pg.itens.map((b) => `<div class="hist" style="padding:8px 0;${b.ativo === false ? 'opacity:.6' : ''}">
        <b>${esc(diaBR(b.dia))}</b> · ${b.inicioMin === 0 && b.fimMin === 1440 ? 'dia inteiro' : `${esc(hhmm(b.inicioMin))}–${esc(hhmm(b.fimMin))}`} · ${esc(textoAlvo(b, { salas, nomes }))}${b.ativo === false ? ' · <i>desativado</i>' : ''}
        ${b.motivo ? `<div style="font-size:12px;color:#475569">${esc(b.motivo)}</div>` : ''}
        ${souAdmin ? `<div class="linhas" style="margin-top:6px"><button class="btn ${b.ativo === false ? '' : 'perigo'}" data-${b.ativo === false ? 'reativar' : 'desativar'}-bloq="${esc(b.id)}">${b.ativo === false ? 'Reativar' : 'Desativar'}</button></div>` : ''}</div>`).join('');
    return `<div class="card"><h2>Bloqueios de horário</h2>
        <p class="ajuda">Feriado, manutenção de sala, férias ou ausência de um profissional. A agenda não deixa marcar nos horários bloqueados.</p>
        ${linhas || '<p class="ajuda">Nenhum bloqueio cadastrado.</p>'}${nav(pg)}
        ${souAdmin ? '<div class="linhas"><button class="btn prim" id="btn-add-bloq">+ Bloquear horário</button></div>' : ''}</div>`;
}

export function htmlFormBloqueio({ dia, salas = [], profissionais = [] } = {}) {
    return `<div class="eq-form">
        <section><h3>O que bloquear</h3>
            <label class="eq-campo">Bloquear<select id="bl-alvo">${ALVOS_BLOQUEIO.map((a) => `<option value="${a}">${esc(ROTULO_ALVO[a])}</option>`).join('')}</select></label>
            <label class="eq-campo" id="bl-bloco-sala">Sala<select id="bl-sala">${salas.map((s) => `<option value="${esc(s.id)}">${esc(s.nome)}</option>`).join('')}</select></label>
            <label class="eq-campo" id="bl-bloco-prof">Profissional<select id="bl-prof">${profissionais.map((m) => `<option value="${esc(m.uid)}">${esc(m.nome || m.email || m.uid)}</option>`).join('')}</select></label>
        </section>
        <section><h3>Quando</h3>
            <label class="eq-campo">Dia<input id="bl-dia" type="date" value="${esc(dia)}"></label>
            <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px"><input type="checkbox" class="sw" id="bl-inteiro"> Dia inteiro</label>
            <div class="eq-duo" id="bl-horas">
                <label class="eq-campo">Das<input id="bl-ini" type="time"></label>
                <label class="eq-campo">Até<input id="bl-fim" type="time"></label>
            </div>
            <label class="eq-campo">Motivo (opcional)<input id="bl-motivo" maxlength="120" placeholder="Ex.: feriado, manutenção do aparelho"></label>
        </section></div>`;
}

/** Mostra só o que o alvo pede e esconde as horas quando for o dia inteiro. */
export function ajustarFormBloqueio(raiz) {
    const alvo = raiz.querySelector('#bl-alvo').value;
    raiz.querySelector('#bl-bloco-sala').style.display = alvo === 'sala' ? '' : 'none';
    raiz.querySelector('#bl-bloco-prof').style.display = alvo === 'profissional' ? '' : 'none';
    raiz.querySelector('#bl-horas').style.display = raiz.querySelector('#bl-inteiro').checked ? 'none' : '';
}

/** Lê o formulário e devolve o bloqueio cru (ainda sem validar). */
export function lerFormBloqueio(raiz) {
    const v = (id) => raiz.querySelector('#' + id)?.value ?? '';
    const alvo = v('bl-alvo'), inteiro = raiz.querySelector('#bl-inteiro')?.checked === true;
    return {
        dia: v('bl-dia'), alvo, alvoId: alvo === 'sala' ? v('bl-sala') : (alvo === 'profissional' ? v('bl-prof') : ''),
        inicioMin: inteiro ? 0 : minutosDeHora(v('bl-ini')), fimMin: inteiro ? 1440 : minutosDeHora(v('bl-fim')), motivo: v('bl-motivo').trim(), ativo: true,
    };
}
