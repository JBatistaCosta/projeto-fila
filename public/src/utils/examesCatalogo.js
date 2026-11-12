// Catálogo de exames (TUSS x SUS): montagem a partir da planilha oficial da ANS, comparação, edição manual do SUS,
// conversão de/para o documento do Firestore (exam_catalog/lab e exam_catalog/imagem) e exportação CSV.
// Sem Firebase aqui: tudo testável com `node --test`. Regras iguais às de scripts/gerarExamesTuss.py.

import {
    LAB_FREQUENTES_CFG, SUS_ESCOLHIDO, GRUPOS_LAB, GRUPOS_IMAGEM, EXCLUIR_IMAGEM,
} from '../data/examesConfig.js';

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ehTuss = (s) => /^\d{8}$/.test(String(s ?? '').trim());
const sigtap = (c) => { const s = String(c ?? '').trim(); return /^\d+$/.test(s) ? s.padStart(10, '0') : s; };

/** SUS (SIGTAP) tem 10 dígitos; vazio é permitido (sem código). */
export function susValido(s) { return s === '' || /^\d{10}$/.test(String(s ?? '')); }

function modalidade(tuss, nome) {
    const n = String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (n.startsWith('rx')) return 'RX';
    if (n.startsWith('us')) return 'USG';
    if (n.startsWith('tc')) return 'TC';
    if (n.startsWith('rm') || n.includes('ressonancia')) return 'RNM';
    if (n.startsWith('mamografia')) return 'MMG';
    if (n.startsWith('ecg') || n.includes('ergometrico') || n.includes('eletrocardiograma')) return 'ECG';
    if (tuss.startsWith('407')) return 'MN';
    if (tuss.startsWith('4090')) return 'USG';
    if (tuss.startsWith('410')) return 'TC';
    if (tuss.startsWith('411')) return 'RNM';
    if (tuss.startsWith('408')) return 'RX';
    return 'OUTROS';
}

/**
 * Monta os catálogos a partir das linhas da planilha oficial "Mapeamento TUSS x SIGTAP" da ANS.
 * @param {any[][]} linhasTuss  aba da tabela TUSS 22 (coluna 0 = código, coluna 2 = nome)
 * @param {any[][]} linhasMapa  aba "Mapeamento ativos" (0 = TUSS, 2 = SIGTAP, 3 = nome SIGTAP, 4 = situação)
 * @returns {{lab: object[], imagem: object[], avisos: string[]}}  itens {t, n, s, sn, m?}
 */
export function construirCatalogos(linhasTuss, linhasMapa, { susEscolhido = SUS_ESCOLHIDO } = {}) {
    const T = new Map();
    for (const r of linhasTuss || []) if (r && ehTuss(r[0])) T.set(String(r[0]).trim(), limpa(r[2]));
    if (T.size < 1000) throw new Error('A aba da tabela TUSS não parece a tabela 22 da ANS (poucos códigos de 8 dígitos).');
    const M = new Map();
    for (const r of linhasMapa || []) if (r && ehTuss(r[0])) {
        const k = String(r[0]).trim();
        if (!M.has(k)) M.set(k, []);
        M.get(k).push(r);
    }
    if (!M.size) throw new Error('A aba "Mapeamento ativos" não tem linhas de mapeamento TUSS x SIGTAP.');
    const avisos = [];
    const susDe = (tuss) => {
        const cand = new Map();
        for (const r of M.get(tuss) || []) if (r[2] && limpa(r[4]) === 'Mapeado' && !cand.has(sigtap(r[2]))) cand.set(sigtap(r[2]), limpa(r[3]));
        const escolhido = susEscolhido[tuss];
        if (escolhido) {
            if (cand.has(escolhido)) return [escolhido, cand.get(escolhido)];
            avisos.push(`SUS escolhido à mão ${escolhido} não consta no mapeamento do TUSS ${tuss}; ignorado.`);
        }
        if (cand.size === 1) return [...cand][0];
        return ['', ''];
    };
    const itemDe = (t) => { const [s, sn] = susDe(t); return { t, n: T.get(t), s, sn }; };
    const codigos = [...T.keys()].sort();
    for (const [, lista] of LAB_FREQUENTES_CFG) for (const [c] of lista) if (!T.has(c)) avisos.push(`Código TUSS ${c} (mais pedidos) não existe na tabela.`);
    const lab = codigos.filter((k) => GRUPOS_LAB.some((g) => k.startsWith(g))).map(itemDe);
    const imagem = codigos.filter((k) => GRUPOS_IMAGEM.some((g) => k.startsWith(g)) && !EXCLUIR_IMAGEM.some((g) => k.startsWith(g)))
        .map((k) => { const it = itemDe(k); it.m = modalidade(k, it.n); return it; });
    return { lab, imagem, avisos };
}

