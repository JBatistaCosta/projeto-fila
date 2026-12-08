// Aba "Calculadoras" do módulo do médico: só monta o HTML (a ligação com a página fica em prescricaoApp.js).
// Plano e decisões: docs/calculadoras-clinicas-plano.md. Apoio à decisão: nada é gravado, nem no paciente.
import { sanitizarNumero } from './padroesCampos.js';
import { recomendacaoAtiva, avisoAtivo } from '../utils/configClinica.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { CALCULADORAS, ESPECIALIDADES, TEMAS } from '../data/calculadoras/index.js';
import { calcular, formatarNumero, formatarPontos } from '../utils/calculadoras.js';
import { paginar } from '../utils/paginacao.js';
import { estadoRevisao, rotuloEstado } from '../utils/revisaoCalculadoras.js';

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Estado limpo da aba (cada vez que a aba abre, nada de paciente ou valor anterior fica). */
export const estadoCalcInicial = () => ({ id: null, busca: '', esp: '', tema: '', agrupar: '', valores: {}, doCadastro: [], paciente: null, nomePaciente: '', cal: { aberto: false, todos: false, grupo: '' } });

/** Calculadoras que combinam com a busca (nome, finalidade ou especialidade, sem acento). */
export function filtrarCalculadoras(busca = '', lista = CALCULADORAS, { esp = '', tema = '' } = {}) {
    const t = semAcento(busca).trim();
    if (esp) lista = lista.filter(c => (c.especialidades || []).includes(esp));
    if (tema) lista = lista.filter(c => c.tema === tema);
    if (!t) return lista;
    return lista.filter(c => semAcento([c.nome, c.finalidade, c.id, ...(c.especialidades || []).map(e => ESPECIALIDADES[e] || e)].join(' ')).includes(t));
}

