// Testes das regras da coleção `medications` (catálogo local compartilhado).
//
// Como rodar (precisa de Java; as dependências não ficam no package.json do projeto):
//   cd <pasta temporária> && npm init -y && npm i firebase-tools @firebase/rules-unit-testing firebase
//   npx firebase emulators:exec --only firestore --project demo-rules \
//     "node --test <caminho>/tests/firestore/medications.rules.test.mjs"
// com um firebase.json apontando "firestore.rules" para o firestore.rules do projeto e porta 8089.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, increment } from 'firebase/firestore';

const RULES = fileURLToPath(new URL('../../firestore.rules', import.meta.url));

const env = await initializeTestEnvironment({
    projectId: 'demo-rules',
    firestore: { rules: readFileSync(RULES, 'utf8'), host: '127.0.0.1', port: 8089 },
});

async function seed() {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'medications', 'owned'), { name: 'Dipirona', createdBy: 'ana', usageCount: 1, protocols: [] });
        await setDoc(doc(db, 'medications', 'legacy'), { name: 'Amoxicilina', usageCount: 0, protocols: [] });
        await setDoc(doc(db, 'user_profiles', 'root'), { isSuperAdmin: true });
    });
}
const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

test('leitura: só logado', async () => {
    await seed();
    await assertSucceeds(getDoc(doc(as('bia'), 'medications', 'owned')));
    await assertFails(getDoc(doc(anon(), 'medications', 'owned')));
});

test('criação: precisa de createdBy = próprio uid e nome', async () => {
    await seed();
    await assertSucceeds(setDoc(doc(as('bia'), 'medications', 'n1'), { name: 'Novo', createdBy: 'bia' }));
    await assertFails(setDoc(doc(as('bia'), 'medications', 'n2'), { name: 'Sem dono' }));
    await assertFails(setDoc(doc(as('bia'), 'medications', 'n3'), { name: 'Dono falso', createdBy: 'ana' }));
    await assertFails(setDoc(doc(as('bia'), 'medications', 'n4'), { name: '', createdBy: 'bia' }));
    await assertFails(setDoc(doc(anon(), 'medications', 'n5'), { name: 'X', createdBy: 'bia' }));
});

test('contadores: qualquer logado atualiza usageCount e protocols', async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(as('bia'), 'medications', 'owned'), { usageCount: increment(1) }));
    await assertSucceeds(updateDoc(doc(as('bia'), 'medications', 'owned'), { protocols: [{ text: 'x', count: 1 }], usageCount: 2 }));
});

test('edição completa de documento com dono: só o dono e o SuperAdmin', async () => {
    await seed();
    await assertFails(updateDoc(doc(as('bia'), 'medications', 'owned'), { name: 'Alterado' }));
    await assertSucceeds(updateDoc(doc(as('ana'), 'medications', 'owned'), { name: 'Alterado pela dona' }));
    await assertSucceeds(updateDoc(doc(as('root'), 'medications', 'owned'), { name: 'Alterado pelo admin' }));
});

test('dono não pode ser trocado por quem não é SuperAdmin', async () => {
    await seed();
    await assertFails(updateDoc(doc(as('ana'), 'medications', 'owned'), { createdBy: 'bia' }));
    await assertFails(updateDoc(doc(as('bia'), 'medications', 'owned'), { createdBy: 'bia' }));
});

test('documento antigo (sem dono): qualquer logado edita e passa a ser o dono', async () => {
    await seed();
    await assertFails(updateDoc(doc(as('bia'), 'medications', 'legacy'), { name: 'Roubo', createdBy: 'ana' }));
    await assertSucceeds(updateDoc(doc(as('bia'), 'medications', 'legacy'), { name: 'Editado', createdBy: 'bia' }));
    await assertFails(updateDoc(doc(as('carla'), 'medications', 'legacy'), { name: 'Outra pessoa' }));
});

test('exclusão: dono, SuperAdmin ou documento antigo', async () => {
    await seed();
    await assertFails(deleteDoc(doc(as('bia'), 'medications', 'owned')));
    await assertSucceeds(deleteDoc(doc(as('ana'), 'medications', 'owned')));
    await assertSucceeds(deleteDoc(doc(as('bia'), 'medications', 'legacy')));
    await assertFails(deleteDoc(doc(anon(), 'medications', 'legacy')));
});

test.after(() => env.cleanup());
