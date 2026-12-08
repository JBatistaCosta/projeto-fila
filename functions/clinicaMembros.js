'use strict';
// Lógica pura dos membros da clínica particular (etapa 1). Ver docs/clinica-particular-plano.md.
// Regras normativas (registro em conselho, quem pode executar o quê) são "a conferir".

const PAPEIS = ['admin', 'medico', 'odonto', 'enfermeiro', 'tecnico_enf', 'atendente'];
const CONSELHO_DO_PAPEL = { medico: 'CRM', odonto: 'CRO', enfermeiro: 'COREN', tecnico_enf: 'COREN' };
const PAPEIS_COM_PROCEDIMENTO = ['enfermeiro', 'tecnico_enf', 'medico', 'odonto'];
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

// Catálogo inicial de procedimentos (o admin pode habilitar por profissional). Lista editável depois.
const PROCEDIMENTOS = [
    'ecg', 'coleta_sangue', 'aplicacao_medicacao_im', 'aplicacao_medicacao_ev', 'aplicacao_medicacao_sc',
    'curativo', 'sutura', 'retirada_pontos', 'nebulizacao', 'glicemia_capilar', 'sinais_vitais',
    'teste_rapido', 'inalacao', 'lavagem_otologica', 'infiltracao',
];

const so = (v) => String(v == null ? '' : v).trim();

function normalizarRegistro(papel, reg) {
    const esperado = CONSELHO_DO_PAPEL[papel];
    if (!esperado) return { ok: true, registro: null };
    const r = reg || {};
    const conselho = so(r.conselho).toUpperCase();
    const numero = so(r.numero).replace(/\D/g, '');
    const uf = so(r.uf).toUpperCase();
    if (conselho !== esperado) return { ok: false, erro: `Registro deve ser do ${esperado}.` };
    if (!numero || numero.length > 10) return { ok: false, erro: 'Número do registro inválido.' };
    if (!UFS.includes(uf)) return { ok: false, erro: 'UF do registro inválida.' };
    return { ok: true, registro: { conselho, numero, uf } };
}

function normalizarProcedimentos(papel, lista) {
    if (lista == null) return { ok: true, procedimentos: [] };
    if (!Array.isArray(lista)) return { ok: false, erro: 'Procedimentos devem ser uma lista.' };
    if (!PAPEIS_COM_PROCEDIMENTO.includes(papel) && lista.length) return { ok: false, erro: 'Este papel não registra procedimentos.' };
    const unicos = [...new Set(lista.map(so))];
    const fora = unicos.filter((p) => !PROCEDIMENTOS.includes(p));
    if (fora.length) return { ok: false, erro: `Procedimento desconhecido: ${fora[0]}.` };
    return { ok: true, procedimentos: unicos };
}

// Valida e normaliza os dados de um vínculo. Um membro tem `papeis` (lista): 'admin' pode vir junto de UM papel clínico
// (ex.: dono da clínica que também é médico). Devolve { ok, membro } ou { ok:false, erro }.
function validarMembro(d) {
    const entrada = Array.isArray(d && d.papeis) ? d.papeis : (d && d.papel ? [d.papel] : []);
    const papeis = [...new Set(entrada.map(so))];
    if (!papeis.length || papeis.some((p) => !PAPEIS.includes(p))) return { ok: false, erro: 'Papel inválido.' };
    const outros = papeis.filter((p) => p !== 'admin');
    if (outros.length > 1) return { ok: false, erro: 'Use no máximo um papel além de admin.' };
    const papel = outros[0] || 'admin';
    const reg = normalizarRegistro(papel, d.registro);
    if (!reg.ok) return reg;
    const proc = normalizarProcedimentos(papel, d.procedimentosHabilitados);
    if (!proc.ok) return proc;
    const membro = { papeis, ativo: d.ativo !== false, registro: reg.registro, procedimentosHabilitados: proc.procedimentos };
    const esp = so(d.especialidade);
    if (esp) membro.especialidade = esp.slice(0, 80);
    return { ok: true, membro };
}

// Não deixa a clínica sem nenhum admin ativo. `membros` = [{uid, papeis, ativo}] atuais.
function deixariaSemAdmin(membros, uid, novo) {
    const depois = membros.map((m) => (m.uid === uid ? { ...m, ...novo } : m));
    return !depois.some((m) => (m.papeis || []).includes('admin') && m.ativo !== false);
}

// Pode o membro registrar este procedimento? (habilitação marcada pelo admin; médico/odonto não precisam de lista vazia = nada)
function podeRegistrarProcedimento(membro, procedimento) {
    if (!membro || membro.ativo === false) return false;
    return (membro.procedimentosHabilitados || []).includes(procedimento);
}

module.exports = { PAPEIS, PROCEDIMENTOS, CONSELHO_DO_PAPEL, validarMembro, deixariaSemAdmin, podeRegistrarProcedimento, normalizarRegistro };
