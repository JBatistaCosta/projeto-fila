// Testes das regras de `clinicas` (clínica particular, etapa 1). Rodar como em medications.rules.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

const RULES = fileURLToPath(new URL('../../firestore.rules', import.meta.url));
const env = await initializeTestEnvironment({
    projectId: 'demo-rules',
    firestore: { rules: readFileSync(RULES, 'utf8'), host: '127.0.0.1', port: 8089 },
});
const as = (uid) => env.authenticatedContext(uid).firestore();

async function seed() {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'clinicas', 'c1'), { nome: 'Clínica', dono: 'dono' });
        await setDoc(doc(db, 'clinicas', 'c1', 'membros', 'dono'), { papeis: ['admin', 'medico'], ativo: true });
        await setDoc(doc(db, 'clinicas', 'c1', 'membros', 'rec'), { papeis: ['atendente'], ativo: true });
        await setDoc(doc(db, 'clinicas', 'c1', 'membros', 'ex'), { papeis: ['medico'], ativo: false });
        await setDoc(doc(db, 'clinicas', 'c1', 'membros', 'med'), { papeis: ['medico'], ativo: true });
        await setDoc(doc(db, 'clinicas', 'c2', 'membros', 'outro'), { papeis: ['admin'], ativo: true });
        await setDoc(doc(db, 'clinicas', 'c2'), { nome: 'Outra' });
        await setDoc(doc(db, 'user_profiles', 'root'), { isSuperAdmin: true });
    });
}

test('leitura da clínica: só membro ativo (ou superadmin)', async () => {
    await seed();
    await assertSucceeds(getDoc(doc(as('dono'), 'clinicas', 'c1')));
    await assertSucceeds(getDoc(doc(as('rec'), 'clinicas', 'c1')));
    await assertSucceeds(getDoc(doc(as('root'), 'clinicas', 'c1')));
    await assertFails(getDoc(doc(as('ex'), 'clinicas', 'c1')));
    await assertFails(getDoc(doc(as('outro'), 'clinicas', 'c1')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'clinicas', 'c1')));
});

test('membros: equipe lê; ninguém escreve pelo cliente (nem admin, nem superadmin)', async () => {
    await seed();
    await assertSucceeds(getDocs(collection(as('rec'), 'clinicas', 'c1', 'membros')));
    await assertFails(getDocs(collection(as('outro'), 'clinicas', 'c1', 'membros')));
    for (const u of ['dono', 'rec', 'root']) {
        await assertFails(setDoc(doc(as(u), 'clinicas', 'c1', 'membros', 'rec'), { papeis: ['admin'], ativo: true }));
        await assertFails(updateDoc(doc(as(u), 'clinicas', 'c1', 'membros', 'dono'), { ativo: false }));
    }
    // ninguém se promove criando o próprio vínculo
    await assertFails(setDoc(doc(as('intruso'), 'clinicas', 'c1', 'membros', 'intruso'), { papeis: ['admin'], ativo: true }));
});

test('clínica: admin muda só campos permitidos; ninguém cria ou apaga', async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(as('dono'), 'clinicas', 'c1'), { nome: 'Novo nome', telefone: '85999999999' }));
    await assertFails(updateDoc(doc(as('dono'), 'clinicas', 'c1'), { dono: 'rec' }));
    await assertFails(updateDoc(doc(as('rec'), 'clinicas', 'c1'), { nome: 'X' }));
    await assertFails(updateDoc(doc(as('outro'), 'clinicas', 'c1'), { nome: 'X' }));
    await assertFails(setDoc(doc(as('root'), 'clinicas', 'c3'), { nome: 'Nova' }));
    await assertFails(deleteDoc(doc(as('dono'), 'clinicas', 'c1')));
});

