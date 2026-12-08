// public/src/utils/anvisaPdf.js
// Lê o TEXTO de uma bula da Anvisa (PDF baixado à mão e passado por pdftotext) e separa registro, data, público e seções.
// Sem IA, sem rede e sem Firebase: só regras de texto, para poder testar com node --test.
// Usado pela tela de importação (navegador) e pelo script/workflow do GitHub (mesmo formato de documento).

export const MAX_CHARS = 900_000; // o documento do Firestore tem teto de 1 MiB

/** Limpa o texto do pdftotext: quebras de página, espaços e linhas que são só número de página. */
export function normalizar(texto) {
    return String(texto || '')
        .replace(/\f/g, '\n')
        .replace(/\r/g, '')
        .replace(/[ \t]+/g, ' ')
        .split('\n')
        .map((l) => l.trim())
        .filter((l, i, a) => !(/^\d{1,3}$/.test(l)))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

const RE_REG = /(?:Registro|Reg\.?\s*M\.?S\.?|\bMS)\s*(?:n[oº°]\.?\s*)?(?:M\.?S\.?)?\s*[-–:]?\s*(\d\.\d{4}\.\d{4})/gi;
// "Registros:" seguido de uma lista, um por linha ("1.0475.0052.001-3"): um registro por apresentação, todos do mesmo medicamento
const RE_REG_LISTA = /Registros?\s*:?[ \t]*\n((?:[ \t]*\d\.\d{4}\.\d{4}[\d.\-]*[ \t]*\n?)+)/gi;

/** Registros de 9 dígitos que aparecem no texto ("Registro: 1.2110.0433" → "121100433"), sem repetir. */
export function extrairRegistros(texto) {
    const out = [];
    for (const m of String(texto).matchAll(RE_REG)) {
        const d = m[1].replace(/\D/g, '');
        if (d.length === 9 && !out.includes(d)) out.push(d);
    }
    for (const lista of String(texto).matchAll(RE_REG_LISTA)) {
        for (const linha of lista[1].split('\n')) {
            const m = linha.match(/(\d\.\d{4}\.\d{4})/);
            const d = m ? m[1].replace(/\D/g, '') : '';
            if (d.length === 9 && !out.includes(d)) out.push(d);
        }
    }
    return out;
}

/** "Esta bula foi aprovada/atualizada pela Anvisa em 30/09/2026" → "2026-09-30" (a última citada); null se não houver. */
export function extrairData(texto) {
    let achada = null;
    for (const m of String(texto).matchAll(/(?:aprovad[ao]|atualizad[ao])[^\n]{0,30}?(?:Anvisa|ANVISA)?[^\n]{0,10}?em\s+(\d{2})\/(\d{2})\/(\d{4})/gi)) {
        achada = `${m[3]}-${m[2]}-${m[1]}`;
    }
    return achada;
}

export function detectarPublico(texto) {
    const t = String(texto);
    if (/INFORMA[CÇ][OÕ]ES T[ÉE]CNICAS AOS PROFISSIONAIS DE SA[ÚU]DE/i.test(t)) return 'profissional';
    if (/PARA QUE ESTE MEDICAMENTO [ÉE] INDICADO/i.test(t)) return 'paciente';
    return 'profissional';
}

const SO_MAIUSCULAS = '[A-ZÀ-ÚÇ0-9 ,/()?-]';
const RE_TITULO_NUM = new RegExp(`^(\\d{1,2})\\.\\s+([A-ZÀ-ÚÇ]${SO_MAIUSCULAS}{3,})$`);
const RE_TITULO_ROMANO = /^(I{1,3}|IV)\s*-\s+(IDENTIFICA[CÇ][AÃ]O DO MEDICAMENTO|INFORMA[CÇ][OÕ]ES T[ÉE]CNICAS AOS PROFISSIONAIS DE SA[ÚU]DE|DIZERES LEGAIS)$/;

/** Divide pelos títulos do modelo da Anvisa ("1. INDICAÇÕES", "III - DIZERES LEGAIS"…). Menos de 3 títulos ⇒ uma seção só. */
export function dividirSecoes(texto) {
    const linhas = String(texto).split('\n');
    const marcas = [];
    linhas.forEach((l, i) => { if (RE_TITULO_NUM.test(l) || RE_TITULO_ROMANO.test(l)) marcas.push(i); });
    if (marcas.length < 3) return [{ title: 'Bula', text: String(texto).trim() }];
    const brutas = [];
    const inicio = linhas.slice(0, marcas[0]).join('\n').trim();
    if (inicio) brutas.push({ title: 'Início', text: inicio });
    marcas.forEach((i, k) => {
        const fim = k + 1 < marcas.length ? marcas[k + 1] : linhas.length;
        brutas.push({ title: linhas[i], text: linhas.slice(i + 1, fim).join('\n').trim() });
    });
    // Sumário: título sem corpo que se repete adiante some (o título "de verdade" vem depois, com texto).
    return brutas.filter((s, k) => s.text.length > 0 && !(s.text.length < 15 && brutas.slice(k + 1).some((o) => o.title === s.title)));
}

/** Nome do produto: "Nome comercial: X" ou a primeira linha. */
function extrairNome(linhas) {
    const nc = linhas.find((l) => /^Nome comercial:/i.test(l));
    if (nc) return nc.replace(/^Nome comercial:\s*/i, '').trim();
    return (linhas.find((l) => l.length > 1) || '').trim();
}

/** Fabricante: a linha logo depois de "Registrado por:". */
function extrairFabricante(linhas) {
    const i = linhas.findIndex((l) => /^Registrado por:?$/i.test(l));
    return i >= 0 && linhas[i + 1] ? linhas[i + 1].trim() : null;
}

/** Interpreta o texto da bula. `arquivo` é só para mensagens. */
export function parseBulaAnvisa(textoPdf, arquivo = '') {
    const texto = normalizar(textoPdf);
    const linhas = texto.split('\n');
    const avisos = [];
    let sections = dividirSecoes(texto);
    let chars = sections.reduce((n, s) => n + s.text.length, 0);
    if (chars > MAX_CHARS) {
        avisos.push(`texto com ${chars} caracteres: cortado em ${MAX_CHARS}`);
        let resto = MAX_CHARS;
        sections = sections.map((s) => { const t = s.text.slice(0, Math.max(0, resto)); resto -= t.length; return { ...s, text: t }; }).filter((s) => s.text);
        chars = sections.reduce((n, s) => n + s.text.length, 0);
    }
    const registros = extrairRegistros(texto);
    if (!registros.length) avisos.push('nenhum número de registro legível');
    if (texto.length < 500) avisos.push('muito pouco texto (PDF escaneado?)');
    return {
        arquivo,
        name: extrairNome(linhas),
        manufacturer: extrairFabricante(linhas),
        registros,
        bula_date: extrairData(texto),
        audience: detectarPublico(texto),
        sections,
        chars,
        avisos,
    };
}

export const aliasDeRegistro = (reg9) => `anvisa_reg_${reg9}`;

/** Identificador do documento em bula_texts (mesmo PDF reimportado ⇒ mesmo id ⇒ sobrescreve). */
export function docIdAnvisa(reg9, dataIso) {
    return `anvisa_${reg9}_${(dataIso || 'semdata').replace(/-/g, '')}`;
}

/** Primeiros 9 dígitos de um registro do catálogo (13 dígitos, com ou sem pontuação); null se curto demais. */
export function registro9(valor) {
    const d = String(valor || '').replace(/\D/g, '');
    return d.length >= 9 ? d.slice(0, 9) : null;
}

/** Mapa reg9 → [ids de perfis] a partir de [{id, cmed:{registro_anvisa}}]. */
export function mapaDePerfis(perfis) {
    const mapa = new Map();
    for (const p of perfis) {
        const r = registro9(p?.cmed?.registro_anvisa);
        if (!r) continue;
        if (!mapa.has(r)) mapa.set(r, []);
        mapa.get(r).push(p.id);
    }
    return mapa;
}

/**
 * Documento de `bula_texts` (sem os campos de carimbo: collected_at/run/by, que quem grava acrescenta).
 * `null` se a bula não tem registro legível (sem ele não há como ligar ao medicamento).
 */
export function montarDocumentoBula(parsed, perfisCasados = 0) {
    if (!parsed?.registros?.length) return null;
    return {
        id: docIdAnvisa(parsed.registros[0], parsed.bula_date),
        data: {
            source: 'anvisa', url: null, file: parsed.arquivo || null, name: parsed.name || null,
            manufacturer: parsed.manufacturer || null, audience: parsed.audience, bula_date: parsed.bula_date,
            sections: parsed.sections, chars: parsed.chars,
            aliases: parsed.registros.map(aliasDeRegistro), perfis_casados: perfisCasados,
        },
    };
}

/** Situação de um PDF na fila da tela: 'pronto' | 'ja-existe' | 'sem-registro' | 'sem-texto'. */
export function situacaoDaFila(parsed, jaExiste) {
    if (!parsed?.registros?.length) return 'sem-registro';
    if ((parsed.chars || 0) < 300) return 'sem-texto';
    return jaExiste ? 'ja-existe' : 'pronto';
}
