// Importador de PDF de laudo de laboratório (aba Resultados). O PDF é lido no navegador (pdf.js, sem IA, sem enviar o arquivo); este módulo
// só arruma o TEXTO extraído para o leitor de texto corrido (`lerTextoResultados`): junta as células da mesma linha, acha a data da coleta
// e tira as colunas de referência do laboratório para não virarem resultado. A prévia editável continua obrigatória.
// Docs: docs/resultados-laboratoriais-plano.md ("Importar PDF").

/** Itens de texto do pdf.js → linhas (itens com o mesmo y ficam juntos, em ordem de x, separados por espaço). Sem isso, células de tabela colam ("Hemoglobina13,5"). */
export function linhasDaPagina(items) {
    const linhas = [];
    for (const it of items || []) {
        const s = String(it.str || '');
        if (!s.trim()) continue;
        const x = it.transform?.[4] ?? 0, y = it.transform?.[5] ?? 0;
        let l = linhas.find((k) => Math.abs(k.y - y) <= 2);
        if (!l) { l = { y, itens: [] }; linhas.push(l); }
        l.itens.push({ x, s });
    }
    return linhas.sort((a, b) => b.y - a.y).map((l) => l.itens.sort((a, b) => a.x - b.x).map((i) => i.s.trim()).join(' ').replace(/\s+/g, ' '));
}
export const textoDaPaginaComEspacos = (items) => linhasDaPagina(items).join('\n');

const CORTE_REF = /\b(valor(?:es)?\s+de\s+refer[eê]ncia|valor(?:es)?\s+normais?|refer[eê]ncia|vr|m[eé]todo|material|resultado\s+anterior)\b\s*:?.*$/i;
const FAIXA = /\s+\d+(?:[.,]\d+)?\s*(?:a|à|-|–|—|até)\s*\d+(?:[.,]\d+)?\b.*$/i;
const LIMITE = /\s+(?:até|inferior\s+a|superior\s+a|menor\s+que|maior\s+que|[<>≤≥])\s*\d.*$/i;
const DATA_COLETA = /\b(?:data\s+(?:da|de)\s+coleta|coleta(?:do)?(?:\s+em)?|data\s+de\s+realiza[cç][aã]o)\b\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
const LINHA_RUIM = /^(?:p[aá]gina|pag\.?|crm|crf|respons[aá]vel|liberado|laudo|paciente|nome|cpf|data\s+de\s+nascimento|nascimento|sexo|idade|m[eé]dico|solicitante|conv[eê]nio|protocolo|pedido|telefone|endere[cç]o|assinado|www\.|http)\b/i;

/** Texto do PDF → texto para `lerTextoResultados`: "(dd/mm/aaaa):" no começo e uma linha "Exame valor unidade" por resultado. */
export function prepararTextoLaudo(textoPdf) {
    const bruto = String(textoPdf || '').replace(/\f/g, '\n').replace(/\r/g, '');
    const m = DATA_COLETA.exec(bruto);
    const data = m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : '';
    const saida = [];
    for (let linha of bruto.split('\n')) {
        linha = linha.replace(/\s+/g, ' ').trim();
        if (!linha || LINHA_RUIM.test(linha) || DATA_COLETA.test(linha)) continue;
        linha = linha.replace(CORTE_REF, '').trim();
        if (/\d/.test(linha)) linha = linha.replace(FAIXA, '').replace(LIMITE, '').trim();
        if (linha.length >= 3) saida.push(linha);
    }
    return { texto: `${data ? `(${data}): ` : ''}${saida.join('\n')}`, data };
}
