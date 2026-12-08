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
