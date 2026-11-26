// Índice de busca dos pacientes do médico (campo `buscaChaves` de cada paciente em user_profiles/{uid}/pacientes).
// Permite achar nomes parecidos SEM ler todos os pacientes: o servidor devolve só os candidatos
// (consulta array-contains-any) e a classificação fina continua no navegador (buscarPacientes).
// Chaves: p:<3 primeiras letras de cada palavra do nome e do nome da mãe>, n:<chave fonética da palavra>,
// d:<janela de 6 dígitos de CPF/CNS/telefone/passaporte>, b:<nascimento AAAA-MM-DD>.
// Limite aceito: erro de digitação nas 3 primeiras letras do nome só é achado se o som for igual (n:).
import { phoneticKey, prefixKeys } from './medFuzzy.js';

export const VERSAO_INDICE = 2;   // 2: telefone do contato/responsável também entra no índice
export const MAX_CANDIDATOS = 200;

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');
const palavras = (s) => semAcento(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);

function janelas(valor, tam = 6) {
    const d = digitos(valor);
    const out = [];
    for (let i = 0; i + tam <= d.length; i++) out.push('d:' + d.slice(i, i + tam));
    return out;
}

/** Chaves guardadas no paciente (sem repetição). */
export function chavesIndice(p = {}) {
    const ch = new Set();
    for (const w of [...palavras(p.name), ...palavras(p.nomeMae)]) {
        ch.add('p:' + w.slice(0, 3));
        if (w.length >= 3) ch.add('n:' + phoneticKey(w));
    }
    for (const campo of [p.cpf, p.cns, p.telefone, p.contatoTelefone, p.passaporte]) janelas(campo).forEach((k) => ch.add(k));
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(p.birthdate || ''))) ch.add('b:' + p.birthdate);
    return [...ch];
}

/**
 * Chaves a consultar para um termo de busca (no máximo 30, limite do Firestore).
 * Número: uma janela de 6 dígitos; data: o nascimento; nome: a palavra mais longa (prefixo e som).
 */
export function chavesConsulta(termo = '', nascimento = '') {
    const t = String(termo ?? '').trim();
    if (nascimento) return ['b:' + nascimento];
    const letras = (semAcento(t).match(/[a-z]/g) || []).length;
    const d = digitos(t);
    if (d.length >= 6 && letras < 3) return ['d:' + d.slice(0, 6)];
    const ws = palavras(t).filter((w) => w.length >= 3).sort((a, b) => b.length - a.length);
    if (!ws.length) return [];
    const w = ws[0];
    return [...new Set([...prefixKeys(w, 3).map((k) => 'p:' + k), 'n:' + phoneticKey(w)])].slice(0, 30);
}
