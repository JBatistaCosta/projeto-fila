// Documentos exigidos para pedir um medicamento do CEAF (ficha da SES-SP): bloco para a janela do LME e lista para imprimir.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { GRUPOS_CEAF } from '../utils/ceafFichas.js';

const nl = (t) => esc(t).replace(/\n/g, '<br>');

function secoesHtml(secoes = [], caixa) {
    return secoes.map((s) => `
      <div class="cf-sec"><div class="cf-tit">${esc(s.n)}. ${esc(s.titulo)}</div>
        ${s.avisos.map((a) => `<div class="cf-aviso">${esc(a)}</div>`).join('')}
        ${s.itens.length ? `<ul class="cf-itens">${s.itens.map((i) => `<li>${caixa}${esc(i.texto)}${i.quando ? ` <em class="cf-quando">(${esc(i.quando)})</em>` : ''}${i.sub.length ? `<ul class="cf-sub">${i.sub.map((x) => `<li>${caixa}${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>` : ''}
      </div>`).join('');
}

/** Resumo da ficha (grupo, PCDT, dose, idade...) em linhas "rótulo: valor"; só o que existe. */
export function resumoFicha(f) {
    const l = [];
    if (f.grupo) l.push(['Grupo de financiamento', `${f.grupo.codigo} – ${f.grupo.texto || GRUPOS_CEAF[f.grupo.codigo] || ''}`]);
    if (f.apresentacao) l.push(['Apresentação', f.apresentacao]);
    if (f.quantidade) {
        l.push([`Quantidade máxima ${f.quantidade.periodo}: dispensação`, f.quantidade.dispensacao]);
        if (f.quantidade.sigtap) l.push(['Faturamento (SIGTAP)', f.quantidade.sigtap]);
    }
    if (f.idadeMinima) l.push(['Idade mínima', f.idadeMinima]);
    if (f.observacoes) l.push(['Observações', f.observacoes]);
    if (f.pcdt) l.push(['PCDT', f.pcdt]);
    l.push(['Termo de Esclarecimento e Responsabilidade', f.termoEsclarecimento === true ? 'consta na lista (ver o item)' : f.termoEsclarecimento === false ? 'não é necessário' : 'não identificado']);
    return l.filter(([, v]) => v);
}

/** Bloco para a janela do LME. `quando`: 'primeira' | 'renovacao'. */
export function blocoFichaHtml(f, quando = 'primeira') {
    const secoes = quando === 'renovacao' ? f.renovacao : f.primeiraSolicitacao;
    return `<div class="text-xs text-gray-600 space-y-0.5 mb-2">${resumoFicha(f).map(([k, v]) => `<div><b>${esc(k)}:</b> ${nl(v)}</div>`).join('')}
      <div class="text-[10px] text-gray-400">Ficha da SES-SP atualizada em ${esc(f.atualizadoEm)}. A conferir: confirme na ficha oficial e no PCDT.${f.pcdtUrl ? ` <a href="${esc(f.pcdtUrl)}" target="_blank" rel="noopener" class="text-teal-700 underline">PCDT resumido</a>` : ''}</div></div>
      <div class="cf-lista text-xs space-y-1.5">${secoesHtml(secoes, '<input type="checkbox" class="mr-1 align-middle"> ')}</div>`;
}

/** Lista para imprimir e entregar ao paciente: documentos da 1ª solicitação ou da renovação, com caixinhas para marcar. */
export function listaImpressaHtml(f, quando = 'primeira', { paciente = '' } = {}) {
    const secoes = quando === 'renovacao' ? f.renovacao : f.primeiraSolicitacao;
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Documentos - ${esc(f.medicamento)} - ${esc(f.condicao)}</title>
<style>
@page { size: A4 portrait; margin: 14mm; }
body { font-family: Arial, Helvetica, sans-serif; color: #000; font-size: 10.5pt; line-height: 1.3; }
h1 { font-size: 14pt; margin: 0 0 2mm; } h2 { font-size: 11pt; margin: 4mm 0 1mm; }
.sub { color: #444; font-size: 9pt; margin-bottom: 3mm; }
.res div { margin: 0.4mm 0; }
.cf-sec { margin: 2.5mm 0; break-inside: avoid; } .cf-tit { font-weight: bold; }
.cf-aviso { font-size: 9pt; font-style: italic; margin: 0.8mm 0; }
.cf-itens, .cf-sub { margin: 0.8mm 0 0 0; padding-left: 5mm; list-style: none; } .cf-quando { font-size: 9pt; }
.rodape { margin-top: 6mm; font-size: 8.5pt; color: #444; border-top: 0.2mm solid #999; padding-top: 1.5mm; }
</style></head><body>
<h1>${esc(f.medicamento)} – ${esc(f.condicao)}</h1>
<div class="sub">${quando === 'renovacao' ? 'Documentos para a renovação da continuidade' : 'Documentos para a 1ª solicitação'}${paciente ? ` · Paciente: ${esc(paciente)}` : ''}</div>
<div class="res">${resumoFicha(f).map(([k, v]) => `<div><b>${esc(k)}:</b> ${nl(v)}</div>`).join('')}</div>
<h2>Documentos</h2>
${secoesHtml(secoes, '☐ ')}
<div class="rodape">Lista montada a partir da ficha da SES-SP (Coordenadoria de Assistência Farmacêutica, CEAF), atualizada em ${esc(f.atualizadoEm)}. As regras mudam: confira na ficha oficial e no PCDT antes de ir à farmácia. O LME vale 90 dias.</div>
</body></html>`;
}
