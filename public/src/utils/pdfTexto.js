// public/src/utils/pdfTexto.js
// Texto de um PDF no navegador (pdf.js, carregado só quando a tela de importação de bulas é aberta).
// `pdfjs` é injetável para testar em Node.

const PDFJS_URL = '/assets/pdfjs/pdf.min.mjs';
const WORKER_URL = '/assets/pdfjs/pdf.worker.min.mjs';

let _pdfjs = null;
/** Carrega o pdf.js vendorizado (uma vez). */
export async function carregarPdfjs() {
    if (_pdfjs) return _pdfjs;
    const mod = await import(/* @vite-ignore */ PDFJS_URL);
    mod.GlobalWorkerOptions.workerSrc = WORKER_URL;
    _pdfjs = mod;
    return mod;
}

/** Une os itens de texto de uma página em linhas (usa hasEOL do pdf.js). */
export function textoDaPagina(items) {
    let out = '';
    for (const it of items || []) {
        out += it.str || '';
        if (it.hasEOL) out += '\n';
    }
    return out;
}

/**
 * ArrayBuffer/Uint8Array do PDF → texto (páginas separadas por \f).
 * Lança Error('PDF sem texto…') se o PDF for imagem escaneada.
 */
export async function pdfParaTexto(buffer, pdfjs, { paginaParaTexto = textoDaPagina } = {}) {
    const lib = pdfjs || await carregarPdfjs();
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const doc = await lib.getDocument({ data, useSystemFonts: true }).promise;
    let texto = '';
    try {
        for (let p = 1; p <= doc.numPages; p++) {
            const pagina = await doc.getPage(p);
            const conteudo = await pagina.getTextContent();
            texto += paginaParaTexto(conteudo.items) + '\n\f\n';
        }
    } finally {
        await doc.destroy?.();
    }
    if (texto.replace(/\s+/g, '').length < 50) throw new Error('PDF sem texto (escaneado?): não dá para importar.');
    return texto;
}
