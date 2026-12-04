// Página para imprimir o resultado de uma calculadora (cartão de emergência e calculadoras de dose), em A5 ou A4. Função pura: devolve o HTML.
// Nada é gravado. Plano: docs/calculadoras-clinicas-plano.md (seção 42).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const FORMATOS = { a5: { rotulo: 'A5', css: 'A5 portrait', margem: '7mm', fonte: '8.6pt', colunas: 1 }, a4: { rotulo: 'A4', css: 'A4 portrait', margem: '10mm', fonte: '9.4pt', colunas: 2 } };

/** Linha sem texto = título de grupo (como no cartão de emergência). */
export function htmlImpressao(calc, r, { formato = 'a5', data = '' } = {}) {
    const f = FORMATOS[formato] || FORMATOS.a5;
    const extras = r?.extras || [];
    const corpo = extras.map((e) => (e.texto ? `<div class="l"><b>${esc(e.rotulo)}:</b> ${esc(e.texto)}</div>` : `<h2>${esc(e.rotulo)}</h2>`)).join('');
    const faixa = r?.faixa ? `<div class="l"><b>${esc(r.faixa.rotulo)}.</b> ${esc(r.faixa.interpretacao || '')}</div>` : '';
    const avisos = (r?.avisos || []).map((a) => `<div class="av">⚠ ${esc(a)}</div>`).join('');
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(calc.nome)}</title>
<style>
@page { size: ${f.css}; margin: ${f.margem}; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: ${f.fonte}; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 1.5em; margin: 0 0 1mm; } .sub { color: #444; font-size: .9em; margin-bottom: 2mm; }
h2 { font-size: 1.1em; margin: 2.5mm 0 1mm; padding: .8mm 1.5mm; background: #e5e7eb; break-after: avoid; break-inside: avoid; }
.corpo { column-count: ${f.colunas}; column-gap: 8mm; }
.l { break-inside: avoid; margin: 0 0 1mm; padding-bottom: .8mm; border-bottom: 1px dotted #ccc; }
.av { margin: 1mm 0; padding: 1mm 2mm; border: 1px solid #b45309; background: #fffbeb; font-size: .95em; }
.rod { margin-top: 3mm; padding-top: 1.5mm; border-top: 1px solid #999; font-size: .85em; color: #333; }
</style></head><body>
<h1>${esc(calc.nome)}</h1>
<div class="sub">${data ? `Emitido em ${esc(data)} · ` : ''}Conteúdo a conferir: apoio à decisão, não substitui o protocolo do serviço.</div>
${faixa}${avisos}
<div class="corpo">${corpo}</div>
<div class="rod">Fonte: ${esc(calc.fontes?.[0]?.citacao || '')} (versão ${esc(calc.versao)}, ${esc(calc.atualizadoEm)}). ${esc(calc.aviso || '')}</div>
</body></html>`;
}
