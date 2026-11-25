// Laudo APAC (folha 1) para impressão: mesma ordem e numeração dos campos do formulário do SUS.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const caixas = (valor, n) => {
    const v = String(valor || '').split('');
    return `<span class="cx">${Array.from({ length: n }, (_, i) => `<i>${esc(v[i] || '')}</i>`).join('')}</span>`;
};
const dataBR = (iso) => /^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(0, 10).split('-').reverse().join('/') : esc(iso || '');
const campo = (num, rotulo, conteudo, estilo = '') => `<div class="f" style="${estilo}"><div class="r">${num} - ${rotulo}</div><div class="v">${conteudo || '&nbsp;'}</div></div>`;
const barra = (t) => `<div class="bar">${t}</div>`;

export const ApacView = {
    getPrintHTML(a) {
        const p = a.paciente;
        const sec = Array.from({ length: 5 }, (_, i) => a.secundarios[i] || null);
        const proc = (n1, n2, n3, rot, item) => `<div class="lin"><div style="width:50mm">${campo(n1, 'CÓD. DO ' + rot.replace('PROCEDIMENTO ','PROC. '), item ? caixas(item.codigo, 10) : caixas('', 10))}</div><div style="flex:1">${campo(n2, 'NOME DO ' + rot, esc(item?.nome))}</div><div style="width:16mm">${campo(n3, 'QTDE.', item ? esc(String(item.qtde)) : '')}</div></div>`;
        return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Laudo APAC - ${esc(p.nome)}</title>
<style>
@page { size: A4 portrait; margin: 8mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #000; margin: 0; }
.topo { display: flex; align-items: center; border: 1px solid #000; padding: 2mm 3mm; gap: 4mm; }
.topo .sus { font-weight: 900; font-size: 15pt; border-right: 1px solid #000; padding-right: 4mm; }
.topo .tit { flex: 1; text-align: center; font-weight: 800; font-size: 11pt; font-style: italic; }
.topo .fls { font-weight: 800; font-style: italic; font-size: 11pt; }
.bar { background: #000; color: #fff; text-align: center; font-weight: 800; font-size: 8pt; padding: 0.6mm 0; margin-top: 1.2mm; text-transform: uppercase; }
.lin { display: flex; }
.f { border: 1px solid #000; margin: -1px 0 0 -1px; padding: 0.5mm 1.5mm 1mm; min-height: 8mm; position: relative; flex: 1; }
.lin > div { display: flex; }
.lin > div > .f { flex: 1; }
.r { font-size: 5.8pt; color: #222; text-transform: uppercase; }
.v { font-size: 9pt; min-height: 4mm; word-break: break-word; }
.cx { display: inline-flex; } .cx i { font-style: normal; width: 4mm; height: 4.6mm; border-left: 1px solid #000; text-align: center; line-height: 4.6mm; font-size: 9pt; } .cx i:first-child { border-left: 0; }
.alto { min-height: 36mm; } .med { min-height: 16mm; }
.sx { display: inline-block; width: 4mm; height: 4mm; border: 1px solid #000; text-align: center; line-height: 3.6mm; font-weight: 800; vertical-align: middle; margin: 0 2mm 0 1mm; }
.cinza { color: #666; }
@media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head><body>
<div class="topo"><div class="sus">SUS</div><div class="tit">LAUDO PARA SOLICITAÇÃO/AUTORIZAÇÃO DE<br>PROCEDIMENTO AMBULATORIAL</div><div class="fls">fls.1/2</div></div>
${barra('Identificação do estabelecimento de saúde (solicitante)')}
<div class="lin"><div style="flex:1">${campo(1, 'NOME DO ESTABELECIMENTO DE SAÚDE SOLICITANTE', esc(a.estabelecimento.nome))}</div><div style="width:50mm">${campo(2, 'CNES', caixas(a.estabelecimento.cnes, 7))}</div></div>
${barra('Identificação do paciente')}
<div class="lin"><div style="flex:1">${campo(3, 'NOME DO PACIENTE', esc(p.nome))}</div><div style="width:42mm">${campo(4, 'Nº DO PRONTUÁRIO', esc(p.prontuario))}</div></div>
<div class="lin"><div style="width:76mm">${campo(5, 'CARTÃO NACIONAL DE SAÚDE (CNS)', caixas(p.cns, 15))}</div><div style="width:34mm">${campo(6, 'DATA DE NASCIMENTO', dataBR(p.nascimento))}</div><div style="width:40mm">${campo(7, 'SEXO', `Masc.<span class="sx">${p.sexo === 'M' ? 'X' : ''}</span> Fem.<span class="sx">${p.sexo === 'F' ? 'X' : ''}</span>`)}</div><div style="flex:1">${campo(8, 'RAÇA/COR', esc(p.raca))}</div></div>
<div class="lin"><div style="flex:1">${campo(9, 'NOME DA MÃE', esc(p.mae))}</div><div style="width:58mm">${campo(10, 'TELEFONE DE CONTATO (DDD + Nº)', esc(p.telefone))}</div></div>
<div class="lin"><div style="flex:1">${campo(11, 'NOME DO RESPONSÁVEL', esc(p.responsavel))}</div><div style="width:58mm">${campo(12, 'TELEFONE DE CONTATO (DDD + Nº)', esc(p.telefoneResp))}</div></div>
<div class="lin"><div style="flex:1">${campo(13, 'ENDEREÇO (RUA, Nº, BAIRRO)', esc(p.endereco))}</div></div>
<div class="lin"><div style="flex:1">${campo(14, 'MUNICÍPIO DE RESIDÊNCIA', esc(p.municipio))}</div><div style="width:34mm">${campo(15, 'CÓD. IBGE MUNICÍPIO', caixas(p.ibge, 7))}</div><div style="width:14mm">${campo(16, 'UF', esc(p.uf))}</div><div style="width:40mm">${campo(17, 'CEP', caixas(p.cep, 8))}</div></div>
${barra('Procedimento solicitado')}
${proc(18, 19, 20, 'PROCEDIMENTO PRINCIPAL', a.principal)}
${barra('Procedimento(s) secundário(s)')}
${sec.map((s, i) => proc(21 + i * 3, 22 + i * 3, 23 + i * 3, 'PROCEDIMENTO SECUNDÁRIO', s)).join('')}
${barra('Justificativa do(s) procedimento(s) solicitado(s)')}
<div class="lin"><div style="flex:1">${campo(36, 'DESCRIÇÃO DO DIAGNÓSTICO', esc(a.diagnostico))}</div><div style="width:24mm">${campo(37, 'CID10 PRINCIPAL', esc(a.cidPrincipal))}</div><div style="width:24mm">${campo(38, 'CID10 SECUNDÁRIO', esc(a.cidSecundario))}</div><div style="width:26mm">${campo(39, 'CID10 CAUSAS ASSOCIADAS', esc(a.cidAssociadas))}</div></div>
<div class="lin"><div style="flex:1">${campo(40, 'OBSERVAÇÕES', `<span style="white-space:pre-line">${esc(a.observacoes)}</span>`, 'min-height:30mm')}</div></div>
${barra('Solicitação')}
<div class="lin"><div style="flex:1;flex-direction:column"><div class="lin"><div style="flex:1">${campo(41, 'NOME DO PROFISSIONAL SOLICITANTE', esc(a.solicitante.nome))}</div><div style="width:34mm">${campo(42, 'DATA DA SOLICITAÇÃO', dataBR(a.solicitante.data))}</div></div><div class="lin"><div style="flex:1">${campo(43, 'DOCUMENTO', `(${a.solicitante.documento === 'CNS' ? 'X' : '&nbsp;'}) CNS &nbsp; (${a.solicitante.documento === 'CPF' ? 'X' : '&nbsp;'}) CPF`)}</div><div style="flex:2">${campo(44, 'Nº DOCUMENTO (CNS/CPF) DO PROFISSIONAL SOLICITANTE', esc(a.solicitante.numero))}</div></div></div><div style="width:72mm">${campo(45, 'ASSINATURA E CARIMBO (Nº REGISTRO DO CONSELHO)', `<div style="height:10mm"></div><div class="cinza" style="font-size:7pt">${esc(a.solicitante.conselho)}</div>`, 'min-height:100%')}</div></div>
${barra('Autorização')}
<div class="lin"><div style="flex:1;flex-direction:column"><div class="lin"><div style="flex:2">${campo(46, 'NOME DO PROFISSIONAL AUTORIZADOR', '')}</div><div style="flex:1">${campo(47, 'CÓD. ÓRGÃO EMISSOR', '')}</div></div><div class="lin"><div style="flex:1">${campo(48, 'DOCUMENTO', '(&nbsp;&nbsp;) CNS &nbsp; (&nbsp;&nbsp;) CPF')}</div><div style="flex:2">${campo(49, 'Nº DOCUMENTO (CNS/CPF) DO PROFISSIONAL AUTORIZADOR', '')}</div></div><div class="lin"><div style="flex:1">${campo(50, 'DATA DA AUTORIZAÇÃO', '&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;/')}</div><div style="flex:2">${campo(51, 'ASSINATURA E CARIMBO (Nº DO REGISTRO DO CONSELHO)', '<div style="height:8mm"></div>')}</div></div></div><div style="width:72mm;flex-direction:column"><div class="lin" style="flex:1">${campo(52, 'Nº DA AUTORIZAÇÃO (APAC)', '', 'min-height:18mm')}</div><div class="lin">${campo(53, 'PERÍODO DE VALIDADE DA APAC', '&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;a&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;/')}</div></div></div>
${barra('Identificação do estabelecimento de saúde (executante)')}
<div class="lin"><div style="flex:1">${campo(54, 'NOME FANTASIA DO ESTABELECIMENTO DE SAÚDE EXECUTANTE', '')}</div><div style="width:50mm">${campo(55, 'CNES', caixas('', 7))}</div></div>
</body></html>`;
    },
};
