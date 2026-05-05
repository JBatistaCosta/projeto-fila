// src/services/pharmacyControlledService.js
// Controlados Lista 344/98 — movimentos, saldo e geração de XML SNGPC.

import { db } from '../config/firebase.js';
import {
    collection, doc, getDoc, getDocs, addDoc, updateDoc,
    query, where, orderBy, limit, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ── Tipos aceitos ──────────────────────────────────────────────────────────────
// type: 'entrada' | 'saida' | 'perda' | 'devolucao' | 'saldo_inicial'

// ── Registro de Movimento ─────────────────────────────────────────────────────

/**
 * Registra um movimento de controlado (entrada, saída, perda, devolução).
 *
 * @param {string} institutionId
 * @param {Object} movement
 * @param {string} movement.type              'entrada'|'saida'|'perda'|'devolucao'|'saldo_inicial'
 * @param {string} movement.substanceName     Nome da substância
 * @param {string} movement.lista_344         'A1','A2','A3','B1','B2','C1'...'C5'
 * @param {number} movement.quantity          Quantidade (unidades)
 * @param {string} [movement.lot]             Número do lote
 * @param {string} [movement.prescriptionId]  ID/número da prescrição (saída)
 * @param {string} [movement.receitaNumber]   Número da receita controlada
 * @param {string} [movement.patientId]
 * @param {string} [movement.patientName]
 * @param {string} [movement.patientCpf]
 * @param {string} [movement.doctorId]
 * @param {string} [movement.doctorCrm]
 * @param {string} [movement.pharmacistId]
 * @param {string} [movement.pharmacistCrf]
 * @param {string} [movement.notes]
 * @returns {Promise<string>} ID do documento criado
 */
export async function addControlledMovement(institutionId, movement) {
    if (!institutionId) throw new Error('institutionId obrigatório.');
    if (!movement.substanceName) throw new Error('Nome da substância obrigatório.');
    if (!movement.lista_344)     throw new Error('Lista 344 obrigatória.');
    if (!movement.quantity || movement.quantity <= 0) throw new Error('Quantidade inválida.');

    const ref = await addDoc(
        collection(db, 'institutions', institutionId, 'controlled_movements'),
        {
            type:           movement.type || 'entrada',
            substanceName:  movement.substanceName,
            lista_344:      movement.lista_344,
            quantity:       Number(movement.quantity),
            lot:            movement.lot             || null,
            prescriptionId: movement.prescriptionId  || null,
            receitaNumber:  movement.receitaNumber   || null,
            patientId:      movement.patientId       || null,
            patientName:    movement.patientName     || null,
            patientCpf:     movement.patientCpf      || null,
            doctorId:       movement.doctorId        || null,
            doctorCrm:      movement.doctorCrm       || null,
            pharmacistId:   movement.pharmacistId    || null,
            pharmacistCrf:  movement.pharmacistCrf   || null,
            notes:          movement.notes           || null,
            createdAt:      serverTimestamp(),
            institutionId,
        }
    );
    return ref.id;
}

// ── Busca de Movimentos ───────────────────────────────────────────────────────

/**
 * Retorna todos os movimentos de uma substância/lista para um período.
 *
 * @param {string}  institutionId
 * @param {Object}  filters
 * @param {string}  [filters.substanceName]   Filtra por nome (substring, client-side)
 * @param {string}  [filters.lista_344]        Filtra por lista ('A1', 'B1'…)
 * @param {string}  [filters.yearMonth]        Formato 'YYYY-MM' — filtra por mês
 * @returns {Promise<Array>}
 */
export async function fetchControlledMovements(institutionId, filters = {}) {
    if (!institutionId) return [];

    let q = query(
        collection(db, 'institutions', institutionId, 'controlled_movements'),
        orderBy('createdAt', 'asc')
    );

    if (filters.lista_344) {
        q = query(
            collection(db, 'institutions', institutionId, 'controlled_movements'),
            where('lista_344', '==', filters.lista_344),
            orderBy('createdAt', 'asc')
        );
    }

    const snap = await getDocs(q);
    let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Filtros client-side
    if (filters.substanceName) {
        const term = filters.substanceName.toLowerCase();
        docs = docs.filter(d => (d.substanceName || '').toLowerCase().includes(term));
    }
    if (filters.yearMonth) {
        // createdAt pode ser Timestamp Firestore ou string
        docs = docs.filter(d => {
            const ts = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(d.createdAt || 0);
            const ym = `${ts.getFullYear()}-${String(ts.getMonth() + 1).padStart(2, '0')}`;
            return ym === filters.yearMonth;
        });
    }

    return docs;
}

// ── Saldo por Substância ──────────────────────────────────────────────────────

/**
 * Calcula o saldo corrente de cada substância a partir de todos os movimentos.
 *
 * @param {Array} movements  Resultado de fetchControlledMovements (sem filtro de mês)
 * @returns {Map<string, number>}  substanceName → saldo
 */
export function calcBalanceMap(movements) {
    const balMap = new Map();
    for (const m of movements) {
        const key = m.substanceName;
        const cur = balMap.get(key) || 0;
        const isEntry = m.type === 'entrada' || m.type === 'saldo_inicial' || m.type === 'devolucao';
        balMap.set(key, isEntry ? cur + m.quantity : cur - m.quantity);
    }
    return balMap;
}

/**
 * Anexa saldo_acumulado a cada movimento (para exibir livro com coluna de saldo).
 * @param {Array} movements  Lista ordenada por data ASC
 * @returns {Array}  Mesma lista com campo saldo_acumulado adicionado
 */
export function attachRunningBalance(movements) {
    const running = new Map();
    return movements.map(m => {
        const key = m.substanceName;
        const cur = running.get(key) || 0;
        const isEntry = m.type === 'entrada' || m.type === 'saldo_inicial' || m.type === 'devolucao';
        const next = isEntry ? cur + m.quantity : cur - m.quantity;
        running.set(key, next);
        return { ...m, saldo_acumulado: next };
    });
}

// ── SNGPC — Geração de XML ANVISA ─────────────────────────────────────────────

/**
 * Gera o XML SNGPC mensal conforme layout simplificado ANVISA.
 * (Schema completo exige ICP-Brasil — aqui geramos o balanço exportável.)
 *
 * @param {string} institutionId
 * @param {string} yearMonth       Formato 'YYYY-MM'
 * @param {Object} institutionData { cnpj, razaoSocial, cnes }
 * @returns {Promise<string>}  String XML
 */
export async function generateSngpcXml(institutionId, yearMonth, institutionData = {}) {
    const movements = await fetchControlledMovements(institutionId, { yearMonth });

    // Agrupar por substância
    const grouped = new Map();
    for (const m of movements) {
        if (!grouped.has(m.substanceName)) {
            grouped.set(m.substanceName, { lista: m.lista_344, entradas: [], saidas: [] });
        }
        const g = grouped.get(m.substanceName);
        const isEntry = m.type === 'entrada' || m.type === 'saldo_inicial' || m.type === 'devolucao';
        if (isEntry) g.entradas.push(m);
        else         g.saidas.push(m);
    }

    // Buscar saldo anterior (todos os movimentos até o início do mês)
    const allMovements = await fetchControlledMovements(institutionId, {});
    const [year, month] = yearMonth.split('-').map(Number);
    const startOfMonth = new Date(year, month - 1, 1);
    const prevMovements = allMovements.filter(m => {
        const ts = m.createdAt?.toDate ? m.createdAt.toDate() : new Date(m.createdAt || 0);
        return ts < startOfMonth;
    });
    const prevBalance = calcBalanceMap(prevMovements);

    const [y, mo] = yearMonth.split('-');
    const cnpj       = institutionData.cnpj       || '00000000000000';
    const razao       = institutionData.razaoSocial || 'Não informado';
    const cnes        = institutionData.cnes        || '0000000';
    const generatedAt = new Date().toISOString();

    let substanciasXml = '';
    for (const [name, g] of grouped.entries()) {
        const saldoInicial = prevBalance.get(name) || 0;
        const totalEntradas = g.entradas.reduce((a, m) => a + m.quantity, 0);
        const totalSaidas   = g.saidas.reduce((a, m) => a + m.quantity, 0);
        const saldoFinal    = saldoInicial + totalEntradas - totalSaidas;

        const movimentosXml = [
            ...g.entradas.map(m => `
        <Movimento>
          <Tipo>Entrada</Tipo>
          <Data>${_toDate(m.createdAt)}</Data>
          <Quantidade>${m.quantity}</Quantidade>
          <Lote>${m.lot || ''}</Lote>
          <Observacao>${_esc(m.notes || m.type)}</Observacao>
        </Movimento>`),
            ...g.saidas.map(m => `
        <Movimento>
          <Tipo>Saida</Tipo>
          <Data>${_toDate(m.createdAt)}</Data>
          <Quantidade>${m.quantity}</Quantidade>
          <NumeroReceita>${m.receitaNumber || ''}</NumeroReceita>
          <NomePaciente>${_esc(m.patientName || '')}</NomePaciente>
          <CPFPaciente>${m.patientCpf || ''}</CPFPaciente>
          <CRMMedico>${m.doctorCrm || ''}</CRMMedico>
          <Observacao>${_esc(m.notes || '')}</Observacao>
        </Movimento>`),
        ].join('');

        substanciasXml += `
    <Substancia>
      <Nome>${_esc(name)}</Nome>
      <Lista>${g.lista}</Lista>
      <SaldoInicial>${saldoInicial}</SaldoInicial>
      <TotalEntradas>${totalEntradas}</TotalEntradas>
      <TotalSaidas>${totalSaidas}</TotalSaidas>
      <SaldoFinal>${saldoFinal}</SaldoFinal>
      <Movimentos>${movimentosXml}
      </Movimentos>
    </Substancia>`;
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<BalancoSNGPC xmlns="http://www.anvisa.gov.br/sngpc/balanco/1.0" geradoEm="${generatedAt}">
  <Estabelecimento>
    <CNPJ>${cnpj}</CNPJ>
    <RazaoSocial>${_esc(razao)}</RazaoSocial>
    <CNES>${cnes}</CNES>
  </Estabelecimento>
  <Periodo>
    <Ano>${y}</Ano>
    <Mes>${mo}</Mes>
  </Periodo>
  <Substancias>${substanciasXml}
  </Substancias>
</BalancoSNGPC>`;
}

// ── SNGPC — Persistência do Balanço ──────────────────────────────────────────

export async function saveSngpcRecord(institutionId, yearMonth, { protocoloAnvisa } = {}) {
    const ref = doc(db, 'institutions', institutionId, 'sngpc_balances', yearMonth);
    await updateDoc(ref, { protocoloAnvisa: protocoloAnvisa || null, transmitidoEm: new Date().toISOString() })
        .catch(async () => {
            // Se não existe ainda, cria
            const { setDoc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
            await setDoc(ref, {
                yearMonth,
                geradoEm: new Date().toISOString(),
                protocoloAnvisa: protocoloAnvisa || null,
                transmitidoEm: null,
            });
        });
}

export async function fetchSngpcRecords(institutionId) {
    const snap = await getDocs(collection(db, 'institutions', institutionId, 'sngpc_balances'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── Helpers internos ──────────────────────────────────────────────────────────

function _esc(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function _toDate(ts) {
    if (!ts) return '';
    const d = ts?.toDate ? ts.toDate() : new Date(ts);
    return d.toISOString().split('T')[0];
}
