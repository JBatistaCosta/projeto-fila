// Catálogo de exames (TUSS x SUS): montagem a partir da planilha oficial da ANS, comparação, edição manual do SUS,
// conversão de/para o documento do Firestore (exam_catalog/lab e exam_catalog/imagem) e exportação CSV.
// Sem Firebase aqui: tudo testável com `node --test`. Regras iguais às de scripts/gerarExamesTuss.py.

import {
    LAB_FREQUENTES_CFG, SUS_ESCOLHIDO, GRUPOS_LAB, GRUPOS_IMAGEM, EXCLUIR_IMAGEM,
} from '../data/examesConfig.js';

/** Nome "de balcão" dos mais pedidos (laboratório), por código TUSS. */
const NOME_CFG = new Map(LAB_FREQUENTES_CFG.flatMap(([, l]) => l));

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ehTuss = (s) => /^\d{8}$/.test(String(s ?? '').trim());
const sigtap = (c) => { const s = String(c ?? '').trim(); return /^\d+$/.test(s) ? s.padStart(10, '0') : s; };

/** SUS (SIGTAP) tem 10 dígitos; vazio é permitido (sem código). */
export function susValido(s) { return s === '' || /^\d{10}$/.test(String(s ?? '')); }

function modalidade(tuss, nome) {
    const n = String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (/biopsia|puncao|mamotomia|marcacao pre-cir|drenagem|marcador de local/.test(n) && !n.includes('broncografia') && !n.startsWith('artro')) return 'PROC';   // procedimentos guiados por imagem, não o exame
    if (n.startsWith('rx - tomografia')) return 'TC';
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

/** Nome com que o médico pede: o editado à mão (p), senão o dos "mais pedidos", senão o nome oficial do TUSS. */
export function nomeDoPedido(i) { return i.p || NOME_CFG.get(i.t) || i.n; }

/** Apelidos (nomes adicionais para a busca): texto "a, b; c" ou lista -> lista sem repetição, sem vazios. */
export function normalizarApelidos(v) {
    const lista = Array.isArray(v) ? v : String(v ?? '').split(/[,;\n]/);
    const vistos = new Set(); const out = [];
    for (const x of lista) { const t = limpa(x); const k = t.toLowerCase(); if (t && !vistos.has(k)) { vistos.add(k); out.push(t); } }
    return out;
}

/** Itens da forma antiga (tuplas dos arquivos gerados) -> itens {t, n, s, sn, m?}. */
export function tuplasParaItens(tuplas, { imagem = false } = {}) {
    return tuplas.map((x) => {
        const it = { t: x[0], n: imagem ? x[1] : (x[4] || x[1]), s: x[2] || '', sn: x[3] || '' };
        if (imagem) it.m = x[4] || 'OUTROS';
        return it;
    });
}

/** Laboratório (itens planos) -> forma usada na tela: categorias "mais pedidos" + resto (tuplas [t, nome, s, sn, nomeTuss, apelidos?]). */
export function montarLab(itens) {
    const porT = new Map(itens.map((i) => [i.t, i]));
    const usados = new Set();
    const tupla = (i, nomeExibido) => {
        const nome = i.p || nomeExibido || i.n;
        const t = [i.t, nome, i.s || '', i.sn || ''];
        const ap = (i.a || []).join(' ; ');
        if (nome !== i.n || ap) t.push(i.n);
        if (ap) t.push(ap);
        return t;
    };
    const frequentes = LAB_FREQUENTES_CFG.map(([cat, lista]) => [cat, lista.filter(([c]) => porT.has(c)).map(([c, nome]) => {
        usados.add(c); return tupla(porT.get(c), nome);
    })]);
    const resto = itens.filter((i) => !usados.has(i.t)).map((i) => tupla(i));
    return { frequentes, resto };
}

/** Imagem (itens planos) -> tuplas [t, nome, s, sn, modalidade, apelidos?]. */
export function montarImagem(itens) {
    return itens.map((i) => {
        const t = [i.t, i.p || i.n, i.s || '', i.sn || '', i.m || 'OUTROS'];
        const ap = (i.a || []).join(' ; ');
        if (ap) t.push(ap);
        return t;
    });
}

/** Mantém no catálogo novo o que alguém definiu à mão no catálogo em uso: SUS (man), nome do pedido (p) e apelidos (a). */
export function preservarManuais(novos, atuais) {
    const por = new Map((atuais || []).map((i) => [i.t, i]));
    return novos.map((i) => {
        const m = por.get(i.t);
        if (!m) return i;
        const o = { ...i };
        if (m.man) { o.s = m.s; o.sn = m.sn; o.man = true; }
        if (m.p) o.p = m.p;
        if (m.a?.length) o.a = m.a;
        return o;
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
export function resumo(itens) {
    return { total: itens.length, comSus: itens.filter((i) => i.s).length, manuais: itens.filter((i) => i.man).length, apelidos: itens.filter((i) => i.a?.length || i.p).length };
}

/** Busca por nome oficial, nome do pedido, apelidos, nome do procedimento SIGTAP (sem acento), código TUSS ou código SUS; todas as palavras precisam aparecer. */
export function buscar(itens, texto, limite = 50) {
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const ps = norm(texto).split(/\s+/).filter(Boolean);
    if (!ps.length) return [];
    return itens.filter((i) => { const k = `${norm(i.n)} ${norm(nomeDoPedido(i))} ${norm((i.a || []).join(' '))} ${norm(i.sn)} ${i.t} ${i.s || ''}`; return ps.every((p) => k.includes(p)); }).slice(0, limite);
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
            if (i.p) o.p = i.p;
            if (i.a?.length) o.a = i.a;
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
        if (limpa(x.p)) it.p = limpa(x.p);
        if (Array.isArray(x.a) && x.a.length) it.a = normalizarApelidos(x.a);
        itens.push(it);
    }
    return itens;
}

/** CSV (ponto e vírgula, com BOM para abrir certo no Excel). */
export function paraCsv(itens) {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [['tuss', 'nome_oficial', 'nome_do_pedido', 'apelidos', 'sus', 'nome_sus', 'modalidade', 'sus_manual'].map(q).join(';')];
    for (const i of itens) linhas.push([i.t, i.n, nomeDoPedido(i), (i.a || []).join(' | '), i.s || '', i.sn || '', i.m || '', i.man ? 'sim' : ''].map(q).join(';'));
    return '﻿' + linhas.join('\r\n') + '\r\n';
}

// ── Pacotes: um nome de pedido que adiciona VÁRIOS exames de uma vez (ex.: Perfil lipídico) ─────────────────────────

/** Confere um pacote contra os catálogos. @returns {string[]} erros (vazio = pode salvar) */
export function validarPacote(p, { lab = [], imagem = [] } = {}) {
    const erros = [];
    if (!limpa(p?.n)) erros.push('Dê um nome ao pacote.');
    if (p?.tp !== 'lab' && p?.tp !== 'imagem') erros.push('Escolha laboratório ou imagem.');
    const t = Array.isArray(p?.t) ? p.t : [];
    if (t.length < 2) erros.push('Um pacote precisa de pelo menos 2 exames (para 1 só, use o nome do pedido).');
    if (new Set(t).size !== t.length) erros.push('Há exame repetido no pacote.');
    const base = new Set((p?.tp === 'imagem' ? imagem : lab).map((i) => i.t));
    const fora = t.filter((c) => !base.has(c));
    if (fora.length) erros.push(`Código(s) que não estão no catálogo: ${fora.join(', ')}.`);
    const cidRuim = normCids(p?.cid).filter((c) => !ehCid(c));
    if (cidRuim.length) erros.push(`CID-10 em formato inválido: ${cidRuim.join(', ')}.`);
    return erros;
}

export function novoIdPacote(agoraMs = Date.now(), aleatorio = Math.random()) { return 'pk_' + agoraMs.toString(36) + aleatorio.toString(36).slice(2, 6); }

const ehCid = (c) => /^[A-TV-Z]\d{2}(\.\d{1,2})?$/.test(c);
const normCids = (v) => { const l = Array.isArray(v) ? v : String(v ?? '').split(/[,;\s]+/); return [...new Set(l.map((x) => String(x).trim().toUpperCase()).filter(Boolean))]; };

/** Campos extras de um pacote que é MODELO de protocolo: k, cid (CID-10), d (indicação), fonte, rev (revisado pelo médico), falt (exames sem código). */
function extrasPacote(p) {
    const o = {};
    if (p.k === 'modelo') o.k = 'modelo';
    const cid = normCids(p.cid).filter(ehCid); if (cid.length) o.cid = cid;
    if (limpa(p.d)) o.d = limpa(p.d);
    if (limpa(p.fonte)) o.fonte = limpa(p.fonte);
    if (p.rev) o.rev = true;
    const falt = (Array.isArray(p.falt) ? p.falt : []).map(limpa).filter(Boolean); if (falt.length) o.falt = falt;
    return o;
}

export function pacotesParaDocumento(pacotes, { agoraMs = Date.now(), por = null } = {}) {
    return {
        atualizado_em_ms: agoraMs, por, total: pacotes.length,
        itens: pacotes.map((p) => ({ id: p.id, n: limpa(p.n), tp: p.tp, t: [...p.t], a: normalizarApelidos(p.a), ...extrasPacote(p) })),
    };
}

export function deDocumentoPacotes(doc) {
    if (!doc || !Array.isArray(doc.itens)) return [];
    return doc.itens.filter((p) => p && p.id && limpa(p.n) && (p.tp === 'lab' || p.tp === 'imagem') && Array.isArray(p.t) && p.t.length >= 1)
        .map((p) => ({ id: String(p.id), n: limpa(p.n), tp: p.tp, t: p.t.map(String), a: normalizarApelidos(p.a), ...extrasPacote(p) }));
}

/** Texto para a justificativa do pedido: "indicação (CID-10: A, B)". */
export function textoIndicacao(p) {
    return [p.d, p.cid?.length ? `(CID-10: ${p.cid.join(', ')})` : ''].filter(Boolean).join(' ');
}

const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Modelos de protocolo gerados por IA (arquivo JSON, ver /mnt/project-files/exames-indicacoes/modelos) -> pacotes do tipo modelo.
 * Nada é inventado: TUSS que não existe no catálogo derruba o modelo; CID fora do catálogo oficial é removido (e avisado).
 * @param {object[]} lista  modelos do arquivo
 * @param {{lab: object[], imagem: object[]}} base  catálogos (itens {t})
 * @param {Set<string>|null} cidOk  códigos CID-10 conferidos no catálogo oficial (null = não conferiu: só o formato)
 * @returns {{modelos: object[], erros: string[], avisos: string[]}}
 */
export function importarModelos(lista, base, cidOk = null) {
    const erros = []; const avisos = []; const modelos = [];
    if (!Array.isArray(lista)) return { modelos, erros: ['O arquivo deve ser uma lista de modelos.'], avisos };
    const ids = new Set();
    lista.forEach((m, n) => {
        const nome = limpa(m?.nome);
        const onde = `Modelo ${n + 1}${nome ? ' "' + nome + '"' : ''}`;
        const tp = m?.tipo;
        if (nome.length < 4) return erros.push(`${onde}: nome ausente ou curto.`);
        if (tp !== 'lab' && tp !== 'imagem') return erros.push(`${onde}: tipo deve ser "lab" ou "imagem".`);
        const ex = Array.isArray(m.exames) ? m.exames.map(String) : [];
        const catalogo = new Set((base[tp] || []).map((i) => i.t));
        const fora = ex.filter((c) => !catalogo.has(c));
        if (fora.length) return erros.push(`${onde}: TUSS fora do catálogo (${fora.join(', ')}). Modelo não importado.`);
        if (ex.length < 2) return erros.push(`${onde}: precisa de pelo menos 2 exames.`);
        if (new Set(ex).size !== ex.length) return erros.push(`${onde}: exame repetido.`);
        const id = `md_${slug(nome)}_${tp}`;
        if (ids.has(id)) return erros.push(`${onde}: nome repetido no arquivo.`);
        ids.add(id);
        const todos = normCids(m.cid10);
        const mal = todos.filter((c) => !ehCid(c));
        const semCat = cidOk ? todos.filter((c) => ehCid(c) && !cidOk.has(c)) : [];
        if (mal.length) avisos.push(`${onde}: CID-10 em formato inválido removido (${mal.join(', ')}).`);
        if (semCat.length) avisos.push(`${onde}: CID-10 que não está no catálogo oficial removido (${semCat.join(', ')}).`);
        const cid = todos.filter((c) => ehCid(c) && (!cidOk || cidOk.has(c)));
        modelos.push({
            id, n: nome, tp, t: ex, a: normalizarApelidos(m.apelidos), k: 'modelo', cid, d: limpa(m.indicacao), fonte: limpa(m.fonte),
            falt: Array.isArray(m.faltando) ? m.faltando.map(limpa).filter(Boolean) : [], rev: false,
        });
    });
    return { modelos, erros, avisos };
}

/** Junta os modelos importados à lista atual: mesmo id substitui; se o conteúdo não mudou, mantém o "revisado". */
export function mesclarModelos(atuais, novos) {
    const por = new Map(atuais.map((p) => [p.id, p]));
    for (const m of novos) {
        const velho = por.get(m.id);
        const igual = velho && JSON.stringify([velho.t, velho.cid || [], velho.d || '']) === JSON.stringify([m.t, m.cid || [], m.d || '']);
        por.set(m.id, igual && velho.rev ? { ...m, rev: true } : m);
    }
    return [...por.values()];
}

/** Pacotes cujo nome ou apelidos casam com todas as palavras digitadas (sem acento). */
export function buscarPacotes(pacotes, texto, tp = null) {
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const ps = norm(texto).split(/\s+/).filter(Boolean);
    if (!ps.length) return [];
    return (pacotes || []).filter((p) => (!tp || p.tp === tp) && ps.every((w) => `${norm(p.n)} ${norm((p.a || []).join(' '))}`.includes(w)));
}
