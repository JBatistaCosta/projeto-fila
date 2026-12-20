// Modelos pessoais de laudo de ultrassonografia (aba "Laudos US" › "Meus modelos").
// O médico copia um exame pronto e edita as frases (normal, achados, impressões), acrescenta ou tira órgãos e opções.
// Medidas e cálculos do exame original são preservados (não editáveis aqui). Sem Firebase, para ter teste (modelosLaudoUs.test.mjs).
import { CALCULOS, CALCULOS_BRUTOS, temLesoes } from './laudoUs.js';
import { CENTIS } from '../data/centisIntergrowth.js';
import { CLASSIFICACOES } from './classificacaoUs.js';
import { modalidadeDe, MODALIDADE_PADRAO, especialidadeDe } from '../data/modalidadesLaudo.js';

export const LIM = { titulo: 120, orgaos: 30, opcoes: 20, nome: 80, normal: 400, rotulo: 80, achado: 400, impressao: 200, grupo: 30, medidas: 12, ajuda: 300 };
export const FORMATO_JSON = 'laudo-us-modelo';
const ID = /^[a-z0-9_]{1,40}$/;
const t = (x, max) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function idUnico(preferido, usados, prefixo, i) {
    let id = ID.test(preferido || '') ? preferido : `${prefixo}${i + 1}`;
    while (usados.has(id)) id += '_';
    usados.add(id);
    return id;
}

/** Limpa um modelo vindo da tela, do banco ou de um arquivo: limites, ids únicos, medidas/cálculos válidos. */
export function normalizarModeloPessoal(m = {}) {
    const usadosO = new Set();
    const orgaos = (Array.isArray(m.orgaos) ? m.orgaos : []).slice(0, LIM.orgaos).map((o, i) => {
        const usadosOp = new Set();
        const medidas = (Array.isArray(o.medidas) ? o.medidas : []).slice(0, LIM.medidas)
            .filter((x) => x && ID.test(x.id || '') && t(x.rotulo, LIM.nome))
            .map((x) => ({ id: x.id, rotulo: t(x.rotulo, LIM.nome), unid: t(x.unid, 10), dec: !!x.dec, ...(x.data ? { data: true } : {}), ...(x.int ? { int: true } : {}), ...(x.semTexto ? { semTexto: true } : {}), ...(x.casas ? { casas: true } : {}) }));
        const ids = new Set(medidas.map((x) => x.id));
        const calculos = (Array.isArray(o.calculos) ? o.calculos : [])
            .filter((c) => c && ID.test(c.id || '') && (CALCULOS[c.tipo] || CALCULOS_BRUTOS[c.tipo]) && (c.tipo !== 'centil' || CENTIS[c.param]) && Array.isArray(c.de) && c.de.length && c.de.every((d) => ids.has(d)))
            .map((c) => ({ id: c.id, rotulo: t(c.rotulo, LIM.nome), unid: t(c.unid, 10), tipo: c.tipo, de: c.de.map(String), ...(c.tipo === 'centil' ? { param: c.param } : {}), ...(Number(c.fator) > 0 && Number(c.fator) < (c.tipo === 'centil' ? 100 : 2) ? { fator: Number(c.fator) } : {}) }));
        const opcoes = (Array.isArray(o.opcoes) ? o.opcoes : []).slice(0, LIM.opcoes).map((op, j) => ({
            id: idUnico(op.id, usadosOp, 'op', j), rotulo: t(op.rotulo, LIM.rotulo), achado: t(op.achado, LIM.achado), impressao: t(op.impressao, LIM.impressao),
            ...(t(op.grupo, LIM.grupo) ? { grupo: t(op.grupo, LIM.grupo).toLowerCase().replace(/[^a-z0-9_]/g, '_') } : {}),
        }));
        return { id: idUnico(o.id, usadosO, 'o', i), nome: t(o.nome, LIM.nome), normal: t(o.normal, LIM.normal), ...(temLesoes(o) ? { lesoes: true } : {}), ...(o.lexico === 'birads' ? { lexico: 'birads' } : {}), ...(['datacao', 'biometria'].includes(o.fraseModelo) ? { fraseModelo: o.fraseModelo } : {}), ...(t(o.ajuda, LIM.ajuda) ? { ajuda: t(o.ajuda, LIM.ajuda) } : {}), ...(medidas.length ? { medidas } : {}), ...(calculos.length ? { calculos } : {}), opcoes };
    });
    return {
        titulo: t(m.titulo, LIM.titulo), grupo: 'proprio', status: 'proprio', modalidade: modalidadeDe(m), especialidade: especialidadeDe(m),
        baseId: ID.test(m.baseId || '') || /^[a-z0-9-]{1,60}$/.test(m.baseId || '') ? m.baseId : '',
        orgaos,
        ...(Array.isArray(m.classificacoes) ? { classificacoes: m.classificacoes.filter((c) => CLASSIFICACOES[c]) } : {}),
        referencias: (Array.isArray(m.referencias) ? m.referencias : []).slice(0, 10).map(String),
    };
}