test('salas: equipe lê; só admin cria/edita com dados válidos; ninguém apaga', async () => {
    await seed();
    const ok = { nome: 'Consultório 1', tipo: 'consultorio', ativa: true, equipamentos: ['Maca'], observacao: '', criadoEm: new Date() };
    await assertSucceeds(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's1'), ok));
    await assertSucceeds(getDoc(doc(as('rec'), 'clinicas', 'c1', 'salas', 's1')));
    await assertSucceeds(updateDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's1'), { ativa: false }));
    await assertFails(getDoc(doc(as('outro'), 'clinicas', 'c1', 'salas', 's1')));
    await assertFails(getDoc(doc(as('ex'), 'clinicas', 'c1', 'salas', 's1')));
    await assertFails(setDoc(doc(as('rec'), 'clinicas', 'c1', 'salas', 's2'), ok));            // atendente não cria
    await assertFails(setDoc(doc(as('outro'), 'clinicas', 'c1', 'salas', 's2'), ok));          // outra clínica não cria aqui
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's3'), { ...ok, tipo: 'garagem' }));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's3'), { ...ok, nome: '' }));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's3'), { ...ok, ativa: 'sim' }));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's3'), { ...ok, extra: 1 }));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's3'), { ...ok, equipamentos: Array.from({ length: 31 }, (_, i) => 'e' + i) }));
    await assertFails(deleteDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 's1')));
});

test('salas de exames: modalidades válidas passam; lista grande demais não', async () => {
    await seed();
    const ok = { nome: 'US 1', tipo: 'exames', ativa: true, equipamentos: [], modalidades: ['ultrassonografia', 'ecocardiograma'], observacao: '' };
    await assertSucceeds(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 'u1'), ok));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 'u2'), { ...ok, modalidades: Array.from({ length: 21 }, (_, i) => 'm' + i) }));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'salas', 'u3'), { ...ok, modalidades: 'ultrassonografia' }));
    await assertFails(setDoc(doc(as('rec'), 'clinicas', 'c1', 'salas', 'u4'), ok));
});

const pac = (uid, extra = {}) => ({ name: 'Maria', birthdate: '1990-01-01', gender: 'Feminino', cpf: '', cns: '', arquivado: false, buscaChaves: ['p:mar'], criadoPor: uid, atualizadoPor: uid, ...extra });

test('pacientes: qualquer membro ativo cadastra e lê; fora da clínica e desativado não', async () => {
    await seed();
    await assertSucceeds(setDoc(doc(as('rec'), 'clinicas', 'c1', 'pacientes', 'p1'), pac('rec')));
    await assertSucceeds(getDoc(doc(as('med'), 'clinicas', 'c1', 'pacientes', 'p1')));
    await assertSucceeds(updateDoc(doc(as('med'), 'clinicas', 'c1', 'pacientes', 'p1'), { name: 'Maria S.', atualizadoPor: 'med' }));
    await assertFails(getDoc(doc(as('outro'), 'clinicas', 'c1', 'pacientes', 'p1')));
    await assertFails(getDoc(doc(as('ex'), 'clinicas', 'c1', 'pacientes', 'p1')));
    await assertFails(setDoc(doc(as('outro'), 'clinicas', 'c1', 'pacientes', 'p2'), pac('outro')));
    await assertFails(deleteDoc(doc(as('dono'), 'clinicas', 'c1', 'pacientes', 'p1')));
});

test('pacientes: autoria obrigatória (atualizadoPor/criadoPor = quem grava), campos conhecidos e tamanhos', async () => {
    await seed();
    const ref = (id) => doc(as('rec'), 'clinicas', 'c1', 'pacientes', id);
    await assertFails(setDoc(ref('a'), pac('rec', { atualizadoPor: 'dono' })));
    await assertFails(setDoc(ref('b'), pac('dono')));
    await assertFails(setDoc(ref('c'), pac('rec', { allergies: 'dipirona' })));          // dado clínico não entra aqui
    await assertFails(setDoc(ref('d'), pac('rec', { name: '' })));
    await assertFails(setDoc(ref('e'), pac('rec', { gender: 'X' })));
    await assertFails(setDoc(ref('f'), pac('rec', { cpf: '1'.repeat(20) })));
    await assertFails(setDoc(ref('g'), pac('rec', { buscaChaves: Array.from({ length: 81 }, (_, i) => 'k' + i) })));
    await assertSucceeds(setDoc(ref('ok'), pac('rec')));
    await assertFails(updateDoc(ref('ok'), { criadoPor: 'dono', atualizadoPor: 'rec' }));   // não troca o autor da criação
    await assertFails(updateDoc(doc(as('med'), 'clinicas', 'c1', 'pacientes', 'ok'), { name: 'Outra' }));   // outro usuário sem assumir a autoria da edição
    await assertSucceeds(updateDoc(ref('ok'), { name: 'Outra' }));                                         // o próprio autor edita
});

