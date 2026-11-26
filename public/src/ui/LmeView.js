// LME (modelo nacional, 6 meses) para impressão: o formulário oficial entra como imagem de fundo
// (public/img/lme-6m.png, gerada do PDF oficial) e cada dado é posicionado em cima.
// As caixas abaixo vêm dos campos do PDF oficial, em pontos (1 pt = 1/72 pol; página 595,32 x 841,92 pt = A4):
// [esquerda, base, direita, topo]. Para ajustar um campo, mexa só nesses números.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const PT = 25.4 / 72;
const PAG_H = 841.92;
const mm = (n) => `${(n * PT).toFixed(2)}mm`;
const TAM = 9;

export const CAIXAS = {
    cnes: [36.8, 644.3, 204.7, 661.3], estab: [205.9, 644.0, 557.1, 662.6],
    paciente: [36.2, 616.3, 467.8, 634.8], peso: [479.4, 615.4, 539.3, 631.6],
    mae: [36.8, 589.2, 466.4, 607.8], altura: [479.7, 590.2, 539.8, 606.2],
    cid: [35.5, 418.6, 102.5, 437.9], diagnostico: [103.0, 418.8, 560.8, 438.0],
    anamnese: [36.2, 350.4, 562.3, 407.5], tratRelato: [145.2, 319.4, 562.1, 339.7],
    responsavel: [310.2, 260.8, 556.8, 278.7],
    medico: [34.9, 215.2, 390.8, 233.1], medicoCns: [35.3, 185.6, 289.4, 203.7], data: [292.8, 186.3, 373.5, 204.0],
    outroNome: [131.9, 147.5, 356.8, 163.5], outroCpf: [383.3, 145.0, 564.3, 161.9],
    etnia: [195.8, 102.9, 368.7, 118.9], tel1: [380.3, 109.6, 560.6, 127.6], tel2: [380.3, 90.2, 560.7, 108.2],
    carimbo: [396.0, 186.0, 560.0, 222.0],
    docNumero: [130.4, 60.7, 374.3, 80.3], email: [38.7, 36.4, 373.8, 52.7],
};
// linhas dos medicamentos: nome (esquerda, base, direita, topo) e 6 colunas de quantidade (esquerda, direita)
export const LINHAS_MED = [
    [543.8, 560.6], [524.3, 541.1], [506.9, 523.7], [488.6, 505.4], [470.2, 487.0], [451.2, 468.0],
];
export const MED_X = [57.2, 368.5];
export const QTDE_X = [[370.0, 399.5], [400.3, 433.7], [434.3, 465.9], [466.6, 497.2], [497.8, 527.8], [528.5, 560.6]];
// marcas "X" (centro da caixinha)
export const MARCAS = {
    tratNao: [49.8, 329.7], tratSim: [91.9, 329.5], incNao: [50.4, 271.2], incSim: [88.0, 271.7],
    Paciente: [232.7, 167.8], 'Mãe do paciente': [281.1, 168.0], Responsável: [357.5, 168.1], 'Médico solicitante': [488.0, 168.3], Outro: [49.0, 153.8],
    Branca: [48.4, 123.0], Preta: [48.5, 110.5], Parda: [48.5, 95.5], Amarela: [101.7, 120.3], Indígena: [101.7, 108.2], 'Sem informação': [101.7, 95.9],
    CPF: [48.5, 69.5], CNS: [91.6, 69.7],
};

// reduz a letra para o texto caber em uma linha (largura em pt; Arial ≈ 0,5 em por letra)
const tamanhoLinha = (texto, largura) => Math.max(6, Math.min(TAM, Math.floor((largura / (String(texto || '').length * 0.5)) * 10) / 10));

