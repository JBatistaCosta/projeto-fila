// utils/dosePorApresentacao.js
// Converte a dose em mg da bula na QUANTIDADE de comprimidos/cápsulas, quando a apresentação tem uma única concentração.
// Ex.: "50 mg ao dia" numa bula "Comprimido 25 mg" → "2 comprimidos 1x/dia". Conservador: só converte quando a concentração é
// única, a unidade é sólida (comprimido, cápsula, drágea) e o resultado é inteiro ou meio comprimido; senão deixa em mg.
// A frequência do texto é mantida (quem decide dividir em mais vezes é o prescritor). Sempre "a conferir". Ver docs/bulasmed-bulas.md.
const num = (t) => Number(String(t).replace(/\./g, (m, i, s) => (/,/.test(s) ? '' : m)).replace(',', '.'));
const FORMA = '(comprimidos?|c[aá]psulas?|dr[aá]geas?)';
const UNID = { comprimido: 'comprimido', capsula: 'capsula', dragea: 'comprimido' };
const chave = (w) => String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/s$/, '');

/** Concentrações (mg) por unidade sólida citadas no nome e na seção de apresentações. @returns {{unidade:string, mgs:number[]}|null} */
export function forcasDaApresentacao(nome = '', sections = []) {
    const textos = [String(nome || '')];
    for (const s of sections || []) if (/apresenta|forma farmac|composi/i.test(String(s?.title || ''))) textos.push(String(s.text || ''));
    const mgs = new Set(); let unidade = '';
    for (const t of textos) {
        const x = t.replace(/\s+/g, ' ');
        for (const m of x.matchAll(new RegExp(`${FORMA}[^.;()]{0,70}?(\\d[\\d.,]*)\\s*mg\\b((?:\\s*(?:,|e|ou|\\/)\\s*\\d[\\d.,]*\\s*mg\\b)*)`, 'gi'))) {
            mgs.add(num(m[2])); unidade = unidade || UNID[chave(m[1])] || '';
            for (const k of String(m[3] || '').matchAll(/(\d[\d.,]*)\s*mg/gi)) mgs.add(num(k[1]));
        }
        for (const m of x.matchAll(new RegExp(`(\\d[\\d.,]*)\\s*mg\\b[^.;()]{0,25}?${FORMA}`, 'gi'))) { mgs.add(num(m[1])); unidade = unidade || UNID[chave(m[2])] || ''; }
        // "(6,25 mg, 12,5 mg ou 25 mg)" no nome, depois da forma ou sozinho
        if (t === textos[0]) for (const m of x.matchAll(/\((?:[^)]*?)(\d[\d.,]*\s*mg(?:\s*(?:,|ou|e|\/)\s*\d[\d.,]*\s*mg)*)[^)]*\)/gi)) for (const k of m[1].matchAll(/(\d[\d.,]*)\s*mg/gi)) mgs.add(num(k[1]));
    }
    const lista = [...mgs].filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    return unidade && lista.length ? { unidade, mgs: lista } : null;
}

const fmt = (n) => String(n).replace('.', ',');

/**
 * Troca cada "X mg" do comando da barra por "N comprimidos" se (e só se) TODAS as doses em mg forem múltiplas de 0,5 comprimido.
 * @returns {{comando:string, nota:string}|null} null = não converte (concentração ambígua, dose por kg/m², não múltiplo…).
 */
export function converterParaUnidades(comando, forcas) {
    const cmd = String(comando || '');
    if (!forcas || forcas.mgs.length !== 1 || !cmd) return null;
    const S = forcas.mgs[0];
    if (/\/\s*(?:kg|m2|m²)|mg\/(?:kg|m2)|\bmcg\b|\bUI\b|\bml\b/i.test(cmd)) return null;
    let ok = true; let achou = 0; const feitas = [];
    const novo = cmd.replace(/(\d[\d.,]*)\s*mg\b(?!\s*\/)/gi, (m, v) => {
        const n = num(v) / S;
        if (!Number.isFinite(n) || n <= 0 || n > 20 || Math.abs(n * 2 - Math.round(n * 2)) > 1e-9) { ok = false; return m; }
        achou++; feitas.push(`${v} mg`);
        return `${fmt(n)} ${forcas.unidade}${n > 1 ? 's' : ''}`;
    });
    if (!ok || !achou) return null;
    return { comando: novo, nota: `Dose da bula em mg (${[...new Set(feitas)].join(', ')}) convertida pela apresentação de ${fmt(S)} mg por ${forcas.unidade === 'capsula' ? 'cápsula' : 'comprimido'}: confira a conta e como dividir ao longo do dia.` };
}

/**
 * Líquidos: troca "X mg" por mL ou gotas usando a concentração (mg/mL) e, para gotas, a EQUIVALÊNCIA escrita na bula.
 * `conv` vem de `analisarApresentacao().conversaoLiquida`. Sem equivalência escrita não converte mL em gotas.
 * @returns {{comando:string, nota:string}|null}
 */
export function converterLiquido(comando, conv) {
    const cmd = String(comando || '');
    if (!conv || !conv.mg_ml || !cmd) return null;
    if (/\/\s*(?:kg|m2|m²)|mg\/(?:kg|m2)|\bmcg\b|\bUI\b|\bml\b|\bgotas?\b/i.test(cmd)) return null;
    const porGota = conv.gotas_por_ml || (conv.mg_por_gota ? conv.mg_ml / conv.mg_por_gota : 0);
    if (conv.unidade === 'gotas' && !porGota) return null;
    let ok = true; let achou = 0; const feitas = [];
    const novo = cmd.replace(/(\d[\d.,]*)\s*mg\b(?!\s*\/)/gi, (m, v) => {
        const mL = num(v) / conv.mg_ml;
        if (!Number.isFinite(mL) || mL <= 0) { ok = false; return m; }
        achou++; feitas.push(`${v} mg`);
        if (conv.unidade === 'mL') {
            const r = Math.round(mL * 100) / 100;
            if (r <= 0 || Math.abs(r - mL) > 0.005 || r > 100) { ok = false; return m; }
            return `${fmt(r)} ml`;
        }
        const g = mL * porGota;
        if (g > 200 || Math.abs(g - Math.round(g)) > 0.05) { ok = false; return m; }
        return `${Math.round(g)} gotas`;
    });
    if (!ok || !achou) return null;
    const conta = conv.unidade === 'mL' ? `${fmt(conv.mg_ml)} mg/mL` : `${fmt(conv.mg_ml)} mg/mL e ${conv.gotas_por_ml ? `1 mL = ${fmt(conv.gotas_por_ml)} gotas${conv.gotas_faixa ? `, média da faixa ${conv.gotas_faixa[0]} a ${conv.gotas_faixa[1]}` : ''}` : `1 gota = ${fmt(conv.mg_ml / porGota)} mg`} (da bula)`;
    return { comando: novo, nota: `Dose da bula em mg (${[...new Set(feitas)].join(', ')}) convertida em ${conv.unidade === 'mL' ? 'mL' : 'gotas'} pela apresentação (${conta}): confira a conta e como dividir ao longo do dia.` };
}