/** Itens da forma antiga (tuplas dos arquivos gerados) -> itens {t, n, s, sn, m?}. */
export function tuplasParaItens(tuplas, { imagem = false } = {}) {
    return tuplas.map((x) => {
        const it = { t: x[0], n: imagem ? x[1] : (x[4] || x[1]), s: x[2] || '', sn: x[3] || '' };
        if (imagem) it.m = x[4] || 'OUTROS';
        return it;
    });
}

/** Laboratório (itens planos) -> forma usada na tela: categorias "mais pedidos" + resto (tuplas [t, nome, s, sn, nomeTuss?]). */
export function montarLab(itens) {
    const porT = new Map(itens.map((i) => [i.t, i]));
    const usados = new Set();
    const tupla = (i, nomeExibido) => {
        const t = [i.t, nomeExibido || i.n, i.s || '', i.sn || ''];
        if (nomeExibido && nomeExibido !== i.n) t.push(i.n);
        return t;
    };
    const frequentes = LAB_FREQUENTES_CFG.map(([cat, lista]) => [cat, lista.filter(([c]) => porT.has(c)).map(([c, nome]) => {
        usados.add(c); return tupla(porT.get(c), nome);
    })]);
    const resto = itens.filter((i) => !usados.has(i.t)).map((i) => tupla(i));
    return { frequentes, resto };
}

/** Imagem (itens planos) -> tuplas [t, nome, s, sn, modalidade]. */
export function montarImagem(itens) {
    return itens.map((i) => [i.t, i.n, i.s || '', i.sn || '', i.m || 'OUTROS']);
}

/** Mantém no catálogo novo o SUS que alguém definiu à mão (marcado man) no catálogo em uso. */
export function preservarManuais(novos, atuais) {
    const man = new Map((atuais || []).filter((i) => i.man).map((i) => [i.t, i]));
    return novos.map((i) => {
        const m = man.get(i.t);
        return m ? { ...i, s: m.s, sn: m.sn, man: true } : i;
    });
}

/** Resumo das diferenças entre o catálogo em uso e o novo. */
export function comparar(atuais, novos) {
    const a = new Map((atuais || []).map((i) => [i.t, i]));
    const n = new Map(novos.map((i) => [i.t, i]));
    const adicionados = novos.filter((i) => !a.has(i.t));
    const removidos = (atuais || []).filter((i) => !n.has(i.t));
    const susMudou = novos.filter((i) => a.has(i.t) && (a.get(i.t).s || '') !== (i.s || ''));
    const nomeMudou = novos.filter((i) => a.has(i.t) && a.get(i.t).n !== i.n);
    return { adicionados, removidos, susMudou, nomeMudou };
}

/** Estatística simples. */
export function resumo(itens) { return { total: itens.length, comSus: itens.filter((i) => i.s).length, manuais: itens.filter((i) => i.man).length }; }

/** Busca por nome (sem acento), código TUSS ou código SUS; todas as palavras precisam aparecer. */
export function buscar(itens, texto, limite = 50) {
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const ps = norm(texto).split(/\s+/).filter(Boolean);
    if (!ps.length) return [];
    return itens.filter((i) => { const k = `${norm(i.n)} ${i.t} ${i.s || ''}`; return ps.every((p) => k.includes(p)); }).slice(0, limite);
}

/** Documento do Firestore (um campo de lista de objetos; Firestore não aceita lista dentro de lista). */
export function paraDocumento(itens, { fonte, versao, agoraMs = Date.now(), por = null } = {}) {
    return {
        fonte: fonte || '', versao: versao || '', atualizado_em_ms: agoraMs, por, total: itens.length,
        itens: itens.map((i) => {
            const o = { t: i.t, n: i.n };
            if (i.s) { o.s = i.s; o.sn = i.sn || ''; }
            if (i.m) o.m = i.m;
            if (i.man) o.man = true;
            return o;
        }),
    };
}

/** Lê o documento; devolve null se não parecer um catálogo válido (a tela cai no catálogo embutido). */
export function deDocumento(doc) {
    if (!doc || !Array.isArray(doc.itens) || !doc.itens.length) return null;
    const itens = [];
    for (const x of doc.itens) {
        if (!x || !ehTuss(x.t) || !limpa(x.n)) return null;
        const s = x.s || '';
        if (!susValido(s)) return null;
        const it = { t: x.t, n: x.n, s, sn: s ? (x.sn || '') : '' };
        if (x.m) it.m = x.m;
        if (x.man) it.man = true;
        itens.push(it);
    }
    return itens;
}

/** CSV (ponto e vírgula, com BOM para abrir certo no Excel). */
export function paraCsv(itens) {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [['tuss', 'nome', 'sus', 'nome_sus', 'modalidade', 'sus_manual'].map(q).join(';')];
    for (const i of itens) linhas.push([i.t, i.n, i.s || '', i.sn || '', i.m || '', i.man ? 'sim' : ''].map(q).join(';'));
    return '﻿' + linhas.join('\r\n') + '\r\n';
}