/** Erros que impedem salvar. */
export function validarModeloPessoal(m) {
    const erros = [];
    if (!m.titulo) erros.push('Dê um título ao modelo.');
    if (!m.orgaos.length) erros.push('Inclua ao menos uma estrutura.');
    m.orgaos.forEach((o, i) => {
        const nome = o.nome || `estrutura ${i + 1}`;
        if (!o.nome) erros.push(`Estrutura ${i + 1}: falta o nome.`);
        if (!o.normal) erros.push(`${nome}: escreva a frase de "normal".`);
        o.opcoes.forEach((op, j) => {
            if (!op.rotulo) erros.push(`${nome}, opção ${j + 1}: falta o nome da opção.`);
            if (!op.achado) erros.push(`${nome}, opção ${j + 1}: falta a frase do achado.`);
        });
    });
    return erros;
}

/** Cópia editável de um modelo pronto (ou de outro pessoal). */
export function copiaPessoal(modelo) {
    const c = normalizarModeloPessoal({ ...JSON.parse(JSON.stringify(modelo)), baseId: modelo.baseId || modelo.id });
    c.titulo = t(`${modelo.titulo} (cópia)`, LIM.titulo);
    return c;
}

export const modeloVazioPessoal = (modalidade = MODALIDADE_PADRAO) => ({ titulo: '', grupo: 'proprio', status: 'proprio', modalidade: modalidadeDe({ modalidade }), especialidade: 'outra', baseId: '', orgaos: [{ id: 'o1', nome: '', normal: '', opcoes: [] }], referencias: [] });

/** Arquivo de exportação (texto JSON). */
export function exportarModelo(modelo) {
    const { titulo, baseId, orgaos, referencias, modalidade, especialidade } = normalizarModeloPessoal(modelo);
    return JSON.stringify({ formato: FORMATO_JSON, versao: 1, modelo: { titulo, modalidade, especialidade, baseId, orgaos, referencias } }, null, 2);
}

/** Lê um arquivo de modelo: { modelo, erros } (modelo só quando passa em tudo). */
export function lerModeloJson(texto) {
    let j;
    try { j = JSON.parse(String(texto)); } catch { return { modelo: null, erros: ['O arquivo não é um JSON válido.'] }; }
    if (!j || j.formato !== FORMATO_JSON || !j.modelo) return { modelo: null, erros: ['Este arquivo não é um modelo de laudo de exame.'] };
    const modelo = normalizarModeloPessoal(j.modelo);
    const erros = validarModeloPessoal(modelo);
    return { modelo: erros.length ? null : modelo, erros };
}

export const nomeArquivoModelo = (m) => `laudo-us-${t(m.titulo, 40).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modelo'}.json`;
