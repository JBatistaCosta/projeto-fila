// Laudo APAC (folha 1) para impressão: o formulário oficial do SUS entra como imagem de fundo
// (public/img/apac-fls1.png) e cada dado é posicionado em cima, campo a campo (1–55).
// As medidas abaixo são em pixels da imagem a 150 dpi (1240 x 1754 = A4); PX converte para mm.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const PX = 25.4 / 150;
const mm = (n) => `${(n * PX).toFixed(2)}mm`;

// Divisórias verticais das caixinhas de dígitos (medidas na imagem do formulário)
const BORDAS = {
    cnes: [949, 979, 1009, 1039, 1069, 1099, 1129, 1160],
    cns: [70, 105, 142, 178, 215, 251, 287, 324, 360, 397, 433, 470, 506, 543, 579, 617],
    cod: [70, 107, 144, 181, 218, 255, 292, 329, 366, 403, 438],
    uf: [900, 934, 969],
    cep: [969, 993, 1016, 1039, 1063, 1086, 1110, 1133, 1158],
    ddd: [834, 867, 899],
    fone: [899, 931, 964, 996, 1029, 1061, 1093, 1126, 1158],
    doc: [302, 335, 367, 399, 432, 464, 496, 529, 561, 593, 625, 658, 690, 722, 754, 788],
};
const TAM = 9;   // um tamanho de letra só em todo o formulário
// reduz a letra para o texto caber em uma linha (largura em px da imagem; Arial maiúscula ≈ 0,68 em por letra)
const tamanhoLinha = (texto, largura) => Math.max(6, Math.min(TAM, Math.floor(((largura * PX) / (String(texto || '').length * 0.68 * 0.3528)) * 10) / 10));
const DIA_SEC = 54.4;   // distância entre as linhas dos procedimentos secundários

const dataPartes = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (m) return [m[3], m[2], m[1]];
    const b = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(iso || '');
    return b ? [b[1], b[2], b[3]] : null;
};