test('pacientes: alerta de alergia só por papel clínico; atendente não liga nem desliga', async () => {
    await seed();
    await assertFails(setDoc(doc(as('rec'), 'clinicas', 'c1', 'pacientes', 'x'), pac('rec', { temAlergia: true })));
    await assertSucceeds(setDoc(doc(as('med'), 'clinicas', 'c1', 'pacientes', 'x'), pac('med', { temAlergia: true })));
    await assertFails(updateDoc(doc(as('rec'), 'clinicas', 'c1', 'pacientes', 'x'), { temAlergia: false, atualizadoPor: 'rec' }));
    await assertSucceeds(updateDoc(doc(as('rec'), 'clinicas', 'c1', 'pacientes', 'x'), { name: 'Maria Silva', atualizadoPor: 'rec' }));
    await assertSucceeds(updateDoc(doc(as('med'), 'clinicas', 'c1', 'pacientes', 'x'), { temAlergia: false, atualizadoPor: 'med' }));
});

test('acessos: só admin lê; ninguém escreve pelo cliente', async () => {
    await seed();
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'clinicas', 'c1', 'acessos', 'a1'), { acao: 'criou', uid: 'rec' }); });
    await assertSucceeds(getDoc(doc(as('dono'), 'clinicas', 'c1', 'acessos', 'a1')));
    await assertFails(getDoc(doc(as('rec'), 'clinicas', 'c1', 'acessos', 'a1')));
    await assertFails(getDoc(doc(as('med'), 'clinicas', 'c1', 'acessos', 'a1')));
    await assertFails(setDoc(doc(as('dono'), 'clinicas', 'c1', 'acessos', 'a2'), { acao: 'criou', uid: 'dono' }));
    await assertFails(deleteDoc(doc(as('dono'), 'clinicas', 'c1', 'acessos', 'a1')));
});

test('dados clínicos: ninguém lê nem grava pelo cliente (só as Functions)', async () => {
    await seed();
    const ref = (u) => doc(as(u), 'clinicas', 'c1', 'pacientes', 'x', 'clinico', 'dados');
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'clinicas', 'c1', 'pacientes', 'x', 'clinico', 'dados'), { alergias: [{ substancia: 'dipirona' }] }); });
    for (const u of ['dono', 'med', 'rec']) {
        await assertFails(getDoc(ref(u)));
        await assertFails(setDoc(ref(u), { alergias: [] }));
    }
});

test('agendamentos: a equipe lê; ninguém grava pelo cliente; fora da clínica não lê', async () => {
    await seed();
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'clinicas', 'c1', 'agendamentos', 'g1'), { dia: '2026-12-10', situacao: 'agendado' }); });
    for (const u of ['dono', 'med', 'rec']) await assertSucceeds(getDoc(doc(as(u), 'clinicas', 'c1', 'agendamentos', 'g1')));
    await assertFails(getDoc(doc(as('ex'), 'clinicas', 'c1', 'agendamentos', 'g1')));
    await assertFails(setDoc(doc(as('rec'), 'clinicas', 'c1', 'agendamentos', 'g2'), { dia: '2026-12-10', situacao: 'agendado' }));
    await assertFails(updateDoc(doc(as('dono'), 'clinicas', 'c1', 'agendamentos', 'g1'), { situacao: 'atendido' }));
    await assertFails(deleteDoc(doc(as('dono'), 'clinicas', 'c1', 'agendamentos', 'g1')));
});

test('config da clínica: só admin; duração 5–480; sem chaves estranhas', async () => {
    await seed();
    const ref = (u) => doc(as(u), 'clinicas', 'c1');
    await assertSucceeds(updateDoc(ref('dono'), { config: { duracaoPadraoMin: 30, expediente: { 1: [{ ini: 480, fim: 720 }] } } }));
    await assertFails(updateDoc(ref('dono'), { config: { duracaoPadraoMin: 3 } }));
    await assertSucceeds(updateDoc(ref('dono'), { config: { logo: 'data:image/svg+xml;utf8,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3C/svg%3E' } }));
    await assertSucceeds(updateDoc(ref('dono'), { config: { logo: 'https://x.test/a.png' } }));
    await assertFails(updateDoc(ref('dono'), { config: { logo: 'http://x.test/a.png' } }));
    await assertFails(updateDoc(ref('dono'), { config: { logo: 'data:text/html;base64,AAAA' } }));
    await assertFails(updateDoc(ref('dono'), { config: { duracaoPadraoMin: 20, qualquer: 1 } }));
    await assertFails(updateDoc(ref('rec'), { config: { duracaoPadraoMin: 20 } }));
});

