// Ajudas do pedido de exames laboratoriais: busca (siglas, erro de digitação) e "meus mais pedidos".
// Funções puras (sem tela nem banco); testes em buscaExames.test.mjs.

export const normalizar = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Siglas que os médicos digitam → termo que aparece no nome do exame no catálogo (conferido em buscaExames.test.mjs). */
export const SIGLAS = {
    eas: 'urina rotina', pcr: 'proteina c reativa', vhs: 'hemossedimentacao',
    tgo: 'transaminase oxalacetica', tgp: 'transaminase piruvica', ast: 'transaminase oxalacetica', alt: 'transaminase piruvica',
    psa: 'antigeno prostatico especifico', hba1c: 'hemoglobina glicada', tsh: 'tireoestimulante',
    ttpa: 'tromboplastina parcial', tp: 'tempo de protrombina', inr: 'tempo de protrombina',
    ggt: 'gama glutamil', fa: 'fosfatase alcalina', ck: 'creatina fosfoquinase', cpk: 'creatina fosfoquinase',
    ldh: 'desidrogenase latica', dhl: 'desidrogenase latica', bt: 'bilirrubina total',
    fsh: 'foliculo estimulante', lh: 'luteinizante', pth: 'paratormonio', b12: 'vitamina b12',
    urocultura: 'urocultura', coprocultura: 'coprocultura', parasitologico: 'parasitologico',
    colesterol: 'colesterol', glicemia: 'glicose', glicose: 'glicose', hemograma: 'hemograma',
};

/** Distância de edição (inserir, apagar, trocar, trocar vizinhas) com parada antecipada acima de `max`. */
export function distancia(a, b, max = 2) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const prev2 = []; let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i]; let menor = i;
        for (let j = 1; j <= b.length; j++) {
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
            cur[j] = v; if (v < menor) menor = v;
        }
        if (menor > max) return max + 1;
        prev2.length = 0; prev2.push(...prev); prev = cur;
    }
    return prev[b.length];
}

/** Palavras do catálogo (4+ letras) com quantas vezes aparecem, para sugerir correções. */
export function montarVocabulario(itens) {
    const v = new Map();
    for (const it of itens) for (const w of String(it._search || '').split(/[^a-z0-9]+/)) if (w.length >= 4 && !/^\d+$/.test(w)) v.set(w, (v.get(w) || 0) + 1);
    return v;
}

/** Troca por palavras do catálogo as que não existem (erro de digitação): 1 erro até 6 letras, 2 erros acima. Palavra curta ou numérica fica como está. */
export function corrigirPalavras(palavras, vocab, itens) {
    let mudou = false;
    const saida = palavras.map((p) => {
        if (p.length < 4 || /^\d+$/.test(p) || itens.some(it => it._search.includes(p))) return p;
        const max = p.length <= 6 ? 1 : 2;
        let melhor = null; let dm = max + 1; let freq = 0;
        for (const [w, n] of vocab) {
            const d = distancia(p, w, max);
            if (d < dm || (d === dm && d <= max && n > freq)) { melhor = w; dm = d; freq = n; }
        }
        if (melhor && dm <= max) { mudou = true; return melhor; }
        return p;
    });
    return { palavras: saida, corrigido: mudou };
}

/**
 * Busca no catálogo. `itens` têm `_search` (nome, TUSS, SUS normalizados). Ordem: sigla conhecida primeiro, depois o nome que começa pelo termo, depois o resto.
 * Sem resultado, tenta corrigir erro de digitação. Retorna { achados, total, corrigidoPara }.
 */
export function buscarExames(itens, termo, { vocab = null, limite = 60 } = {}) {
    const t = normalizar(termo).trim();
    if (!t) return { achados: [], total: 0, corrigidoPara: '' };
    const palavras = t.split(/\s+/).filter(Boolean);
    const todas = (ps) => itens.filter(e => ps.every(p => e._search.includes(p)));
    let lista = todas(palavras);
    const sigla = SIGLAS[t] && SIGLAS[t] !== t ? todas(SIGLAS[t].split(/\s+/)) : [];
    if (sigla.length) lista = [...sigla, ...lista.filter(e => !sigla.includes(e))];
    let corrigidoPara = '';
    if (!lista.length && vocab) {
        const r = corrigirPalavras(palavras, vocab, itens);
        if (r.corrigido) { lista = todas(r.palavras); if (lista.length) corrigidoPara = r.palavras.join(' '); }
    }
    if (!sigla.length && lista.length > 1) {   // nome que começa pelo termo vem antes dos que só contêm
        const inicio = lista.filter(e => normalizar(e.name).startsWith(t));
        if (inicio.length) lista = [...inicio, ...lista.filter(e => !inicio.includes(e))];
    }
    return { achados: lista.slice(0, limite), total: lista.length, corrigidoPara };
}

/** Exames que o médico mais pediu (histórico de pedidos de laboratório; empate: o mais recente primeiro). `registros` vêm do mais novo para o mais antigo. */
export function maisPedidos(registros = [], n = 8) {
    const mapa = new Map();
    for (const r of registros) {
        if (r?.tipo && r.tipo !== 'lab') continue;
        for (const e of (r?.pedido?.exams || [])) {
            if (!e?.name || e.isCustom) continue;
            const chave = `${e.name}|${e.tuss || ''}`;
            const x = mapa.get(chave);
            if (x) x.vezes++;
            else mapa.set(chave, { name: e.name, tuss: e.tuss || '', sus: e.sus || '', susNome: e.susNome || '', category: e.category || '', vezes: 1, ordem: mapa.size });
        }
    }
    return [...mapa.values()].sort((a, b) => b.vezes - a.vezes || a.ordem - b.ordem).slice(0, n).map(({ ordem, ...resto }) => resto);
}