export const LmeView = {
    /** `opcoes.fundo` (padrão sim): imprime a imagem do formulário; sem fundo só saem os dados (para formulário já impresso). */
    getPrintHTML(l, opcoes = {}) {
        const comFundo = opcoes.fundo !== false;
        const origem = (typeof location !== 'undefined' && /^https?:/.test(location.origin || '')) ? location.origin : '';
        const partes = [];
        const caixa = ([x1, yb, x2, yt], texto, o = {}) => {
            if (texto === '' || texto == null) return;
            const justify = o.alinha === 'c' ? 'center' : 'flex-start';
            const align = o.topo ? 'flex-start' : 'center';
            const size = o.size || TAM;
            partes.push(`<div class="t${o.topo ? ' top' : ''}" style="left:${mm(x1)};top:${mm(PAG_H - yt)};width:${mm(x2 - x1)};height:${mm(yt - yb)};align-items:${align};justify-content:${justify};font-size:${size}pt;${o.pre ? 'white-space:pre-wrap;' : ''}">${esc(String(texto))}</div>`);
        };
        const linha = (c, texto) => caixa(c, texto, { size: tamanhoLinha(texto, c[2] - c[0] - 4) });
        const marca = (nome) => {
            const p = MARCAS[nome];
            if (p) caixa([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], 'X', { alinha: 'c' });
        };

        linha(CAIXAS.cnes, l.estabelecimento.cnes);
        linha(CAIXAS.estab, l.estabelecimento.nome);
        linha(CAIXAS.paciente, l.paciente.nome);
        caixa(CAIXAS.peso, l.paciente.peso, { alinha: 'c' });
        linha(CAIXAS.mae, l.paciente.mae);
        caixa(CAIXAS.altura, l.paciente.altura, { alinha: 'c' });
        l.medicamentos.slice(0, LINHAS_MED.length).forEach((m, i) => {
            const [yb, yt] = LINHAS_MED[i];
            linha([MED_X[0], yb, MED_X[1], yt], m.nome);
            m.qtdes.forEach((q, k) => caixa([QTDE_X[k][0], yb, QTDE_X[k][1], yt], q, { alinha: 'c' }));
        });
        caixa(CAIXAS.cid, l.cid, { size: tamanhoLinha(l.cid, 63) });
        linha(CAIXAS.diagnostico, l.diagnostico);
        caixa(CAIXAS.anamnese, l.anamnese, { topo: true, pre: true, size: l.anamnese.length > 650 ? 7 : l.anamnese.length > 380 ? 8 : TAM });
        if (l.tratamentoPrevio.resposta === 'NAO') marca('tratNao');
        if (l.tratamentoPrevio.resposta === 'SIM') { marca('tratSim'); linha(CAIXAS.tratRelato, l.tratamentoPrevio.relato); }
        if (l.incapaz.resposta === 'NAO') marca('incNao');
        if (l.incapaz.resposta === 'SIM') { marca('incSim'); linha(CAIXAS.responsavel, l.incapaz.responsavel); }
        linha(CAIXAS.medico, l.medico.nome);
        linha(CAIXAS.medicoCns, l.medico.cns);
        caixa(CAIXAS.data, l.medico.data, { alinha: 'c' });
        if (l.preenchidoPor.tipo) marca(l.preenchidoPor.tipo);
        if (l.preenchidoPor.tipo === 'Outro') { linha(CAIXAS.outroNome, l.preenchidoPor.nome); linha(CAIXAS.outroCpf, l.preenchidoPor.cpf); }
        if (l.paciente.raca) marca(l.paciente.raca);
        if (l.paciente.raca === 'Indígena') linha(CAIXAS.etnia, l.paciente.etnia);
        linha(CAIXAS.tel1, l.paciente.telefone1);
        linha(CAIXAS.tel2, l.paciente.telefone2);
        if (l.paciente.documento) { marca(l.paciente.documento); linha(CAIXAS.docNumero, l.paciente.documentoNumero); }
        linha(CAIXAS.email, l.paciente.email);
        // 17: carimbo de identificação (opcional), no pé do quadro de assinatura: linha, nome, "Médico", conselho e CNS, em letra pequena
        if (l.medico.carimbo) {
            const [x1, yb, x2, yt] = CAIXAS.carimbo;
            partes.push(`<div class="t" style="left:${mm(x1)};top:${mm(PAG_H - yt)};width:${mm(x2 - x1)};height:${mm(yt - yb)};flex-direction:column;align-items:center;justify-content:flex-end;font-size:6.5pt;line-height:1.1;text-align:center;white-space:normal"><div style="width:100%;border-top:0.2mm solid #000;padding-top:0.3mm;text-align:center"><b>${esc(l.medico.nome)}</b><br>Médico${l.medico.conselho ? ' - ' + esc(l.medico.conselho) : ''}${l.medico.cns ? '<br>CNS ' + esc(l.medico.cns) : ''}</div></div>`);
        }

        return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>LME - ${esc(l.paciente.nome)}</title>
<style>
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: Arial, Helvetica, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pg { position: relative; width: 210mm; height: 296mm; overflow: hidden; margin: 0 auto; }
.pg > img { position: absolute; left: 0; top: 0; width: 210mm; height: 297mm; }
.t { position: absolute; display: flex; white-space: nowrap; line-height: 1.1; overflow: hidden; word-break: break-word; padding: 0 1.2mm; }
.t.top { padding-top: 2.2mm; }
@media screen { body { background: #e5e7eb; } .pg { background: #fff; box-shadow: 0 0 6px #0004; margin-top: 4mm; } }
</style></head><body>
<div class="pg">${comFundo ? `<img src="${origem}/img/lme-6m.png" alt="">` : ''}${partes.join('')}</div>
</body></html>`;
    },
};
