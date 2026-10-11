// Rodar com: node --test public/src/ui/PrescriptionView.cases.test.mjs
// Item com casos: a impressão leva só a prescrição do caso aceito (nunca os outros casos nem o motivo da tela).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null };
globalThis.window = {};
const { PrescriptionView } = await import('./PrescriptionView.js');
const { applyCasesToItem } = await import('../utils/caseItem.js');
const { parseAllergies } = await import('../utils/caseLogic.js');

const rx = (usage, qty = '', unit = '') => ({ rx: { usage, qty, unit, posology: null } });
const cmp = (op, value) => ({ type: 'cmp', aspect: 'peso', op, value });
const base = {
    name: 'Dipirona gotas',
    catalog: null,
    cases: {
        aspect: 'peso',
        cases: [
            { when: cmp('<', 10), then: rx('TEXTO-CASO-UM 5 gotas', '1', 'frasco') },
            { when: { type: 'between', aspect: 'peso', lo: 10, hi: 20 }, then: rx('TEXTO-CASO-DOIS 10 gotas', '1', 'frasco') },
        ],
        otherwise: rx('TEXTO-CASO-TRES 20 gotas', '2', 'frasco'),
    },
};
const patient = { idade: 8, peso: 18, altura: 120, sc: 0.8, alergias: parseAllergies('Nega') };

test('impressão: só a prescrição do caso aceito', () => {
    const r = applyCasesToItem(base, patient);
    assert.equal(r.ok, true);
    const html = PrescriptionView.getPrintHTML({ name: 'Maria', items: [r.item] }, {}, { displayName: 'Dr. Teste' }, 'SIMPLES');
    assert.ok(html.includes('TEXTO-CASO-DOIS 10 gotas'), 'o caso aceito é impresso');
    assert.ok(!html.includes('TEXTO-CASO-UM') && !html.includes('TEXTO-CASO-TRES'), 'os outros casos não saem');
    assert.ok(!html.includes('Caso 2') && !html.includes('peso 18 kg'), 'o motivo é só da tela');
    assert.ok(html.includes('1 frasco'));
});

test('lista da tela mostra qual caso valeu e por quê', () => {
    const r = applyCasesToItem(base, patient);
    const html = PrescriptionView.getListHTML([r.item]);
    assert.ok(html.includes('Caso 2') && html.includes('peso 18 kg'));
    assert.ok(!html.includes('TEXTO-CASO-UM'));
});

test('impressão: CPF do prescritor no emitente e CID-10 abaixo do medicamento, como observação', () => {
    const it = { name: 'Oxandrolona 2,5 mg', usage: '1 comprimido ao dia', total: '30 comprimidos', cid: 'e29.1', cid_name: 'Hipofunção testicular', catalog: { control_type: 'C5' } };
    const outro = { name: 'Vitamina D', usage: '1 cápsula ao dia', total: '30 cápsulas', catalog: null };
    const html = PrescriptionView.getPrintHTML({ name: 'Maria', items: [it, outro], prescriberCpf: '529.982.247-25' }, {}, { displayName: 'Dr. Teste' }, 'ESPECIAL');
    assert.ok(html.includes('529.982.247-25'));
    assert.equal((html.match(/CID-10:<\/strong> E29\.1 – Hipofunção testicular/g) || []).length, 2, 'uma vez por via (2 vias)');
    assert.ok(html.indexOf('1 comprimido ao dia') < html.indexOf('CID-10:</strong> E29.1'), 'CID-10 vem depois da posologia, ainda no mesmo item');
    assert.ok(html.indexOf('CID-10:</strong> E29.1') < html.indexOf('Vitamina D'), 'e antes do próximo medicamento');
    const semCid = PrescriptionView.getPrintHTML({ name: 'Maria', items: [outro] }, {}, { displayName: 'Dr. Teste' }, 'ESPECIAL');
    assert.ok(!semCid.includes('CID-10'));
    const soCodigo = PrescriptionView.getPrintHTML({ name: 'Maria', items: [{ ...it, cid_name: '' }] }, {}, { displayName: 'Dr. Teste' }, 'SIMPLES');
    assert.ok(soCodigo.includes('CID-10:</strong> E29.1<'));
});

test('lista da tela mostra o CID-10 do item', () => {
    const html = PrescriptionView.getListHTML([{ name: 'Oxandrolona', usage: 'u', total: '1', cid: 'E29.1', cid_name: 'Hipofunção testicular', catalog: null }]);
    assert.ok(html.includes('CID-10 E29.1 – Hipofunção testicular'));
});
