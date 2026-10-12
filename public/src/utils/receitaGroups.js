// src/utils/receitaGroups.js
// Uma prescrição, vários documentos: agrupa os itens pelo tipo de receituário de cada medicamento
// (Notificação A, B, Especial, Controle Especial, Antimicrobiano, Retenção, Simples) para imprimir um documento por grupo.
// Funções puras. Ver docs/receita-qrcode-validacao.md.

import { getTipoReceita } from './controlType.js';

/**
 * Grupos, em ordem de risco (a ordem dos documentos impressos).
 * `printType`: layout de impressão existente ('ESPECIAL' = rodapé de comprador, 3 itens por página; 'SIMPLES').
 * `title`: título da folha. As notificações NÃO se passam pelo documento oficial: o título diz "Prescrição para Notificação...".
 */
export const GROUPS = [
    { key: 'notifA', label: 'Notificação de Receita A', title: 'PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA A', printType: 'ESPECIAL', note: 'Transcrever no talonário oficial de Notificação de Receita A', color: '#a16207', bg: '#fef9c3' },
    { key: 'notifB', label: 'Notificação de Receita B', title: 'PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA B', printType: 'ESPECIAL', note: 'Transcrever no talonário oficial de Notificação de Receita B', color: '#1d4ed8', bg: '#dbeafe' },
    { key: 'notifEsp', label: 'Notificação de Receita Especial', title: 'PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA ESPECIAL', printType: 'ESPECIAL', note: 'Transcrever no talonário oficial de Notificação de Receita Especial', color: '#374151', bg: '#e5e7eb' },
    { key: 'controleEsp', label: 'Receita de Controle Especial', title: 'RECEITA DE CONTROLE ESPECIAL', printType: 'ESPECIAL', note: '', color: '#374151', bg: '#f3f4f6' },
    { key: 'antimicrobiano', label: 'Receita de Antimicrobiano', title: 'RECEITA DE ANTIMICROBIANO', printType: 'SIMPLES', note: '', color: '#a16207', bg: '#fefce8' },
    { key: 'retencao', label: 'Receita com Retenção', title: 'RECEITA COM RETENÇÃO', printType: 'SIMPLES', note: '', color: '#b91c1c', bg: '#fef2f2' },
    { key: 'simples', label: 'Receituário Simples', title: 'RECEITUÁRIO MÉDICO', printType: 'SIMPLES', note: '', color: '#475569', bg: '#f1f5f9' },
];

export const GROUP_BY_KEY = Object.fromEntries(GROUPS.map(g => [g.key, g]));

const BY_LABEL = {
    'Notificação de Receita A': 'notifA',
    'Notificação de Receita B': 'notifB',
    'Notificação de Receita Especial': 'notifEsp',
    'Receita de Controle Especial': 'controleEsp',
    'Receita Antimicrobiano': 'antimicrobiano',
    'Receita com Retenção': 'retencao',
    'Receituário Simples': 'simples',
};

/**
 * Para onde cada tipo de item PODE ir (regra de segurança, suposição a validar com a vigilância sanitária):
 * notificações e controle especial só levam os próprios itens; itens simples podem ser colocados num documento mais restrito
 * (ex.: junto da receita de controle especial); controlado nunca vai para o documento simples.
 */
export const ALLOWED_TARGETS = {
    notifA: ['notifA'],
    notifB: ['notifB'],
    notifEsp: ['notifEsp'],
    controleEsp: ['controleEsp'],
    antimicrobiano: ['antimicrobiano', 'controleEsp'],
    retencao: ['retencao', 'controleEsp'],
    simples: ['simples', 'antimicrobiano', 'retencao', 'controleEsp'],
};

/** Grupo natural do item (pelo tipo de receita do medicamento no catálogo); sem catálogo = simples. */
export function naturalGroup(item) {
    const cat = item?.catalog;
    if (!cat) return 'simples';
    const tipo = getTipoReceita(cat.control_type || '', cat.therapeutic_class || '');
    return BY_LABEL[tipo.label] || 'simples';
}

/** O item pode ficar no documento `targetKey`? */
export function canMove(item, targetKey) {
    return (ALLOWED_TARGETS[naturalGroup(item)] || []).includes(targetKey);
}

/** Documentos em que o item pode ser colocado (na ordem de GROUPS). */
export function allowedTargets(item) {
    const ok = ALLOWED_TARGETS[naturalGroup(item)] || [];
    return GROUPS.filter(g => ok.includes(g.key));
}

/**
 * Resolve, para cada medicamento, o grupo (tipo de receituário) e o número da receita DENTRO do grupo.
 * `sheets`: { [índice do item]: nº da receita } (padrão 1). Os números usados em cada grupo viram 1..k SEM buracos
 * (mantendo a ordem). `moved` = índices de medicamentos que mudaram de tipo (o nº deles volta a 1).
 * @returns {{ keyOf: Object<number,string>, sheetOf: Object<number,number>, sheetCount: Object<string,number> }}
 */