test('bloqueios: equipe lê; só admin grava, com campos válidos; ninguém apaga', async () => {
    await seed();
    const b = { dia: '2026-12-10', inicioMin: 600, fimMin: 660, alvo: 'sala', alvoId: 's1', motivo: 'Manutenção', ativo: true };
    const ref = (u, id) => doc(as(u), 'clinicas', 'c1', 'bloqueios', id);
    await assertSucceeds(setDoc(ref('dono', 'b1'), b));
    await assertFails(setDoc(ref('rec', 'b2'), b));
    await assertFails(setDoc(ref('dono', 'b3'), { ...b, fimMin: 600 }));
    await assertFails(setDoc(ref('dono', 'b4'), { ...b, alvo: 'outro' }));
    await assertFails(setDoc(ref('dono', 'b5'), { ...b, extra: 1 }));
    await assertSucceeds(getDoc(ref('rec', 'b1')));
    await assertFails(getDoc(ref('ex', 'b1')));
    await assertSucceeds(updateDoc(ref('dono', 'b1'), { ativo: false }));
    await assertFails(deleteDoc(ref('dono', 'b1')));
});

test('caixa: admin e atendente emitem recibo com o contador subindo de 1 em 1; só admin cancela; nada apaga', async () => {
    await seed();
    const { writeBatch } = await import('firebase/firestore');
    const r = { numero: 1, dia: '2026-12-13', valorCentavos: 15000, forma: 'pix', pacienteId: 'p1', pacienteNome: 'Ana', descricao: 'Consulta', situacao: 'emitido', criadoPor: 'rec' };
    const cont = (u) => doc(as(u), 'clinicas', 'c1', 'financeiro', 'contador');
    const rec = (u, id) => doc(as(u), 'clinicas', 'c1', 'recibos', id);
    const emitir = (u, dados, numeroContador, existe) => { const db = as(u), b = writeBatch(db);
        b.set(doc(db, 'clinicas', 'c1', 'financeiro', 'contador'), { recibos: numeroContador });
        b.set(doc(db, 'clinicas', 'c1', 'recibos', dados.id || 'r' + dados.numero), (({ id, ...x }) => x)(dados)); return b.commit(); };

    // médico (sem papel financeiro) não emite nem lê
    await assertFails(emitir('med', { ...r, criadoPor: 'med' }, 1));
    // atendente emite o nº 1
    await assertSucceeds(emitir('rec', r, 1));
    // repetir o nº 1 falha (contador não sobe de 1 em 1)
    await assertFails(emitir('rec', { ...r, id: 'dup' }, 1));
    // pular número falha; sem subir o contador falha
    await assertFails(emitir('rec', { ...r, numero: 3 }, 3));
    await assertFails(emitir('rec', { ...r, numero: 2 }, 1));
    // recibo com número diferente do contador falha
    await assertFails(emitir('rec', { ...r, numero: 5 }, 2));
    // nº 2 certo, por outra pessoa; valor 0, forma inválida, campo extra e criadoPor alheio falham
    await assertSucceeds(emitir('dono', { ...r, numero: 2, criadoPor: 'dono' }, 2));
    await assertFails(emitir('rec', { ...r, numero: 3, valorCentavos: 0 }, 3));
    await assertFails(emitir('rec', { ...r, numero: 3, forma: 'cheque' }, 3));
    await assertFails(emitir('rec', { ...r, numero: 3, extra: 1 }, 3));
    await assertFails(emitir('rec', { ...r, numero: 3, criadoPor: 'dono' }, 3));
    // recibo sozinho (sem mexer no contador) falha
    await assertFails(setDoc(rec('rec', 'solto'), { ...r, numero: 3 }));
    // leitura: admin e atendente sim; médico e ex-membro não
    await assertSucceeds(getDoc(rec('rec', 'r1')));
    await assertSucceeds(getDoc(rec('dono', 'r1')));
    await assertSucceeds(getDoc(cont('rec')));
    await assertFails(getDoc(rec('med', 'r1')));
    await assertFails(getDoc(rec('ex', 'r1')));
    await assertFails(getDocs(collection(as('outro'), 'clinicas', 'c1', 'recibos')));
    // registro fiscal: atendente/admin anotam o nº da nota UMA vez; médico não; não mexe em outro campo; nota na criação vale
    await assertSucceeds(updateDoc(rec('rec', 'r2'), { notaFiscal: 'NFS-e 123' }));
    await assertFails(updateDoc(rec('rec', 'r2'), { notaFiscal: 'outra' }));
    await assertFails(updateDoc(rec('med', 'r1'), { notaFiscal: '77' }));
    await assertFails(updateDoc(rec('rec', 'r1'), { notaFiscal: '77', valorCentavos: 1 }));
    await assertFails(updateDoc(rec('rec', 'r1'), { notaFiscal: '' }));
    await assertFails(updateDoc(rec('rec', 'r1'), { notaFiscal: 'x'.repeat(31) }));
    await assertSucceeds(emitir('rec', { ...r, numero: 3, notaFiscal: '9001' }, 3));
    // edição: atendente não altera nem cancela; admin só cancela, com motivo, e uma vez
    await assertFails(updateDoc(rec('rec', 'r1'), { valorCentavos: 1 }));
    await assertFails(updateDoc(rec('rec', 'r1'), { situacao: 'cancelado', motivoCancelamento: 'Erro', canceladoPor: 'rec' }));
    await assertFails(updateDoc(rec('dono', 'r1'), { valorCentavos: 1 }));
    await assertFails(updateDoc(rec('dono', 'r1'), { situacao: 'cancelado', motivoCancelamento: 'x', canceladoPor: 'dono' }));
    await assertFails(updateDoc(rec('dono', 'r1'), { situacao: 'cancelado', motivoCancelamento: 'Erro de valor', canceladoPor: 'rec' }));
    await assertSucceeds(updateDoc(rec('dono', 'r1'), { situacao: 'cancelado', motivoCancelamento: 'Erro de valor', canceladoPor: 'dono' }));
    await assertFails(updateDoc(rec('dono', 'r1'), { situacao: 'cancelado', motivoCancelamento: 'De novo', canceladoPor: 'dono' }));
    await assertFails(deleteDoc(rec('dono', 'r1')));
    await assertFails(deleteDoc(cont('dono')));
});

