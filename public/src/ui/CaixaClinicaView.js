// src/ui/CaixaClinicaView.js — aba "Caixa" (admin e atendente): recibos e caixa do dia. Funções puras (string).
// Só valores e nomes: nenhum dado clínico entra no recibo (descrição é livre, mas o formulário avisa).
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { logoValido } from '../utils/logoVetor.js';
import { FORMAS, ROTULO_FORMA, CATEGORIAS_DESPESA, ROTULO_CATEGORIA, resumoDespesas, fmtReais, resumoCaixa, numeroRecibo, valorPorExtenso, fmtCpf, diaBR } from '../utils/clinicaFinanceiro.js';

export const PERIODOS_CAIXA = [{ id: 'dia', rotulo: 'Dia' }, { id: '7', rotulo: '7 dias' }, { id: '30', rotulo: '30 dias' }];
export const DESCRICOES_SUGERIDAS = ['Consulta médica', 'Consulta odontológica', 'Procedimento', 'Exame', 'Retorno', 'Curativo / aplicação'];

const kpi = (valor, rotulo, dica = '', tom = '') => `<div class="rl-kpi ${tom}"><b>${valor}</b><span>${esc(rotulo)}</span>${dica ? `<small>${esc(dica)}</small>` : ''}</div>`;

/** Aba Caixa. `recibos` = lista do período (já carregada); `modo` = 'dia' | '7' | '30'. */
export function htmlCaixa({ recibos = [], modo = 'dia', dia = '', de = '', ate = '', souAdmin = false, pagina = 1, carregando = false, erro = false, despesas = null, paginaDesp = 1 } = {}) {
    const chips = PERIODOS_CAIXA.map((p) => `<button type="button" class="at-chip" data-cx-modo="${p.id}" aria-pressed="${p.id === modo}">${esc(p.rotulo)}</button>`).join('');
    const nav = modo === 'dia'
        ? `<div class="linhas" style="align-items:center"><button type="button" class="btn" id="cx-ontem" aria-label="Dia anterior">‹</button><input id="cx-dia" type="date" value="${esc(dia)}" aria-label="Dia do caixa"><button type="button" class="btn" id="cx-amanha" aria-label="Próximo dia">›</button><button type="button" class="btn" id="cx-hoje">Hoje</button></div>`
        : `<p class="ajuda" style="margin:0">${esc(diaBR(de))} a ${esc(diaBR(ate))}</p>`;
    const topo = `<div class="linhas" style="justify-content:space-between;align-items:center;margin-bottom:8px"><h2 style="margin:0">Caixa</h2><button type="button" class="btn prim" id="cx-novo">+ Emitir recibo</button></div>
        <div class="at-perfis" role="group" aria-label="Período">${chips}</div>${nav}`;
    if (erro) return `<div class="card">${topo}<div class="aviso">Não foi possível carregar o caixa. Tente de novo em instantes.</div></div>`;
    if (carregando) return `<div class="card">${topo}<p class="ajuda">Carregando…</p></div>`;
    const r = resumoCaixa(recibos);
    const maxForma = Math.max(0, ...r.porForma.map((f) => f.total));
    const formas = r.porForma.length
        ? `<h3 class="ag-sub">Por forma de pagamento</h3><div class="cx-formas">${r.porForma.map((f) => `<div class="cx-forma"><span>${esc(ROTULO_FORMA[f.forma] || f.forma)} <small>${f.qtd}</small></span><b>${esc(fmtReais(f.total))}</b><span class="rl-barra"><i style="width:${maxForma ? Math.round((f.total / maxForma) * 100) : 0}%"></i></span></div>`).join('')}</div>`
        : '';
    const profs = souAdmin && r.porProfissional.length
        ? `<h3 class="ag-sub">Por profissional</h3><div class="rl-rolagem"><table class="rl-tab" style="min-width:320px"><thead><tr><th>Profissional</th><th class="rl-num">Recibos</th><th class="rl-num">Total</th></tr></thead><tbody>${r.porProfissional.map((p) => `<tr><td>${esc(p.nome || '—')}</td><td class="rl-num">${p.qtd}</td><td class="rl-num">${esc(fmtReais(p.total))}</td></tr>`).join('')}</tbody></table></div>`
        : '';
    const comDesp = souAdmin && Array.isArray(despesas), rd = comDesp ? resumoDespesas(despesas, r.total) : null;
    const kpisDesp = comDesp ? `${kpi(esc(fmtReais(rd.total)), 'despesas', rd.qtd ? `${rd.qtd} lançamento${rd.qtd === 1 ? '' : 's'}` : '')}${kpi(esc(fmtReais(rd.resultado)), 'resultado', 'recebido − despesas', rd.resultado < 0 ? 'rl-alerta' : '')}` : '';
    const ordenados = [...recibos].sort((a, b) => (b.numero || 0) - (a.numero || 0));
    const pg = paginar(ordenados, pagina);
    const linhas = pg.itens.map((x) => {
        const canc = x.situacao === 'cancelado';
        return `<div class="cx-item ${canc ? 'cx-cancelado' : ''}">
            <div class="cx-num">Nº ${esc(numeroRecibo(x.numero))}<small>${esc(diaBR(x.dia))}</small></div>
            <div class="cx-meio"><b>${esc(x.pacienteNome)}</b><span>${esc(x.descricao)}${x.pagadorNome ? ` · pago por ${esc(x.pagadorNome)}` : ''}</span><small>${esc(ROTULO_FORMA[x.forma] || x.forma)}${x.profissionalNome ? ` · ${esc(x.profissionalNome)}` : ''}${x.notaFiscal ? ` · NF ${esc(x.notaFiscal)}` : ''}${canc ? ` · <b class="cx-tag">CANCELADO</b>${x.motivoCancelamento ? ' (' + esc(x.motivoCancelamento) + ')' : ''}` : ''}</small></div>
            <div class="cx-valor">${esc(fmtReais(x.valorCentavos))}</div>
            <div class="cx-acoes"><button type="button" class="btn" data-cx-imprimir="${esc(x.id)}">🖨 Imprimir</button>${!canc && !x.notaFiscal ? `<button type="button" class="btn" data-cx-nota="${esc(x.id)}">+ Nº da nota</button>` : ''}${souAdmin && !canc ? `<button type="button" class="btn perigo" data-cx-cancelar="${esc(x.id)}">Cancelar</button>` : ''}</div></div>`;
    }).join('');
    const paginas = pg.paginas > 1 ? `<div class="linhas"><button class="btn" data-cx-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button><span class="ajuda">${pg.de}–${pg.ate} de ${pg.total}</span><button class="btn" data-cx-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '';
    return `<div class="card">${topo}
        <div class="rl-kpis" style="margin-top:12px">
            ${kpi(esc(fmtReais(r.total)), 'recebido', modo === 'dia' ? 'sem os cancelados' : 'no período, sem os cancelados')}
            ${kpi(r.qtd, r.qtd === 1 ? 'recibo' : 'recibos')}
            ${kpi(esc(fmtReais(r.ticketMedio)), 'valor médio')}
            ${kpisDesp}
            ${kpi(r.cancelados.qtd, 'cancelados', r.cancelados.qtd ? fmtReais(r.cancelados.total) : '', r.cancelados.qtd ? 'rl-alerta' : '')}
        </div>
        ${formas}${profs}
        <h3 class="ag-sub">Recibos</h3>
        ${recibos.length ? `<div class="cx-lista">${linhas}</div>${paginas}<div class="linhas"><button type="button" class="btn" id="cx-imprimir-caixa">🖨 Imprimir o caixa</button><button type="button" class="btn" id="cx-csv">⬇ Baixar CSV (contador)</button></div>` : '<p class="ag-vazio">Nenhum recibo neste período. Use "+ Emitir recibo" quando o paciente pagar.</p>'}
        ${comDesp ? htmlDespesas(despesas, rd, paginaDesp) : ''}
        <p class="ajuda" style="margin-top:12px">Recibo não é nota fiscal e o sistema não emite nota: emita no portal da prefeitura/Emissor Nacional (com o contador) e anote aqui o número. Um recibo emitido nunca é apagado nem alterado: se houve erro, o administrador cancela (fica registrado) e você emite outro.</p></div>`;
}

/** Seção de despesas (só administrador): categorias, lista paginada e botões. */
function htmlDespesas(lista, rd, pagina) {
    const max = Math.max(0, ...rd.porCategoria.map((c) => c.total));
    const cats = rd.porCategoria.length
        ? `<div class="cx-formas">${rd.porCategoria.map((c) => `<div class="cx-forma"><span>${esc(ROTULO_CATEGORIA[c.categoria] || c.categoria)} <small>${c.qtd}</small></span><b>${esc(fmtReais(c.total))}</b><span class="rl-barra"><i style="width:${max ? Math.round((c.total / max) * 100) : 0}%"></i></span></div>`).join('')}</div>` : '';
    const ord = [...lista].sort((a, b) => String(b.dia).localeCompare(String(a.dia)));
    const pg = paginar(ord, pagina);
    const itens = pg.itens.map((d) => {
        const canc = d.situacao === 'cancelada';
        return `<div class="cx-item ${canc ? 'cx-cancelado' : ''}"><div class="cx-num">${esc(diaBR(d.dia))}</div>
            <div class="cx-meio"><b>${esc(d.descricao)}</b><small>${esc(ROTULO_CATEGORIA[d.categoria] || d.categoria)}${canc ? ` · <b class="cx-tag">CANCELADA</b>${d.motivoCancelamento ? ' (' + esc(d.motivoCancelamento) + ')' : ''}` : ''}</small></div>
            <div class="cx-valor">${esc(fmtReais(d.valorCentavos))}</div>
            <div class="cx-acoes">${canc ? '' : `<button type="button" class="btn perigo" data-dp-cancelar="${esc(d.id)}">Cancelar</button>`}</div></div>`;
    }).join('');
    const paginas = pg.paginas > 1 ? `<div class="linhas"><button class="btn" data-dp-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button><span class="ajuda">${pg.de}–${pg.ate} de ${pg.total}</span><button class="btn" data-dp-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '';
    return `<div class="linhas" style="justify-content:space-between;align-items:center;margin-top:16px"><h3 class="ag-sub" style="margin:0">Despesas <small>(só o administrador vê)</small></h3><button type="button" class="btn prim" id="dp-novo">+ Lançar despesa</button></div>
        ${cats}${lista.length ? `<div class="cx-lista">${itens}</div>${paginas}<div class="linhas"><button type="button" class="btn" id="dp-csv">⬇ Baixar CSV das despesas</button></div>` : '<p class="ag-vazio">Nenhuma despesa neste período. Use "+ Lançar despesa" para aluguel, material, salários etc.</p>'}`;
}

