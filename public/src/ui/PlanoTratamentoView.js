// Folha "Seu tratamento" (A4): quadro do dia + linha do tempo, em letra grande e cores simples, para o paciente entender a receita.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { PERIODOS, hh } from '../utils/planoTratamento.js';

const CORES = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#be185d', '#4d7c0f'];
const dataBR = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d; };

const textoUso = (l) => [l.momento && l.momento.toLowerCase(), l.condicao && `se ${l.condicao.toLowerCase()}`].filter(Boolean).join(' · ');
const paraQue = (l) => (l.finalidade ? `<small class="para">Para: ${esc(l.finalidade)}</small>` : '') + (l.cuidados ? `<small class="cui">Cuidado: ${esc(l.cuidados)}</small>` : '');

function quadroDoDia(plano) {
    const fixos = plano.linhas.map((l, i) => ({ l, cor: CORES[i % CORES.length] })).filter(({ l }) => l.quando.length);
    if (!fixos.length) return '';
    const cab = PERIODOS.map((p) => `<th><div class="pi">${p.icone}</div>${esc(p.nome)}<small>${esc(p.faixa)}</small></th>`).join('');
    const linhas = fixos.map(({ l, cor }) => {
        const celulas = PERIODOS.map((p) => {
            const aqui = l.quando.filter((q) => q.periodo === p.id);
            if (!aqui.length) return '<td></td>';
            const horas = aqui.filter((q) => q.hora != null).map((q) => hh(q.hora)).join(' · ');
            return `<td class="on" style="--c:${cor}"><b>${esc(l.dose || 'tomar')}</b>${horas ? `<span class="h">${esc(horas)}</span>` : ''}${l.avisoDia ? `<span class="h">${esc(l.avisoDia)}</span>` : ''}</td>`;
        }).join('');
        const uso = textoUso(l);
        return `<tr><th class="nome" style="--c:${cor}"><span class="dot"></span>${esc(l.nome)}${paraQue(l)}${uso ? `<small>${esc(uso)}</small>` : ''}</th>${celulas}</tr>`;
    }).join('');
    return `<h2>Quando tomar, no dia a dia</h2><table class="q"><thead><tr><th></th>${cab}</tr></thead><tbody>${linhas}</tbody></table>${plano.horariosFixos ? '<p class="nota">Os horários são sugestões usuais; ajuste à sua rotina mantendo o intervalo entre as doses.</p>' : ''}`;
}

function linhaDoTempo(plano, inicio) {
    const itens = plano.linhas.map((l, i) => ({ l, cor: CORES[i % CORES.length] })).filter(({ l }) => l.tipo !== 'livre');
    if (!itens.length) return '';
    const escala = plano.maxDias || 30;
    const passo = escala <= 10 ? 1 : escala <= 31 ? 7 : escala <= 120 ? 30 : 60;
    const marcas = [];
    for (let d = 1; d <= escala; d += passo) marcas.push(d);
    if (marcas[marcas.length - 1] !== escala && escala - marcas[marcas.length - 1] >= passo / 2) marcas.push(escala);
    const pos = (d) => `${(((d - 1) / escala) * 100).toFixed(2)}%`;
    const eixo = marcas.map((d) => `<span style="left:${pos(d)}${(d - 1) / escala > 0.85 ? ';transform:translateX(-100%);text-align:right' : ''}">Dia ${d}<small>${esc(dataBR(somaDias(inicio, d - 1)))}</small></span>`).join('');
    const barras = itens.map(({ l, cor }) => {
        let dias = l.continuo ? escala : (l.dias || (l.tipo === 'sob_demanda' ? escala : 0));
        let rotulo;
        if (l.continuo) rotulo = 'uso contínuo, sem data para parar';
        else if (l.tipo === 'unica') rotulo = 'dose única';
        else if (l.dias) rotulo = `${l.dias} ${l.dias === 1 ? 'dia' : 'dias'}`;
        else if (l.tipo === 'sob_demanda') rotulo = 'só quando precisar';
        else rotulo = 'siga a orientação da receita';
        const largura = l.tipo === 'unica' ? 100 / escala : Math.min(100, (Math.max(dias, 1) / escala) * 100);
        const classe = l.tipo === 'sob_demanda' ? 'tracejada' : l.tipo === 'periodico' ? 'listrada' : '';
        const seta = l.continuo ? '<i class="seta">▶</i>' : '';
        const nota = l.tipo === 'periodico' && l.avisoDia ? ` · ${l.avisoDia}` : '';
        return `<div class="tl"><div class="tn" style="--c:${cor}"><span class="dot"></span>${esc(l.nome)}${paraQue(l)}</div><div class="tb"><div class="barra ${classe}" style="width:${largura.toFixed(2)}%;--c:${cor}">${seta}</div><span class="tr">${esc(rotulo + nota)}</span></div></div>`;
    }).join('');
    return `<h2>Por quanto tempo</h2><div class="tempo"><div class="eixo">${eixo}</div>${barras}</div>`;
}

const dataLonga = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
function rodapeHtml(r = {}) {
    const retorno = /^\d{4}-\d{2}-\d{2}$/.test(r?.retorno || '') ? r.retorno : '';
    const exames = String(r?.exames || '').trim();
    if (!retorno && !exames) return '';
    return `<div class="volta">${retorno ? `<div><b>Retorno:</b> ${esc(dataLonga(retorno))}</div>` : ''}${exames ? `<div><b>Exames para levar:</b> ${esc(exames)}</div>` : ''}</div>`;
}