test('despesas: só admin lê e lança; valor/categoria válidos; só cancela com motivo; ninguém apaga', async () => {
    await seed();
    const d = { dia: '2026-12-13', valorCentavos: 120000, categoria: 'aluguel', descricao: 'Aluguel', situacao: 'lancada', criadoPor: 'dono' };
    const ref = (u, id) => doc(as(u), 'clinicas', 'c1', 'despesas', id);
    await assertSucceeds(setDoc(ref('dono', 'd1'), d));
    await assertFails(setDoc(ref('rec', 'd2'), { ...d, criadoPor: 'rec' }));
    await assertFails(setDoc(ref('med', 'd3'), { ...d, criadoPor: 'med' }));
    await assertFails(setDoc(ref('dono', 'd4'), { ...d, valorCentavos: 0 }));
    await assertFails(setDoc(ref('dono', 'd5'), { ...d, categoria: 'cheque' }));
    await assertFails(setDoc(ref('dono', 'd6'), { ...d, extra: 1 }));
    await assertFails(setDoc(ref('dono', 'd7'), { ...d, criadoPor: 'rec' }));
    await assertSucceeds(getDoc(ref('dono', 'd1')));
    await assertFails(getDoc(ref('rec', 'd1')));
    await assertFails(getDoc(ref('med', 'd1')));
    await assertFails(updateDoc(ref('dono', 'd1'), { valorCentavos: 1 }));
    await assertFails(updateDoc(ref('rec', 'd1'), { situacao: 'cancelada', motivoCancelamento: 'Erro', canceladoPor: 'rec' }));
    await assertFails(updateDoc(ref('dono', 'd1'), { situacao: 'cancelada', motivoCancelamento: 'x', canceladoPor: 'dono' }));
    await assertSucceeds(updateDoc(ref('dono', 'd1'), { situacao: 'cancelada', motivoCancelamento: 'Lançada em duplicidade', canceladoPor: 'dono' }));
    await assertFails(updateDoc(ref('dono', 'd1'), { situacao: 'cancelada', motivoCancelamento: 'De novo', canceladoPor: 'dono' }));
    await assertFails(deleteDoc(ref('dono', 'd1')));
});