/** Formulário da despesa (dentro do SweetAlert2). */
export function htmlFormDespesa({ hoje = '' } = {}) {
    return `<div class="eq-form"><section><h3>Despesa</h3>
        <label class="eq-campo">Valor (R$)<input id="dp-valor" inputmode="decimal" placeholder="1.200,00" autocomplete="off"></label>
        <label class="eq-campo">Categoria<select id="dp-cat">${CATEGORIAS_DESPESA.map((c) => `<option value="${c}">${esc(ROTULO_CATEGORIA[c])}</option>`).join('')}</select></label>
        <label class="eq-campo">Descrição<input id="dp-desc" maxlength="120" placeholder="Aluguel de dezembro" autocomplete="off"></label>
        <label class="eq-campo">Data<input id="dp-dia" type="date" value="${esc(hoje)}"></label>
        </section></div>`;
}

/** Formulário do recibo (dentro do SweetAlert2). `inicial` = { pacienteId, pacienteNome, profissionalUid, agendamentoId, descricao }. */
export function htmlFormRecibo({ profissionais = [], inicial = {} } = {}) {
    const forma = (f) => `<option value="${f}">${esc(ROTULO_FORMA[f])}</option>`;
    return `<div class="eq-form">
        <section><h3>Paciente</h3>
            ${inicial.pacienteId ? `<p style="margin:0"><b>${esc(inicial.pacienteNome || '')}</b></p><input type="hidden" id="cx-paciente" value="${esc(inicial.pacienteId)}" data-nome="${esc(inicial.pacienteNome || '')}">` : `
            <div class="linhas" style="margin:0"><input id="cx-busca" placeholder="Nome, CPF ou CNS" autocomplete="off" style="flex:1"><button type="button" class="btn" id="cx-buscar">Buscar</button></div>
            <div class="linhas" style="margin:6px 0 0"><button type="button" class="btn" id="cx-novo-pac">+ Cadastrar paciente</button></div>
            <select id="cx-paciente" size="4" style="margin-top:6px" aria-label="Resultado da busca"></select>
            <small id="cx-busca-msg" class="ajuda">Digite pelo menos 3 letras e aperte Enter. Se não achar, use "+ Cadastrar paciente".</small>`}
        </section>
        <section><h3>Pagamento</h3>
            <label class="eq-campo">Valor (R$)<input id="cx-valor" inputmode="decimal" placeholder="150,00" autocomplete="off"></label>
            <label class="eq-campo">Forma de pagamento<select id="cx-forma">${FORMAS.map(forma).join('')}</select></label>
            <label class="eq-campo">Referente a<input id="cx-desc" list="cx-desc-lista" maxlength="120" value="${esc(inicial.descricao || '')}" placeholder="Consulta médica" autocomplete="off"><datalist id="cx-desc-lista">${DESCRICOES_SUGERIDAS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist><small>Descreva só o serviço. Não escreva diagnóstico nem dado de saúde.</small></label>
            <label class="eq-campo">Profissional <small>(opcional)</small><select id="cx-prof"><option value="">Não informar</option>${profissionais.map((m) => `<option value="${esc(m.uid)}" data-nome="${esc(m.nome || m.email || '')}" ${m.uid === inicial.profissionalUid ? 'selected' : ''}>${esc(m.nome || m.email || m.uid)}</option>`).join('')}</select></label>
            <label class="eq-campo">Nº da nota fiscal <small>(opcional; pode anotar depois)</small><input id="cx-nota" maxlength="30" autocomplete="off"></label>
        </section>
        <section><h3>Quem pagou <small>(opcional, se não for o paciente)</small></h3>
            <label class="eq-campo">Nome<input id="cx-pagador" maxlength="120" autocomplete="off"></label>
            <label class="eq-campo">CPF<input id="cx-cpf" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="000.000.000-00"></label>
        </section></div>`;
}