export const PlanoTratamentoView = {
    /** plano: resultado de montarPlano; ctx: { paciente: {name}, medico: {nome}, inicio: 'AAAA-MM-DD' } */
    getPrintHTML(plano, ctx = {}) {
        const inicio = ctx.inicio || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
        const livres = plano.linhas.filter((l) => l.tipo === 'livre' && l.texto);
        const quadro = quadroDoDia(plano);
        const sob = plano.linhas.filter((l) => l.tipo === 'sob_demanda');
        return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Seu tratamento${ctx.paciente?.name ? ' - ' + esc(ctx.paciente.name) : ''}</title>
<style>
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; }
body.grande { zoom: 1.25; }
body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding-right: 1.5mm; font-size: 11.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 20pt; margin: 0 0 1mm; } h1 small { display:block; font-size: 10.5pt; font-weight: 400; color: #444; }
h2 { font-size: 13.5pt; margin: 5mm 0 2mm; border-bottom: 2px solid #111; padding-bottom: 1mm; }
.dot { display:inline-block; width: 3.2mm; height: 3.2mm; border-radius: 50%; background: var(--c); margin-right: 2mm; vertical-align: middle; }
table.q { width: 100%; border-collapse: collapse; table-layout: fixed; }
table.q th, table.q td { border: 1px solid #bbb; padding: 1.4mm 2mm; text-align: center; vertical-align: middle; }
table.q thead th { background: #f3f4f6; font-size: 10.5pt; } table.q thead th small { display:block; font-weight: 400; color:#555; font-size: 8.5pt; } .pi { font-size: 17pt; }
table.q thead th:first-child { width: 34%; }
table.q th.nome { text-align: left; font-size: 11.5pt; } small.cui { display:block; font-weight: 400; font-style: italic; font-size: 9pt; color:#222; } th.nome small.para, .tn small.para { color: #111; font-weight: 700; font-size: 9.5pt; } .tn small { display:block; font-weight: 400; font-size: 9pt; color:#444; } th.nome small { display:block; font-weight: 400; color:#444; font-size: 9pt; margin-top: .6mm; }
td.on { background: color-mix(in srgb, var(--c) 18%, #fff); border-color: var(--c); } td.on b { display:block; font-size: 11pt; } td.on .h { display:block; font-size: 9pt; color:#333; }
.nota { font-size: 9pt; color:#555; margin: 1.5mm 0 0; }
.tempo { position: relative; margin-top: 2mm; }
.eixo { position: relative; height: 10mm; margin-left: 34%; border-bottom: 1px solid #999; } .eixo span { position:absolute; bottom: 1mm; transform: translateX(-2px); font-size: 8.5pt; font-weight: 700; white-space: nowrap; } .eixo span small { display:block; font-weight: 400; color:#555; }
.tl { display:flex; align-items:center; min-height: 10mm; border-bottom: 1px dotted #ccc; } .tn { width: 34%; font-weight: 700; font-size: 11pt; padding-right: 2mm; }
.tb { position: relative; flex: 1; height: 7mm; } .barra { height: 5mm; margin-top: 1mm; border-radius: 2.5mm; background: var(--c); position: relative; }
.barra.tracejada { background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--c) 45%, #fff) 0 3mm, #fff 3mm 5mm); border: 1px dashed var(--c); }
.barra.listrada { background: repeating-linear-gradient(90deg, var(--c) 0 4mm, color-mix(in srgb, var(--c) 30%, #fff) 4mm 7mm); }
.seta { position:absolute; right: -1mm; top: -.4mm; font-size: 9pt; color: var(--c); font-style: normal; }
.tr { position:absolute; left: 1mm; top: 6mm; font-size: 8.5pt; color:#333; white-space: nowrap; }
.tl { padding-bottom: 2.6mm; }
.extra { margin-top: 4mm; font-size: 10.5pt; } .extra li { margin-bottom: 1mm; }
.volta { break-inside: avoid; margin-top: 4mm; padding: 3mm; border: 2px solid #111; border-radius: 2mm; font-size: 11.5pt; } .volta div + div { margin-top: 1.5mm; }
.aviso { break-inside: avoid; margin-top: 5mm; padding: 3mm; border: 1px solid #999; border-radius: 2mm; font-size: 9.5pt; background:#fafafa; }
</style></head><body${ctx.rodape?.letraGrande ? ' class="grande"' : ''}>
<h1>Seu tratamento<small>${esc(ctx.paciente?.name || '')}${ctx.medico?.nome ? ` · ${esc(ctx.medico.nome)}` : ''} · começando em ${esc(dataBR(new Date(`${inicio}T12:00:00`)))}</small></h1>
${quadro}
${sob.length ? `<ul class="extra"><b>Só se precisar:</b>${sob.map((l) => `<li><b>${esc(l.nome)}</b>${l.finalidade ? ` (para: ${esc(l.finalidade)})` : ''}${l.cuidados ? ` · cuidado: ${esc(l.cuidados)}` : ''}${l.dose ? ` — ${esc(l.dose)}` : ''}${l.condicao ? `, se ${esc(l.condicao.toLowerCase())}` : ''}${l.momento ? `, ${esc(l.momento.toLowerCase())}` : ''}</li>`).join('')}</ul>` : ''}
${livres.length ? `<ul class="extra"><b>Outras orientações da receita:</b>${livres.map((l) => `<li><b>${esc(l.nome)}</b> — ${esc(l.texto)}</li>`).join('')}</ul>` : ''}
${linhaDoTempo(plano, inicio)}
${rodapeHtml(ctx.rodape)}
<div class="aviso">Este esquema é um resumo da sua receita para ajudar a lembrar. Siga sempre o que está escrito na receita e as orientações do seu médico. Em caso de dúvida, não mude por conta própria: pergunte.</div>
</body></html>`;
    },
};