/** Ordena por grupo (tema ou especialidade principal) mantendo a ordem original dentro de cada grupo. */
function grupoDe(c, agrupar) { return agrupar === 'tema' ? (TEMAS[c.tema] || 'Outras') : agrupar === 'esp' ? (ESPECIALIDADES[(c.especialidades || [])[0]] || 'Outras') : ''; }
export function htmlListaCalculadoras({ busca = '', pagina = 1, esp = '', tema = '', agrupar = '', lista = CALCULADORAS, aviso = '' } = {}) {
    let achadas = filtrarCalculadoras(busca, lista, { esp, tema });
    if (agrupar) { const g = (c) => grupoDe(c, agrupar); const ordem = [...new Set(achadas.map(g))].sort((a, b) => a.localeCompare(b, 'pt-BR')); achadas = [...achadas].sort((a, b) => ordem.indexOf(g(a)) - ordem.indexOf(g(b))); }
    const pg = paginar(achadas, pagina);
    let ultimo = null;
    const linhas = pg.itens.map(c => { const g = agrupar ? grupoDe(c, agrupar) : null; const cab = g !== null && g !== ultimo ? `<h3 class="calc-grupo" style="margin:14px 0 4px;font-size:14px;color:#334155">${esc(g)}</h3>` : ''; ultimo = g; return cab + `<div class="local" data-calc-abrir="${esc(c.id)}" style="cursor:pointer">
            <div><b>${esc(c.nome)}</b>${c.status === 'a_conferir' ? ' <span class="ajuda" style="display:inline;margin:0">· a conferir</span>' : ''}
                <span>${esc(c.finalidade)}</span>
                <span>${esc((c.especialidades || []).map(e => ESPECIALIDADES[e] || e).join(' · '))}${c.tema ? ' · ' + esc(TEMAS[c.tema] || '') : ''}</span></div>
            <button class="btn prim" type="button">Abrir</button></div>`; }).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="calc">
            <button class="btn" data-pag="calc:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="calc:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return `<section class="card">
        <h2>Calculadoras clínicas</h2>
        ${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}
        <p class="ajuda">Escores e fórmulas para apoiar o raciocínio clínico. O resultado é <b>apoio à decisão</b>: não substitui o julgamento do médico, nada fica gravado e o conteúdo está <b>a conferir</b>.</p>
        <input id="calc-busca" class="busca" placeholder="Buscar por nome ou especialidade (ex.: apendicite, rim, pneumonia)" value="${esc(busca)}" autocomplete="off">
        <div class="linhas" style="margin-top:8px;gap:8px;flex-wrap:wrap">
            <label class="campo" style="flex:1;min-width:150px">Especialidade<select id="calc-esp"><option value="">Todas</option>${Object.entries(ESPECIALIDADES).map(([k, n]) => `<option value="${esc(k)}" ${esp === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            <label class="campo" style="flex:1;min-width:150px">Objetivo<select id="calc-tema"><option value="">Todos</option>${Object.entries(TEMAS).map(([k, n]) => `<option value="${esc(k)}" ${tema === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            <label class="campo" style="flex:1;min-width:150px">Agrupar por<select id="calc-agrupar"><option value="">Sem grupos</option><option value="tema" ${agrupar === 'tema' ? 'selected' : ''}>Objetivo</option><option value="esp" ${agrupar === 'esp' ? 'selected' : ''}>Especialidade</option></select></label>
        </div>
        ${achadas.length ? linhas + nav : '<p class="ajuda" style="margin-top:10px">Nenhuma calculadora encontrada.</p>'}
    </section>`;
}

/** O campo aceita casas decimais? (passo menor que 1) */
export { sanitizarNumero };
function casasPermitidas(c) { return Number(c.passo) > 0 && Number(c.passo) < 1; }

function htmlCampo(c, estado) {
    const v = estado.valores[c.id];
    const cad = estado.doCadastro.includes(c.id) ? ' <span class="calc-cad">do cadastro</span>' : '';
    if (c.tipo === 'sim_nao') {
        // interruptor Sim/Não (padrão do módulo): Sim vermelho quando o item soma pontos (achado de risco), verde quando não soma ou subtrai; Não cinza
        return `<label class="calc-item"><input type="checkbox" class="sw" role="switch" data-tom="${(c.pontos || 0) > 0 ? 'risco' : 'ok'}" data-calc-campo="${esc(c.id)}" ${v === true ? 'checked' : ''}> <span class="calc-rot">${esc(c.rotulo)}</span> ${c.pontos ? `<em>${formatarPontos(c.pontos)}</em>` : ''}</label>`;
    }
    if (c.tipo === 'numero') {
        return `<label class="campo">${esc(c.rotulo)}${c.opcional ? ' <span class="calc-cad">opcional</span>' : ''}${cad}
            <span class="calc-un-wrap"><input inputmode="${casasPermitidas(c) ? 'decimal' : 'numeric'}" autocomplete="off" maxlength="8" data-num="${casasPermitidas(c) ? 'dec' : 'int'}${(c.min ?? 0) < 0 ? 'neg' : ''}" data-calc-campo="${esc(c.id)}" value="${esc(v ?? '')}"${c.min !== undefined || c.max !== undefined ? ` placeholder="${esc([c.min, c.max].filter(x => x !== undefined).join(' a '))}"` : ''}>${c.unidade ? `<span class="calc-un">${esc(c.unidade)}</span>` : ''}</span>${c.dica ? `<small>${esc(c.dica)}</small>` : ''}</label>`;
    }
    if (c.tipo === 'data') {
        return `<label class="campo">${esc(c.rotulo)}${c.opcional ? ' <span class="calc-cad">opcional</span>' : ''}
            <input type="date" id="calc-d-${esc(c.id)}" data-calc-campo="${esc(c.id)}" value="${esc(v ?? '')}">${c.dica ? `<small>${esc(c.dica)}</small>` : ''}</label>`;
    }
    if (c.opcoes.some(o => o.figura)) {
        // opções com figura: cartões clicáveis (rádio); a figura é desenho próprio e fixo do sistema
        return `<fieldset class="calc-cartoes"><legend>${esc(c.rotulo)}</legend><div class="calc-cartoes-grade">${c.opcoes.map(o => `<label class="calc-cartao"><input type="radio" name="calc-f-${esc(c.id)}" value="${esc(o.valor)}" data-calc-campo="${esc(c.id)}" ${(v ?? c.padrao) === o.valor ? 'checked' : ''}>
            <span class="calc-fig">${o.figura || ''}</span><span class="calc-cartao-rot">${esc(o.rotulo)}</span>${o.pontos ? `<em>${formatarPontos(o.pontos)}</em>` : ''}</label>`).join('')}</div></fieldset>`;
    }
    return `<label class="campo">${esc(c.rotulo)}${cad}
        <select data-calc-campo="${esc(c.id)}">${c.padrao === undefined ? '<option value="">Escolha…</option>' : ''}${c.opcoes.map(o => `<option value="${esc(o.valor)}" ${(v ?? c.padrao) === o.valor ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('')}</select>${c.dica ? `<small>${esc(c.dica)}</small>` : ''}</label>`;
}

/** Campos em ordem; `secao` no campo abre um título (ocupa a linha toda) para agrupar o formulário. */
function htmlCampos(campos, estado) {
    return campos.map(c => (c.secao ? `<h3 class="calc-secao">${esc(c.secao)}</h3>` : '') + htmlCampo(c, estado)).join('');
}

/** Gráficos das curvas: botões "Escore z" e "Percentis" (a escolha vale até trocar de novo, mesmo com o resultado refeito). */
let modoGrafico = 'z';
if (typeof document !== 'undefined') document.addEventListener('change', (e) => { if (e.target?.name === 'calc-graf-modo') { modoGrafico = e.target.value === 'p' ? 'p' : 'z'; document.querySelectorAll('.calc-graficos').forEach((d) => { d.dataset.modo = modoGrafico; }); } });
function htmlGraficos(gs) {
    return `<details class="calc-graficos" open data-modo="${modoGrafico}"><summary>Curvas de crescimento (OMS) com o ponto da criança</summary>
        <div class="calc-graf-modo"><label><input type="radio" name="calc-graf-modo" value="z" ${modoGrafico === 'z' ? 'checked' : ''}> Escore z</label> <label><input type="radio" name="calc-graf-modo" value="p" ${modoGrafico === 'p' ? 'checked' : ''}> Percentis</label></div>
        ${gs.map((g) => `<figure><div class="g-z">${g.z}</div><div class="g-p">${g.p}</div></figure>`).join('')}
        <p class="ajuda">Escore z: mediana (verde), ±1 (cinza), ±2 (laranja) e ±3 (vermelho tracejado). Percentis: P3 e P97 (vermelho tracejado), P15 e P85 (laranja), P50 (verde). Ponto azul = medida da criança (idade corrigida, se aplicável).</p></details>`;
}

/** Resultado (refeito a cada mudança nos campos). */
export function htmlResultado(calc, r, cfg = null) {
    const aviso = `<p class="ajuda" style="margin:10px 0 0">${esc(calc.aviso)}</p>`;
    if (r.erros.length) return `<div class="aviso">${r.erros.map(esc).join('<br>')}</div>${aviso}`;
    if (!r.completo) return `<p class="ajuda">Para calcular, preencha: ${r.faltando.map(esc).join('; ')}.</p>${aviso}`;
    const grande = calc.tipo === 'formula' ? (calc.ocultarValor ? '' : esc(r.valorTexto)) : r.semTotal ? '' : `${formatarNumero(r.total)} <small>de ${formatarNumero(calc.pontuacaoMaxima)}</small>`;
    return `<div class="calc-res">
            ${grande ? `<div class="calc-valor">${grande}</div>` : ''}
            ${r.extras?.length ? `<ul class="calc-lista">${r.extras.map(e => `<li>${esc(e.rotulo)}: <b>${esc(e.texto)}</b></li>`).join('')}</ul>` : ''}
            ${r.graficos?.length ? htmlGraficos(r.graficos) : ''}
            ${r.faixa ? `<div class="calc-faixa">${esc(r.faixa.rotulo)}</div><p>${esc(r.faixa.interpretacao)}</p>` : ''}
            ${r.faixa?.recomendacao && recomendacaoAtiva(cfg, calc) ? `<div class="calc-rec"><b>Recomendação (a conferir):</b> ${esc(r.faixa.recomendacao)}<br><small>${esc(calc.recomendacoesFonte)}</small></div>` : ''}
            ${avisoAtivo(cfg, 'populacao') ? r.avisos.map(a => `<div class="aviso">⚠ ${esc(a)}</div>`).join('') : ''}
            ${r.marcados.length ? `<details><summary>Como foi calculado</summary><ul>${r.marcados.map(m => `<li>${esc(m.rotulo)} <b>${formatarPontos(m.pontos)}</b></li>`).join('')}</ul></details>` : ''}
            <div class="linhas"><button class="btn prim" type="button" id="calc-copiar">Copiar texto para o prontuário</button>${calc.impressao ? '<button class="btn" type="button" data-calc-imprimir="a5" title="Imprime em folha A5 (meia folha), uma coluna">🖨 Imprimir A5</button><button class="btn" type="button" data-calc-imprimir="a4" title="Imprime em folha A4, duas colunas">🖨 Imprimir A4</button>' : ''}</div>
        </div>${aviso}`;
}

/** Calendário de marcos (botão que desce a lista). Vazio se a calculadora não tem marcos ou o cálculo está incompleto. */
export function htmlCalendario(r, cal = {}) {
    if (!r?.marcos?.length) return '';
    const aberto = !!cal.aberto, todos = !!cal.todos, grupo = cal.grupo || '';
    const grupos = [...new Map(r.marcos.map(m => [m.grupo, m.grupoRotulo])).entries()];
    const lista = r.marcos.filter(m => (todos || m.ess) && (!grupo || m.grupo === grupo)).sort((a, b) => a.fimOrd - b.fimOrd);
    const linha = (m) => `<li class="cal-m cal-${m.estado}">
        <div><b>${esc(m.rotulo)}</b>${m.nota ? `<br><small>${esc(m.nota)}</small>` : ''}</div>
        <div class="cal-datas">${m.ponto ? esc(m.inicio) : `${esc(m.inicio)} a ${esc(m.fim)}`}<br><small>${esc(m.ig)} sem</small></div>
        <div class="cal-estado">${esc(m.quando)}</div></li>`;
    return `<button class="btn" type="button" id="cal-botao" aria-expanded="${aberto}" aria-controls="cal-painel">📅 Calendário da gestação ${aberto ? '▲' : '▼'}</button>
        ${aberto ? `<div id="cal-painel" class="cal-painel">
            <div class="linhas" style="gap:8px;flex-wrap:wrap;margin-bottom:6px">
                <select id="cal-grupo" aria-label="Tipo de marco"><option value="">Todos os tipos</option>${grupos.map(([k, t]) => `<option value="${esc(k)}"${k === grupo ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
                <label class="ajuda" style="margin:0"><input type="checkbox" id="cal-todos"${todos ? ' checked' : ''}> Ver todos os marcos</label>
                <button class="btn" type="button" id="cal-copiar">Copiar calendário</button>
            </div>
            <ul class="cal-lista">${lista.map(linha).join('') || '<li class="ajuda">Nenhum marco nesse tipo.</li>'}</ul>
            <p class="ajuda">Datas pela datação adotada acima. Janelas de referência, a conferir (Ministério da Saúde, FEBRASGO, ACOG); a indicação de cada exame é do médico. Nada é gravado.</p>
        </div>` : ''}`;
}

/** `opcoes.semPaciente`: página pública (sem login, sem busca de paciente). */
export function htmlCalculadora(calc, estado, cfg = null, revisao = null, { semPaciente = false } = {}) {
    const r = calcular(calc, estado.valores);
    return `<section class="card">
        <div class="linhas" style="margin:0 0 8px"><button class="btn" type="button" id="calc-voltar">← Voltar</button><button class="btn" type="button" id="calc-copiar-link" title="Copia o endereço público desta calculadora">🔗 Copiar link</button></div>
        <h2>${esc(calc.nome)}</h2>
        <p class="ajuda">${esc(calc.finalidade)}<br><b>Para quem:</b> ${esc(calc.populacao)}</p>
        ${semPaciente ? '' : `<label class="campo" style="margin-bottom:10px">Paciente (opcional: só preenche idade, sexo, peso e altura; nada é gravado)
            <span style="position:relative;display:block"><input id="calc-paciente" class="busca" placeholder="Buscar paciente cadastrado" autocomplete="off" value="${esc(estado.nomePaciente || '')}"></span></label>`}
        <div class="grade" id="calc-campos">${htmlCampos(calc.campos, estado)}</div>
        <div class="linhas" style="margin-top:10px;gap:8px;flex-wrap:wrap">
            <button class="btn prim" type="button" id="calc-calcular">${r.completo ? 'Recalcular' : 'Calcular'}</button>
            <button class="btn" type="button" id="calc-limpar">Limpar</button>
            <small style="color:#475569;font-size:12px">O resultado também atualiza sozinho. Recalcular refaz a conta (útil para "hoje").</small>
        </div>
        <div id="calc-resultado" style="margin-top:12px">${htmlResultado(calc, r, cfg)}</div>
        <div id="calc-calendario" style="margin-top:10px">${htmlCalendario(r, estado.cal)}</div>
        ${avisoAtivo(cfg, 'cuidados') ? `<h3 class="calc-h">Cuidados</h3>
        <ul class="calc-lista">${(calc.naoUsarSe || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        ${avisoAtivo(cfg, 'notas') && (calc.notas || []).length ? `<h3 class="calc-h">Notas</h3><ul class="calc-lista">${calc.notas.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        <h3 class="calc-h">Fontes</h3>
        <ul class="calc-lista">${calc.fontes.map(f => `<li>${esc(f.citacao)} <a href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">Abrir a fonte</a></li>`).join('')}</ul>
        <p class="ajuda">Versão ${esc(calc.versao)} · atualizada em ${esc(calc.atualizadoEm)} · ${calc.status === 'a_conferir' ? esc(rotuloEstado(estadoRevisao(calc, revisao))) : 'revisada'}</p>
    </section>`;
}