// ── Impressão ──
const CSS = `body{font:13px/1.45 Arial,sans-serif;color:#0f172a;margin:0;padding:18mm 16mm}h1{font-size:18px;margin:0 0 2px}.sub{margin:0 0 14px;color:#475569;font-size:12px}
.rec{border:1.5px solid #0f172a;border-radius:6px;padding:16px 18px}.rec h2{margin:0 0 10px;font-size:15px;letter-spacing:.06em;display:flex;justify-content:space-between}
.valor{font-size:22px;font-weight:700;margin:8px 0 2px}.ext{margin:0 0 12px;color:#334155}.ass{margin-top:46px;border-top:1px solid #0f172a;width:70%;padding-top:4px;font-size:12px}
.rodape{margin-top:16px;color:#64748b;font-size:11px}.cancelado{color:#b91c1c;font-weight:700;border:2px solid #b91c1c;display:inline-block;padding:2px 8px;margin-bottom:8px}
table{width:100%;border-collapse:collapse;margin:8px 0 14px}th{text-align:left;font-size:11px;text-transform:uppercase;color:#475569;border-bottom:2px solid #cbd5e1;padding:4px 6px}td{padding:5px 6px;border-bottom:1px solid #e2e8f0}.n{text-align:right;font-variant-numeric:tabular-nums}
@page{size:A4;margin:0}.logo{display:block;max-height:18mm;max-width:55mm;margin-bottom:6px}`;
export const logoClinica = (c) => logoValido(c.config?.logo) || '';
const logoImg = (l) => { const v = logoValido(l); return v ? `<img class="logo" src="${esc(v)}" alt="Logo">` : ''; };
const cabecalho = (c) => `${logoImg(c.config?.logo)}<h1>${esc(c.nome || 'Clínica')}</h1><p class="sub">${[c.cnpj ? 'CNPJ ' + esc(c.cnpj) : '', c.endereco ? esc(typeof c.endereco === 'string' ? c.endereco : '') : '', c.telefone ? esc(c.telefone) : ''].filter(Boolean).join(' · ')}</p>`;