function resolveSheets(items, overrides = {}, sheets = {}) {
    const keyOf = {};
    items.forEach((item, idx) => {
        if (item.isObs) return;
        const want = overrides[idx];
        keyOf[idx] = want && canMove(item, want) ? want : naturalGroup(item);
    });
    const sheetOf = {}, sheetCount = {};
    for (const g of GROUPS) {
        const idxs = Object.keys(keyOf).map(Number).filter(i => keyOf[i] === g.key);
        if (!idxs.length) continue;
        const raw = (i) => { const n = Math.floor(Number(sheets[i])); return n >= 1 ? n : 1; };
        const used = [...new Set(idxs.map(raw))].sort((a, b) => a - b);
        idxs.forEach(i => { sheetOf[i] = used.indexOf(raw(i)) + 1; });
        sheetCount[g.key] = used.length;
    }
    return { keyOf, sheetOf, sheetCount };
}

/** Mapa de folhas já normalizado (1..k sem buracos por grupo), só com o que foge do padrão. */
export function normalizeSheets(items, overrides = {}, sheets = {}) {
    const { sheetOf } = resolveSheets(items, overrides, sheets);
    return Object.fromEntries(Object.entries(sheetOf).filter(([, n]) => n > 1).map(([i, n]) => [i, n]));
}

/**
 * Põe o medicamento `idx` na receita `target` do seu grupo: um número (1..k) ou 'new' (próxima receita do grupo).
 * Devolve o novo mapa já normalizado.
 */
export function assignSheet(items, overrides, sheets, idx, target) {
    const { keyOf, sheetOf, sheetCount } = resolveSheets(items, overrides, sheets);
    const key = keyOf[idx];
    if (!key) return normalizeSheets(items, overrides, sheets);
    const current = {};
    Object.keys(sheetOf).forEach(i => { current[i] = sheetOf[i]; });
    current[idx] = target === 'new' ? sheetCount[key] + 1 : Math.max(1, Math.min(Math.floor(Number(target)) || 1, sheetCount[key] + 1));
    return normalizeSheets(items, overrides, current);
}

/** Cada medicamento do grupo `key` na sua própria receita. */
export function splitAll(items, overrides, sheets, key) {
    const { keyOf, sheetOf } = resolveSheets(items, overrides, sheets);
    const next = { ...sheetOf };
    let n = 0;
    Object.keys(keyOf).map(Number).filter(i => keyOf[i] === key).forEach(i => { next[i] = ++n; });
    return normalizeSheets(items, overrides, next);
}

/** Todos os medicamentos do grupo `key` juntos na receita 1. */
export function mergeAll(items, overrides, sheets, key) {
    const { keyOf, sheetOf } = resolveSheets(items, overrides, sheets);
    const next = { ...sheetOf };
    Object.keys(keyOf).map(Number).filter(i => keyOf[i] === key).forEach(i => { next[i] = 1; });
    return normalizeSheets(items, overrides, next);
}

/**
 * Agrupa os itens da receita em documentos.
 * - Observações (`isObs`) acompanham o medicamento anterior (e mudam de documento/receita junto); observação no início vai para o primeiro documento.
 * - `overrides`: { [índice do item]: grupo } — escolha manual de tipo; destino não permitido é ignorado.
 * - `sheets`: { [índice do item]: nº da receita dentro do tipo } — vários documentos do MESMO tipo (ver `assignSheet`).
 * @returns {Array<{ id, key, label, title, printType, note, sheet: number, sheetCount: number, separate: boolean, items: object[] }>}
 *   só documentos com itens, na ordem de GROUPS e, dentro do grupo, pelo nº da receita. `id`: `notifB` (receita 1) ou `notifB#2`...
 */
export function buildDocuments(items = [], overrides = {}, sheets = {}) {
    const { keyOf, sheetOf, sheetCount } = resolveSheets(items, overrides, sheets);
    const placed = [];                       // { item, key, sheet }
    let owner = null;
    const pending = [];                      // observações antes de qualquer medicamento
    items.forEach((item, idx) => {
        if (item.isObs) {
            if (owner) placed.push({ item, key: owner.key, sheet: owner.sheet });
            else pending.push(item);
            return;
        }
        owner = { key: keyOf[idx], sheet: sheetOf[idx] };
        placed.push({ item, key: owner.key, sheet: owner.sheet });
    });
    // observações do início: primeiro documento (na ordem de impressão), mantendo a ordem em que foram escritas
    const firstKey = GROUPS.find(g => placed.some(p => !p.item.isObs && p.key === g.key))?.key || 'simples';
    placed.unshift(...pending.map(item => ({ item, key: firstKey, sheet: 1 })));

    const docs = [];
    for (const g of GROUPS) {
        const inGroup = placed.filter(p => p.key === g.key);
        const count = sheetCount[g.key] || 1;
        for (let n = 1; n <= count; n++) {
            const its = inGroup.filter(p => p.sheet === n).map(p => p.item);
            if (!its.some(i => !i.isObs)) continue;
            docs.push({ key: g.key, label: g.label, title: g.title, printType: g.printType, note: g.note, id: n === 1 ? g.key : `${g.key}#${n}`, sheet: n, sheetCount: count, separate: n > 1, items: its });
        }
    }
    return docs;
}
