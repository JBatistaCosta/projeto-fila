'use strict';
// Dados clínicos do paciente da clínica (etapa 3b): alergias e medidas. Ver docs/clinica-particular-plano.md, seção 18.
// Só saem e entram por Function (regras negam o cliente), e cada leitura/gravação vira linha do log de acessos.

const PAPEIS_LEITURA = ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'];
const PAPEIS_ESCRITA = ['medico', 'odonto', 'enfermeiro'];
const SITUACOES = ['ativa', 'latente', 'resolvida'];
const MAX_ALERGIAS = 50, MAX_MEDIDAS = 300;

const texto = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const dataISO = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(v)) ? String(v) : '');
const numero = (v, min, max) => {
    if (v === '' || v == null) return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : NaN;
};

const podeLer = (papeis = []) => papeis.some((p) => PAPEIS_LEITURA.includes(p));
const podeEscrever = (papeis = []) => papeis.some((p) => PAPEIS_ESCRITA.includes(p));

/** Normaliza e valida. Devolve { dados, erros }. Nada é gravado com erro. */
function validarClinico(entrada = {}) {
    const erros = [];
    const alergias = (Array.isArray(entrada.alergias) ? entrada.alergias : []).map((a) => ({
        substancia: texto(a?.substancia, 80), situacao: SITUACOES.includes(a?.situacao) ? a.situacao : 'ativa', desde: dataISO(a?.desde),
    })).filter((a) => a.substancia);
    if ((entrada.alergias || []).length > MAX_ALERGIAS) erros.push(`No máximo ${MAX_ALERGIAS} alergias.`);
    const medidas = (Array.isArray(entrada.medidas) ? entrada.medidas : []).map((m) => ({
        data: dataISO(m?.data), pesoKg: numero(m?.pesoKg, 0.2, 500), alturaCm: numero(m?.alturaCm, 20, 260),
    }));
    for (const m of medidas) {
        if (!m.data) { erros.push('Toda medida precisa de uma data válida.'); break; }
        if (Number.isNaN(m.pesoKg) || Number.isNaN(m.alturaCm)) { erros.push('Peso (0,2 a 500 kg) ou altura (20 a 260 cm) fora do possível.'); break; }
        if (m.pesoKg == null && m.alturaCm == null) { erros.push('Cada medida precisa de peso ou altura.'); break; }
    }
    if (medidas.length > MAX_MEDIDAS) erros.push(`No máximo ${MAX_MEDIDAS} medidas.`);
    medidas.sort((a, b) => (a.data < b.data ? 1 : -1));   // mais recente primeiro
    return { dados: { alergias: alergias.slice(0, MAX_ALERGIAS), medidas: medidas.slice(0, MAX_MEDIDAS) }, erros };
}

/** O aviso que a recepção pode ver: há alergia ativa ou latente? (sem dizer a qual substância) */
const temAlergia = (alergias = []) => alergias.some((a) => a.situacao !== 'resolvida');

module.exports = { PAPEIS_LEITURA, PAPEIS_ESCRITA, SITUACOES, podeLer, podeEscrever, validarClinico, temAlergia };
