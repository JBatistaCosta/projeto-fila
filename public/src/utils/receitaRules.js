// src/utils/receitaRules.js
// Dados obrigatórios da receita conforme o medicamento (funções puras):
//  - CPF do paciente: obrigatório em receita de medicamento controlado (listas A, B, C da Portaria 344/98 e tarja preta);
//    não vale para antimicrobianos nem análogos de GLP-1 (RDC Anvisa 1.000/2025).
//  - Anabolizantes (lista C5): além disso, CPF do profissional prescritor e CID-10 do medicamento (campo `cid` de cada item).
// O sistema só confere o que foi digitado; as regras mudam por RDC da Anvisa (ver docs/modulo-receitas-medicas.md).

import { getListaCode, exigeReceitaEspecial } from './controlType.js';

export const onlyDigits = (s) => String(s ?? '').replace(/\D/g, '');

/** CPF válido (11 dígitos, dígitos verificadores corretos, não todos iguais). */
export function isValidCpf(cpf) {
    const d = onlyDigits(cpf);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (const len of [9, 10]) {
        let sum = 0;
        for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
        const dv = ((sum * 10) % 11) % 10;
        if (dv !== Number(d[len])) return false;
    }
    return true;
}

/** CID-10: letra + 2 dígitos, com subcategoria opcional (J45, J45.0, E66.9). Aceita minúsculas. */
export const isValidCid10 = (cid) => /^[A-Z]\d{2}(\.\d{1,2})?$/.test(String(cid ?? '').trim().toUpperCase());

export const isAnabolizante = (controlType) => getListaCode(controlType) === 'C5';

/** O medicamento é controlado a ponto de exigir o CPF do paciente? (listas A, B, C ou tarja preta) */
export const exigeCpfPaciente = (controlType) => exigeReceitaEspecial(controlType);

/**
 * Confere os dados obrigatórios da receita.
 * @param {{ items: object[], patientCpf?: string, prescriberCpf?: string, passaporte?: string, justificativaSemCpf?: string }} r   (o CID-10 é de cada item: `item.cid`)
 * @returns {{ ok: boolean, problems: string[], needs: { patientCpf: boolean, prescriberCpf: boolean, cid: boolean }, controlled: string[], anabolic: string[] }}
 */
export function checkReceitaRequirements({ items = [], patientCpf = '', prescriberCpf = '', passaporte = '', justificativaSemCpf = '' } = {}) {
    const meds = items.filter(i => !i.isObs && i.catalog?.control_type);
    const controlled = meds.filter(i => exigeCpfPaciente(i.catalog.control_type)).map(i => i.name);
    const anabolic = meds.filter(i => isAnabolizante(i.catalog.control_type)).map(i => i.name);
    const needs = { patientCpf: controlled.length > 0, prescriberCpf: anabolic.length > 0, cid: anabolic.length > 0 };
    const problems = [];

    if (needs.patientCpf) {
        if (onlyDigits(patientCpf)) {
            if (!isValidCpf(patientCpf)) problems.push('O CPF do paciente é inválido. Confira os números.');
        } else if (String(passaporte ?? '').trim()) {
            // estrangeiro: o passaporte substitui o CPF
        } else if (String(justificativaSemCpf ?? '').trim().length >= 5) {
            // sem documento: a justificativa da ausência fica registrada na receita
        } else {
            problems.push(`Informe o CPF do paciente (obrigatório para medicamento controlado: ${controlled.join(', ')}) ou, se não houver, o passaporte (estrangeiro) ou a justificativa da ausência do documento.`);
        }
    }
    if (needs.prescriberCpf) {
        if (!onlyDigits(prescriberCpf)) problems.push(`Cadastre o seu CPF em "Dados do profissional" (obrigatório para anabolizante: ${anabolic.join(', ')}).`);
        else if (!isValidCpf(prescriberCpf)) problems.push('O CPF do profissional é inválido. Confira em "Dados do profissional".');
    }
    for (const it of meds.filter(i => isAnabolizante(i.catalog.control_type))) {
        if (!String(it.cid ?? '').trim()) problems.push(`Informe o CID-10 de ${it.name} (obrigatório para anabolizante).`);
        else if (!isValidCid10(it.cid)) problems.push(`CID-10 inválido em ${it.name}. Use o formato J45 ou J45.0.`);
    }
    return { ok: problems.length === 0, problems, needs, controlled, anabolic };
}
