// src/services/clinicaService.js
// Leitura da clínica e da equipe (Firestore, só leitura) e chamadas às Functions que gravam
// (criarClinica, gerenciarMembroClinica). O cliente nunca escreve em clinicas/ (ver firestore.rules).
import { db, functions } from '../config/firebase.js';
import { doc, getDoc, getDocs, collection } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';

/** { superAdmin, clinicaId } do perfil do usuário. `clinicaId` é só um atalho: a leitura da clínica confere o vínculo. */
export async function carregarPerfilClinica(uid) {
    const s = await getDoc(doc(db, 'user_profiles', uid));
    const d = s.exists() ? s.data() : {};
    return { superAdmin: d.isSuperAdmin === true, clinicaId: d.clinicaId || '' };
}

/** Clínica + equipe, ou null se o usuário não for membro ativo (a regra nega a leitura). */
export async function carregarClinica(clinicaId, uid) {
    if (!clinicaId) return null;
    try {
        const [c, eu, todos] = await Promise.all([
            getDoc(doc(db, 'clinicas', clinicaId)),
            getDoc(doc(db, 'clinicas', clinicaId, 'membros', uid)),
            getDocs(collection(db, 'clinicas', clinicaId, 'membros')),
        ]);
        if (!c.exists()) return null;
        return { id: clinicaId, ...c.data(), membros: todos.docs.map((x) => ({ uid: x.id, ...x.data() })), eu: eu.exists() ? { uid, ...eu.data() } : null };
    } catch (e) {
        if (e && e.code === 'permission-denied') return null;
        throw e;
    }
}

const chamar = async (nome, dados) => (await httpsCallable(functions, nome)(dados)).data;
export const criarClinica = (dados) => chamar('criarClinica', dados);
export const gerenciarMembro = (dados) => chamar('gerenciarMembroClinica', dados);