/** Recibo para imprimir (A4, metade superior; cabe também em A5). */
export function htmlReciboImpressao({ clinica = {}, recibo = {}, emitidoPor = '' } = {}) {
    const x = recibo, quem = x.pagadorNome || x.pacienteNome;
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo ${esc(numeroRecibo(x.numero))}</title><style>${CSS}</style></head><body>${cabecalho(clinica)}
        <div class="rec">${x.situacao === 'cancelado' ? '<div class="cancelado">RECIBO CANCELADO</div>' : ''}
        <h2><span>RECIBO</span><span>Nº ${esc(numeroRecibo(x.numero))}</span></h2>
        <div class="valor">${esc(fmtReais(x.valorCentavos))}</div><p class="ext">(${esc(valorPorExtenso(x.valorCentavos))})</p>
        <p>Recebemos de <b>${esc(quem)}</b>${x.pagadorCpf ? `, CPF ${esc(fmtCpf(x.pagadorCpf))}` : ''}, a quantia acima, referente a <b>${esc(x.descricao)}</b>${x.pagadorNome ? `, prestado ao paciente <b>${esc(x.pacienteNome)}</b>` : ''}.</p>
        <p>Forma de pagamento: ${esc(ROTULO_FORMA[x.forma] || x.forma)}. Data: ${esc(diaBR(x.dia))}.${x.profissionalNome ? ` Profissional: ${esc(x.profissionalNome)}.` : ''}</p>
        <div class="ass">${esc(clinica.nome || 'Clínica')}${emitidoPor ? ' · emitido por ' + esc(emitidoPor) : ''}</div></div>
        <p class="rodape">Este recibo comprova o pagamento recebido e não substitui nota fiscal.</p></body></html>`;
}

/** Fechamento do caixa para imprimir (valores por forma e lista de recibos). Contém nomes de pacientes: uso interno. */
export function htmlCaixaImpressao({ clinicaNome = '', logo = '', recibos = [], rotuloPeriodo = '', emitidoPor = '' } = {}) {
    const r = resumoCaixa(recibos), ord = [...recibos].sort((a, b) => (a.numero || 0) - (b.numero || 0));
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Caixa ${esc(rotuloPeriodo)}</title><style>${CSS}</style></head><body>
        ${logoImg(logo)}<h1>${esc(clinicaNome || 'Clínica')}</h1><p class="sub">Caixa · ${esc(rotuloPeriodo)} · ${r.qtd} recibo${r.qtd === 1 ? '' : 's'} · total ${esc(fmtReais(r.total))}</p>
        ${r.porForma.length ? `<table><thead><tr><th>Forma</th><th class="n">Recibos</th><th class="n">Total</th></tr></thead><tbody>${r.porForma.map((f) => `<tr><td>${esc(ROTULO_FORMA[f.forma])}</td><td class="n">${f.qtd}</td><td class="n">${esc(fmtReais(f.total))}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="n"><b>${r.qtd}</b></td><td class="n"><b>${esc(fmtReais(r.total))}</b></td></tr></tbody></table>` : '<p>Sem recibos no período.</p>'}
        ${ord.length ? `<table><thead><tr><th>Nº</th><th>Data</th><th>Paciente</th><th>Referente a</th><th>Forma</th><th>NF</th><th class="n">Valor</th></tr></thead><tbody>${ord.map((x) => `<tr${x.situacao === 'cancelado' ? ' style="text-decoration:line-through;color:#94a3b8"' : ''}><td>${esc(numeroRecibo(x.numero))}</td><td>${esc(diaBR(x.dia))}</td><td>${esc(x.pacienteNome)}</td><td>${esc(x.descricao)}</td><td>${esc(ROTULO_FORMA[x.forma] || x.forma)}</td><td>${esc(x.notaFiscal || '')}</td><td class="n">${esc(fmtReais(x.valorCentavos))}</td></tr>`).join('')}</tbody></table>` : ''}
        ${r.cancelados.qtd ? `<p>Cancelados (fora do total): ${r.cancelados.qtd} recibo${r.cancelados.qtd === 1 ? '' : 's'}, ${esc(fmtReais(r.cancelados.total))}.</p>` : ''}
        <p class="rodape">Emitido${emitidoPor ? ' por ' + esc(emitidoPor) : ''}. Documento de uso interno: contém nomes de pacientes, guarde com cuidado.</p></body></html>`;
}
