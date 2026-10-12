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
 * Agrupa os itens da receita em documentos.
 * - Observações (`isObs`) acompanham o medicamento anterior (e mudam de documento/folha junto); observação no início vai para o primeiro documento.
 * - `overrides`: { [índice do item]: grupo } — escolha manual; destino não permitido é ignorado.
 * - `separate`: índices (Set ou lista) de medicamentos que devem sair em FOLHA PRÓPRIA (mesmo tipo de receituário, documento à parte).
 * @returns {Array<{ id, key, label, title, printType, note, separate: boolean, items: object[] }>}
 *   só documentos com itens, na ordem de GROUPS; dentro de cada grupo, primeiro o documento com os itens juntos e depois as folhas próprias
 *   (na ordem em que os medicamentos foram escritos). `id` é único por documento (`notifB`, `notifB#2`).
 */
export function buildDocuments(items = [], overrides = {}, separate = []) {
    const sep = new Set(separate);
    const placed = [];                       // { item, key, owner (índice do medicamento), alone }
    let owner = null;                        // último medicamento (para as observações)
    const pending = [];                      // observações antes de qualquer medicamento
    items.forEach((item, idx) => {
        if (item.isObs) {
            if (owner) placed.push({ item, key: owner.key, owner: owner.idx, alone: owner.alone });
            else pending.push(item);
            return;
        }
        const want = overrides[idx];
        const key = want && canMove(item, want) ? want : naturalGroup(item);
        owner = { key, idx, alone: sep.has(idx) };
        placed.push({ item, key, owner: idx, alone: owner.alone });
    });
    // observações do início: primeiro documento (na ordem de impressão), mantendo a ordem em que foram escritas
    const firstKey = GROUPS.find(g => placed.some(p => !p.item.isObs && p.key === g.key && !p.alone))?.key
        || GROUPS.find(g => placed.some(p => !p.item.isObs && p.key === g.key))?.key || 'simples';
    const lead = pending.map(item => ({ item, key: firstKey, owner: -1, alone: false }));
    placed.unshift(...lead);

    const docs = [];
    for (const g of GROUPS) {
        const inGroup = placed.filter(p => p.key === g.key);
        const base = { key: g.key, label: g.label, title: g.title, printType: g.printType, note: g.note };
        const together = inGroup.filter(p => !p.alone).map(p => p.item);
        if (together.some(i => !i.isObs)) docs.push({ ...base, id: g.key, separate: false, items: together });
        const owners = [...new Set(inGroup.filter(p => p.alone).map(p => p.owner))];
        owners.forEach((o, n) => docs.push({ ...base, id: `${g.key}#${n + 2}`, separate: true, items: inGroup.filter(p => p.alone && p.owner === o).map(p => p.item) }));
    }
    return docs;
}