// ── Salas (etapa 2): a regra do Firestore deixa só o admin gravar; ninguém apaga (desativa com ativa=false) ──
import { addDoc, setDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const salasRef = (clinicaId) => collection(db, 'clinicas', clinicaId, 'salas');

export async function listarSalas(clinicaId) {
    return (await getDocs(salasRef(clinicaId))).docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function criarSala(clinicaId, sala) {
    const r = await addDoc(salasRef(clinicaId), { ...sala, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
    return r.id;
}
export async function atualizarSala(clinicaId, id, sala) {
    await updateDoc(doc(db, 'clinicas', clinicaId, 'salas', id), { ...sala, atualizadoEm: serverTimestamp() });
}
export const alternarSala = (clinicaId, id, ativa) => atualizarSala(clinicaId, id, { ativa });

// ── Pacientes (etapa 3a): identificação e contato. Dado clínico (peso, alergias...) NÃO é gravado aqui (etapa 3b). ──
import { query, where, limit, orderBy } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { normalizarPaciente, nascimentoDoTermo, buscarPacientes, acharDuplicatas } from '../utils/pacientesMedico.js';
import { chavesIndice, chavesConsulta, MAX_CANDIDATOS } from '../utils/indiceBusca.js';

const pacientesRef = (clinicaId) => collection(db, 'clinicas', clinicaId, 'pacientes');
// Campos clínicos que o normalizador do módulo do médico também devolve: ficam de fora do cadastro da clínica.
const CAMPOS_CLINICOS = ['weight', 'pesoData', 'height', 'alturaData', 'medidas', 'allergies', 'dadosClinicos', 'usoContinuo'];

/** Só a identificação/contato, normalizada, pronta para gravar. */
export function identificacaoDoPaciente(dados) {
    const n = normalizarPaciente(dados);
    CAMPOS_CLINICOS.forEach((k) => delete n[k]);
    return n;
}

/** Candidatos pelo índice de busca (até 200) e depois o filtro/ordem do módulo do médico. */
export async function buscarPacientesClinica(clinicaId, termo, { arquivados = false, minLetras, minDigitos } = {}) {
    const chaves = chavesConsulta(termo, nascimentoDoTermo(termo));
    if (!chaves.length) return { pacientes: [], truncado: false };
    const snap = await getDocs(query(pacientesRef(clinicaId), where('buscaChaves', 'array-contains-any', chaves), limit(MAX_CANDIDATOS + 1)));
    const docs = snap.docs.slice(0, MAX_CANDIDATOS).map((d) => ({ id: d.id, ...d.data() }));
    return { pacientes: buscarPacientes(docs, termo, { arquivados, minLetras, minDigitos }), truncado: snap.docs.length > MAX_CANDIDATOS };
}

/** Possíveis duplicados (mesmo CPF/CNS/nome) entre os candidatos do nome digitado. */
export async function duplicadosClinica(clinicaId, dados, ignorarId = '') {
    const { pacientes } = await buscarPacientesClinica(clinicaId, dados.name || '', { arquivados: true, minLetras: 2 });
    return acharDuplicatas(pacientes, dados, ignorarId);
}

/** Cria (sem id) ou atualiza (com id). `atualizadoPor`/`criadoPor` = o próprio usuário (as regras exigem; o gatilho do servidor registra no log). */
export async function salvarPacienteClinica(clinicaId, uid, dados, id = null) {
    const limpo = identificacaoDoPaciente(dados);
    const corpo = { ...limpo, buscaChaves: chavesIndice(limpo), atualizadoPor: uid, atualizadoEm: serverTimestamp() };
    if (id) { await updateDoc(doc(db, 'clinicas', clinicaId, 'pacientes', id), corpo); return id; }
    const ref = await addDoc(pacientesRef(clinicaId), { ...corpo, criadoPor: uid, criadoEm: serverTimestamp() });
    return ref.id;
}

export const arquivarPacienteClinica = (clinicaId, uid, id, arquivado) =>
    updateDoc(doc(db, 'clinicas', clinicaId, 'pacientes', id), { arquivado, atualizadoPor: uid, atualizadoEm: serverTimestamp() });

export async function lerPacienteClinica(clinicaId, id) {
    const s = await getDoc(doc(db, 'clinicas', clinicaId, 'pacientes', id));
    return s.exists() ? { id, ...s.data() } : null;
}

/** Avisa o servidor que a ficha foi aberta (vira linha do log). Falha nunca impede abrir a ficha. */
export const registrarAbertura = (clinicaId, pacienteId) => chamar('registrarAberturaPacienteClinica', { clinicaId, pacienteId }).catch((e) => console.warn('[Clínica] log de abertura:', e));

/** Últimas linhas do log de acessos (só o admin consegue ler). */
export async function listarAcessos(clinicaId, n = 100) {
    const snap = await getDocs(query(collection(db, 'clinicas', clinicaId, 'acessos'), orderBy('em', 'desc'), limit(n)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ── Dados clínicos (etapa 3b): só por Function (as regras negam o cliente); cada uso entra no log de acessos. ──
export const lerDadosClinicos = (clinicaId, pacienteId) => chamar('lerDadosClinicosPaciente', { clinicaId, pacienteId });
export const salvarDadosClinicos = (clinicaId, pacienteId, dados) => chamar('salvarDadosClinicosPaciente', { clinicaId, pacienteId, dados });

// ── Agenda e fila (etapa 4): leitura direta; marcar e mudar situação só por Function (transação, regras do servidor). ──
export async function listarAgendamentos(clinicaId, dia) {
    const snap = await getDocs(query(collection(db, 'clinicas', clinicaId, 'agendamentos'), where('dia', '==', dia)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
/** Agendamentos de um período (de..ate, 'AAAA-MM-DD', inclusive). Filtro em um campo só: não precisa de índice composto. */
export async function listarAgendamentosPeriodo(clinicaId, de, ate) {
    const snap = await getDocs(query(collection(db, 'clinicas', clinicaId, 'agendamentos'), where('dia', '>=', de), where('dia', '<=', ate)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export const marcarAgendamento = (clinicaId, pedido) => chamar('marcarAgendamentoClinica', { clinicaId, ...pedido });
export const mudarSituacaoAgendamento = (clinicaId, id, dados) => chamar('mudarSituacaoAgendamentoClinica', { clinicaId, id, ...dados });

// ── Lembrete de atendimento (etapa 4c): e-mail pelo servidor; WhatsApp só registra o envio feito pelo wa.me. ──
export const enviarLembrete = (clinicaId, id, canal) => chamar('enviarLembreteAgendamentoClinica', { clinicaId, id, canal });
// ── Expediente, duração padrão e bloqueios (etapa 4b): o administrador grava direto (regras `configClinicaValida` e `bloqueioValido`). ──
export const salvarConfigClinica = (clinicaId, config) => updateDoc(doc(db, 'clinicas', clinicaId), { config });
export async function listarBloqueios(clinicaId) {
    const snap = await getDocs(query(collection(db, 'clinicas', clinicaId, 'bloqueios'), orderBy('dia', 'desc'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export const criarBloqueio = (clinicaId, uid, b) => addDoc(collection(db, 'clinicas', clinicaId, 'bloqueios'), { ...b, criadoPor: uid, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
export const alternarBloqueio = (clinicaId, id, ativo) => updateDoc(doc(db, 'clinicas', clinicaId, 'bloqueios', id), { ativo, atualizadoEm: serverTimestamp() });

// ── Caixa simples (etapa 5): recibos. A regra do Firestore só deixa admin/atendente emitirem; o número vem do contador na MESMA transação. ──
import { runTransaction, updateDoc as atualizarDoc } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { montarRecibo, montarDespesa } from '../utils/clinicaFinanceiro.js';

/** Emite o recibo com o próximo número (transação: dois recibos nunca saem com o mesmo número). Devolve { id, ...recibo }. */
export async function emitirRecibo(clinicaId, uid, entrada, dia) {
    const contadorRef = doc(db, 'clinicas', clinicaId, 'financeiro', 'contador');
    const reciboRef = doc(collection(db, 'clinicas', clinicaId, 'recibos'));
    return runTransaction(db, async (tx) => {
        const c = await tx.get(contadorRef);
        const numero = (c.exists() ? Number(c.data().recibos) || 0 : 0) + 1;
        const d = montarRecibo(entrada, { numero, uid, dia, agora: serverTimestamp() });
        tx.set(contadorRef, { recibos: numero });
        tx.set(reciboRef, d);
        return { id: reciboRef.id, ...d, criadoEm: null };
    });
}

/** Recibos de um período (dias ISO, inclusive). Consulta por um campo só: não precisa de índice. */
export async function listarRecibos(clinicaId, de, ate) {
    const q = query(collection(db, 'clinicas', clinicaId, 'recibos'), where('dia', '>=', de), where('dia', '<=', ate));
    return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Despesas (só administrador; as regras conferem). Cancelar não apaga: fica registrado com o motivo. */
export async function lancarDespesa(clinicaId, uid, entrada) {
    const d = montarDespesa(entrada, { uid, agora: serverTimestamp() });
    const ref = await addDoc(collection(db, 'clinicas', clinicaId, 'despesas'), d);
    return { id: ref.id, ...d, criadoEm: null };
}
export async function listarDespesas(clinicaId, de, ate) {
    const q = query(collection(db, 'clinicas', clinicaId, 'despesas'), where('dia', '>=', de), where('dia', '<=', ate));
    return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}
export const cancelarDespesa = (clinicaId, uid, id, motivo) =>
    atualizarDoc(doc(db, 'clinicas', clinicaId, 'despesas', id), { situacao: 'cancelada', motivoCancelamento: String(motivo).trim().slice(0, 200), canceladoPor: uid, canceladoEm: serverTimestamp() });

/** Anota o nº da nota fiscal (admin ou atendente, uma vez só; as regras impedem mudar depois). O sistema não emite nota. */
export const anotarNotaFiscal = (clinicaId, id, numero) =>
    atualizarDoc(doc(db, 'clinicas', clinicaId, 'recibos', id), { notaFiscal: String(numero).trim().slice(0, 30) });

/** Cancela (só administrador): o recibo fica no caixa como cancelado, com o motivo. Nada é apagado. */
export const cancelarRecibo = (clinicaId, uid, id, motivo) =>
    atualizarDoc(doc(db, 'clinicas', clinicaId, 'recibos', id), { situacao: 'cancelado', motivoCancelamento: String(motivo).trim().slice(0, 200), canceladoPor: uid, canceladoEm: serverTimestamp() });