export const ApacView = {
    /** `opcoes.fundo` (padrão sim): imprime a imagem do formulário; sem fundo só saem os dados (para formulário já impresso). */
    getPrintHTML(a, opcoes = {}) {
        const comFundo = opcoes.fundo !== false;
        const origem = (typeof location !== 'undefined' && /^https?:/.test(location.origin || '')) ? location.origin : '';
        const p = a.paciente;
        const partes = [];
        // caixa de texto: (x1,y1)-(x2,y2) em px da imagem
        const caixa = (x1, y1, x2, y2, texto, o = {}) => {
            if (texto === '' || texto == null) return;
            const alinha = o.alinha === 'c' ? 'center' : 'flex-start';
            const vert = o.topo ? 'flex-start' : 'center';
            partes.push(`<div class="t" style="left:${mm(x1)};top:${mm(y1)};width:${mm(x2 - x1)};height:${mm(y2 - y1)};align-items:${vert};justify-content:${alinha};font-size:${o.size || TAM}pt;${o.baixo ? 'align-items:flex-end;' : ''}${o.pre ? 'white-space:pre-line;' : ''}">${esc(String(texto))}</div>`);
        };
        // uma letra/dígito por caixinha
        const cx = (bordas, y1, y2, valor) => {
            const v = String(valor || '');
            for (let i = 0; i < bordas.length - 1 && i < v.length; i++) caixa(bordas[i], y1, bordas[i + 1], y2, v[i], { alinha: 'c' });
        };
        const data = (iso, xs, y1, y2) => {
            const d = dataPartes(iso);
            if (!d) { caixa(xs[0], y1, xs[2], y2, iso || '', { alinha: 'c' }); return; }
            d.forEach((txt, i) => caixa(xs[i][0], y1, xs[i][1], y2, txt, { alinha: 'c' }));
        };
        const marca = (x, y) => caixa(x - 14, y - 12, x + 14, y + 12, 'X', { alinha: 'c' });

        // 1–2 estabelecimento solicitante
        caixa(74, 199, 934, 221, a.estabelecimento.nome);
        cx(BORDAS.cnes, 196, 221, a.estabelecimento.cnes);
        // 3–17 paciente
        caixa(74, 280, 970, 305, p.nome);
        caixa(986, 280, 1156, 305, p.prontuario);
        cx(BORDAS.cns, 328, 354, p.cns);
        data(p.nascimento, [[638, 680], [688, 728], [738, 810]], 330, 352);
        if (p.sexo === 'M') marca(878, 334); else if (p.sexo === 'F') marca(996, 334);
        caixa(1033, 326, 1156, 349, p.raca);
        caixa(74, 376, 822, 402, p.mae);
        telefone(p.telefone, 380, 401);
        caixa(74, 424, 822, 452, p.responsavel);
        telefone(p.telefoneResp, 431, 452);
        caixa(74, 468, 1156, 497, p.endereco);
        caixa(74, 519, 734, 546, p.municipio);
        caixa(740, 519, 896, 546, p.ibge, { alinha: 'c' });
        cx(BORDAS.uf, 526, 546, p.uf);
        cx(BORDAS.cep, 526, 546, p.cep);
        function telefone(tel, y1, y2) {
            const t = String(tel || '').trim();
            if (!t) return;
            // o formulário tem DDD + 8 caixinhas; com 9 dígitos não cabe: cobre as caixinhas de branco e escreve o número corrido
            const dig = t.replace(/\D/g, '');
            const fmt = dig.length >= 10 ? `(${dig.slice(0, 2)}) ${dig.slice(2, dig.length - 4)}-${dig.slice(-4)}` : t;
            partes.push(`<div class="t" style="left:${mm(837)};top:${mm(y1)};width:${mm(320)};height:${mm(y2 - y1 - 2)};background:#fff;align-items:center;justify-content:center;font-size:${TAM}pt">${esc(fmt)}</div>`);
        }
        // 18–35 procedimentos
        const proc = (item, y1, y2) => {
            if (!item) return;
            cx(BORDAS.cod, y1, y2, item.codigo);
            caixa(452, y1, 1050, y2, item.nome, { size: tamanhoLinha(item.nome, 598) });
            caixa(1062, y1, 1138, y2, String(item.qtde), { alinha: 'c' });
        };
        proc(a.principal, 606, 635);
        for (let i = 0; i < 5; i++) proc(a.secundarios[i], 696 + i * DIA_SEC, 725 + i * DIA_SEC);
        // 36–40 justificativa
        caixa(74, 1002, 692, 1040, a.diagnostico, { size: tamanhoLinha(a.diagnostico, 612) });
        caixa(698, 1004, 820, 1040, a.cidPrincipal, { alinha: 'c' });
        caixa(825, 1004, 962, 1040, a.cidSecundario, { alinha: 'c' });
        caixa(967, 1004, 1156, 1040, a.cidAssociadas, { alinha: 'c' });
        caixa(76, 1066, 1155, 1226, a.observacoes, { topo: true, pre: true });
        // 41–45 solicitante
        caixa(74, 1292, 614, 1320, a.solicitante.nome);
        data(a.solicitante.data, [[628, 668], [676, 714], [726, 786]], 1296, 1320);
        marca(a.solicitante.documento === 'CNS' ? 118 : 224, 1354);
        cx(BORDAS.doc, 1340, 1368, a.solicitante.numero);
        // 45: carimbo de identificação (opcional): linha de assinatura, nome, "Médico" e conselho, em letra pequena para sobrar espaço de assinatura
        if (a.solicitante.carimbo) {
            partes.push(`<div class="t" style="left:${mm(860)};top:${mm(1313)};width:${mm(236)};height:${mm(53)};flex-direction:column;align-items:center;justify-content:flex-start;font-size:6.5pt;line-height:1.1;border-top:0.2mm solid #000;padding-top:0.4mm;text-align:center"><b>${esc(a.solicitante.nome)}</b><span>Médico</span><span>${esc(a.solicitante.conselho)}</span></div>`);
        }

        return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Laudo APAC - ${esc(p.nome)}</title>
<style>
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: Arial, Helvetica, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pg { position: relative; width: 210mm; height: 296mm; overflow: hidden; margin: 0 auto; }
.pg > img { position: absolute; left: 0; top: 0; width: 210mm; height: 297mm; }
.t { position: absolute; display: flex; white-space: nowrap; line-height: 1.08; overflow: hidden; word-break: break-word; }
@media screen { body { background: #e5e7eb; } .pg { background: #fff; box-shadow: 0 0 6px #0004; margin-top: 4mm; } }
</style></head><body>
<div class="pg">${comFundo ? `<img src="${origem}/img/apac-fls1.png" alt="">` : ''}${partes.join('')}</div>
</body></html>`;
    },
};
