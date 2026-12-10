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

// Conselhos exigidos pelos papéis escolhidos (sem repetir: enfermeiro e técnico usam o mesmo COREN).
function conselhosExigidos(papeis) {
    return [...new Set(papeis.map((p) => CONSELHO_DO_PAPEL[p]).filter(Boolean))];
}

// `entrada` = lista [{conselho, numero, uf}] (ou o objeto único antigo). Devolve um registro por conselho exigido.
function normalizarRegistros(papeis, entrada) {
    const lista = Array.isArray(entrada) ? entrada : (entrada && typeof entrada === 'object' ? [entrada] : []);
    const registros = [];
    for (const conselho of conselhosExigidos(papeis)) {
        const r = lista.find((x) => so(x && x.conselho).toUpperCase() === conselho);
        if (!r) return { ok: false, erro: `Informe o registro do ${conselho}.` };
        const numero = so(r.numero).replace(/\D/g, '');
        const uf = so(r.uf).toUpperCase();
        if (!numero || numero.length > 10) return { ok: false, erro: `Número do ${conselho} inválido.` };
        if (!UFS.includes(uf)) return { ok: false, erro: `UF do ${conselho} inválida.` };
        registros.push({ conselho, numero, uf });
    }
    return { ok: true, registros };
}

function normalizarProcedimentos(papeis, lista) {
    if (lista == null) return { ok: true, procedimentos: [] };
    if (!Array.isArray(lista)) return { ok: false, erro: 'Procedimentos devem ser uma lista.' };
    const pode = papeis.some((p) => PAPEIS_COM_PROCEDIMENTO.includes(p));
    if (!pode && lista.length) return { ok: false, erro: 'Nenhum dos papéis escolhidos registra procedimentos.' };
    const unicos = [...new Set(lista.map(so))];
    const fora = unicos.filter((p) => !PROCEDIMENTOS.includes(p));
    if (fora.length) return { ok: false, erro: `Procedimento desconhecido: ${fora[0]}.` };
    return { ok: true, procedimentos: unicos };
}

// Valida e normaliza os dados de um vínculo. Um membro pode ter VÁRIOS papéis (`papeis`); cada conselho exigido
// (CRM, CRO, COREN) pede um registro em `registros`. Devolve { ok, membro } ou { ok:false, erro }.
const semAcentoEsp = (t) => so(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
/** Aceita lista ou texto separado por vírgula/;/linha. Sem repetição (ignora acento e maiúscula), até 10, cada uma até 60 letras. */
function normalizarEspecialidades(entrada) {
    const bruto = Array.isArray(entrada) ? entrada : String(entrada == null ? '' : entrada).split(/[,;\n]/);
    const vistos = new Set(), lista = [];
    for (const e of bruto.map(so).filter(Boolean)) {
        const k = semAcentoEsp(e);
        if (!vistos.has(k)) { vistos.add(k); lista.push(e.slice(0, 60)); }
    }
    if (lista.length > 10) return { ok: false, erro: 'No máximo 10 especialidades por pessoa.' };
    return { ok: true, lista };
}

function validarMembro(d) {
    const entrada = Array.isArray(d && d.papeis) ? d.papeis : (d && d.papel ? [d.papel] : []);
    const papeis = PAPEIS.filter((p) => entrada.map(so).includes(p));   // ordem fixa, sem repetição
    if (!papeis.length || entrada.map(so).some((p) => !PAPEIS.includes(p))) return { ok: false, erro: 'Papel inválido.' };
    const reg = normalizarRegistros(papeis, d.registros != null ? d.registros : d.registro);
    if (!reg.ok) return reg;
    const proc = normalizarProcedimentos(papeis, d.procedimentosHabilitados);
    if (!proc.ok) return proc;
    const membro = { papeis, ativo: d.ativo !== false, registros: reg.registros, registro: null, procedimentosHabilitados: proc.procedimentos };
    // Especialidades (a marcação escolhe a especialidade e depois o profissional). Lista; `especialidade` = a primeira (compatibilidade).
    const esps = normalizarEspecialidades(d.especialidades != null ? d.especialidades : d.especialidade);
    if (!esps.ok) return esps;
    membro.especialidades = esps.lista;
    membro.especialidade = esps.lista[0] || '';
    // Duração padrão dos atendimentos deste profissional (opcional, 5 a 480 min). Vazio = vale a da clínica.
    const dur = d.duracaoMin === '' || d.duracaoMin == null ? null : Number(d.duracaoMin);
    if (dur != null && (!Number.isInteger(dur) || dur < 5 || dur > 480)) return { ok: false, erro: 'A duração padrão deve ficar entre 5 e 480 minutos.' };
    membro.duracaoMin = dur;
    // Salas em que a pessoa atende (vínculo usado na fila do "Atendimento"). Lista de ids de salas; vazio = só os próprios pacientes.
    const entradaSalas = Array.isArray(d.salasIds) ? d.salasIds.map(so) : [];
    if (entradaSalas.some((id) => !/^[A-Za-z0-9_-]{1,40}$/.test(id))) return { ok: false, erro: 'Sala inválida.' };
    const salasIds = [...new Set(entradaSalas)];
    if (salasIds.length > 30) return { ok: false, erro: 'Vincule no máximo 30 salas.' };
    membro.salasIds = salasIds;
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

module.exports = { normalizarEspecialidades, PAPEIS, PROCEDIMENTOS, CONSELHO_DO_PAPEL, PAPEIS_COM_PROCEDIMENTO, validarMembro, deixariaSemAdmin, podeRegistrarProcedimento, conselhosExigidos };
