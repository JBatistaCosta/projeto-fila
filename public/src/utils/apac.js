// Laudo para Solicitação/Autorização de Procedimento Ambulatorial (APAC), folha 1 do formulário do SUS.
// Aqui só a lógica (sem tela): escolher procedimentos, separar CID, montar os dados do laudo.

import { textoContraste } from './nomeExame.js';

export const MAX_SECUNDARIOS = 5;   // o formulário tem 1 procedimento principal e 5 secundários
export const RACAS_COR = ['', 'Branca', 'Preta', 'Parda', 'Amarela', 'Indígena'];

export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** Código SIGTAP válido (10 dígitos), com zeros à esquerda se vier mais curto. */
export function codigoSigtap(v) {
    const d = soDigitos(v);
    return d && d.length <= 10 ? d.padStart(10, '0') : '';
}

/** CIDs de um texto livre ("J18.9 - Pneumonia, R91 - Achados…"): lista de { code, name }. */
export function listarCids(texto = '') {
    const out = [];
    for (const parte of String(texto || '').split(/[;,](?=\s*[A-Za-z]\d{2})/)) {
        const m = parte.match(/\b([A-Za-z]\d{2})(?:\.?(\d{1,2}))?\b/);
        if (!m) continue;
        const code = (m[1] + (m[2] ? '.' + m[2] : '')).toUpperCase();
        const nome = parte.slice(parte.indexOf(m[0]) + m[0].length).replace(/^[\s\-–—:]+/, '').trim();
        out.push({ code, name: nome });
    }
    return out;
}

/**
 * Procedimentos do laudo a partir dos exames do pedido: só os que têm código SUS (SIGTAP).
 * Principal = o primeiro (ou o escolhido); até 5 secundários; o que não cabe ou não tem código é devolvido à parte.
 */
export function escolherProcedimentos(exames = [], { principalTuss = '' } = {}) {
    const comCodigo = [];
    const semCodigo = [];
    for (const e of exames || []) {
        const cod = codigoSigtap(e?.sus);
        if (cod) {
            const contraste = textoContraste(e).toUpperCase();   // TC/RM: o nome do SIGTAP não diz se é com ou sem contraste
            const nome = txt(e.susNome || e.bodyPart || e.name) + (contraste ? ` - ${contraste}` : '');
            const igual = comCodigo.find((p) => p.codigo === cod && p.nome === nome);   // mesmo código e mesmo contraste (ex.: crânio e órbitas): um procedimento só, com a quantidade somada
            if (igual) igual.qtde += 1; else comCodigo.push({ codigo: cod, nome, tuss: txt(e.tuss), qtde: 1 });
        }
        else semCodigo.push(e);
    }
    let i = principalTuss ? comCodigo.findIndex((p) => p.tuss === principalTuss) : 0;
    if (i < 0) i = 0;
    const principal = comCodigo[i] || null;
    const resto = comCodigo.filter((_, k) => k !== i);
    return { principal, secundarios: resto.slice(0, MAX_SECUNDARIOS), excedentes: resto.slice(MAX_SECUNDARIOS), semCodigo };
}

/** Dados prontos para imprimir. `extras` vêm da janela de conferência; tudo é texto simples. */
export function montarApac({ paciente = {}, solicitante = {}, estabelecimento = {}, procedimentos = {}, cid = '', diagnostico = '', observacoes = '', extras = {} } = {}) {
    const cids = listarCids(cid);
    const p = procedimentos;
    return {
        estabelecimento: { nome: txt(estabelecimento.nome), cnes: soDigitos(estabelecimento.cnes).slice(0, 7), ...(estabelecimento.cidade ? { cidade: txt(estabelecimento.cidade), uf: txt(estabelecimento.uf) } : {}) },
        paciente: {
            nome: txt(paciente.nome), prontuario: txt(extras.prontuario), cns: soDigitos(paciente.cns).slice(0, 15),
            nascimento: txt(paciente.nascimento), sexo: /^m/i.test(paciente.sexo || '') ? 'M' : /^f/i.test(paciente.sexo || '') ? 'F' : '',
            raca: RACAS_COR.includes(extras.raca) ? extras.raca : '', mae: txt(paciente.mae), telefone: txt(extras.telefone ?? paciente.telefone),
            responsavel: txt(extras.responsavel), telefoneResp: txt(extras.telefoneResp), endereco: txt(extras.endereco ?? paciente.endereco),
            municipio: txt(extras.municipio), ibge: soDigitos(extras.ibge).slice(0, 7), uf: txt(extras.uf).toUpperCase().slice(0, 2), cep: soDigitos(extras.cep).slice(0, 8),
        },
        principal: p.principal ? { codigo: p.principal.codigo, nome: p.principal.nome, qtde: Math.max(1, Number(p.principal.qtde) || 1) } : null,
        secundarios: (p.secundarios || []).slice(0, MAX_SECUNDARIOS).map((s) => ({ codigo: s.codigo, nome: s.nome, qtde: Math.max(1, Number(s.qtde) || 1) })),
        diagnostico: txt(diagnostico || cids[0]?.name),
        cidPrincipal: txt(extras.cidPrincipal ?? cids[0]?.code), cidSecundario: txt(extras.cidSecundario ?? cids[1]?.code), cidAssociadas: txt(extras.cidAssociadas),
        observacoes: String(observacoes || '').trim(),
        solicitante: { nome: txt(solicitante.nome), data: txt(solicitante.data), documento: solicitante.documento === 'CNS' ? 'CNS' : 'CPF', numero: soDigitos(solicitante.numero), conselho: txt(solicitante.conselho), carimbo: solicitante.carimbo === true },
    };
}
