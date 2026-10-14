// Rodar com: node --test public/src/ui/PrescriptionView.docs.test.mjs
// Uma prescrição, vários documentos: cada um com título, itens e numeração próprios, num só trabalho de impressão.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null };
globalThis.window = {};
const { PrescriptionView } = await import('./PrescriptionView.js');
const { buildDocuments } = await import('../utils/receitaGroups.js');

const med = (name, ct, usage = 'usar conforme orientação') => ({ name, usage, total: '1 caixa', catalog: ct ? { control_type: ct, therapeutic_class: '' } : null });
const items = [med('Dipirona 500 mg', 'Tarja Vermelha'), med('Diazepam 10 mg', 'B1'), med('Oxandrolona 2,5 mg', 'C5'), med('Vitamina D', null), { name: '', usage: 'Beber bastante água', isObs: true }];
const data = { name: 'Maria da Silva', items };
const html = (docs) => PrescriptionView.getPrintDocumentsHTML(data, {}, { displayName: 'Dr. Teste' }, docs);

test('três documentos: título de cada grupo, nota do talonário só nas notificações', () => {
    const docs = buildDocuments(items);
    assert.deepEqual(docs.map(d => d.key), ['notifB', 'controleEsp', 'simples']);
    const h = html(docs);
    assert.ok(h.includes('PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA B'));
    assert.ok(h.includes('Transcrever no talonário oficial de Notificação de Receita B'));
    assert.ok(h.includes('RECEITA DE CONTROLE ESPECIAL'));
    assert.ok(h.includes('RECEITUÁRIO MÉDICO'));
    assert.equal((h.match(/rx-note">/g) || []).length, 2, 'nota só na notificação (2 vias)');
    assert.equal((h.match(/class="sheet"/g) || []).length, 3, 'uma folha por documento (cada uma com as 2 vias)');
});

test('cada documento leva só os seus itens e a numeração recomeça em 1', () => {
    const docs = buildDocuments(items);
    const h = html(docs);
    const sheets = h.split('<div class="sheet">').slice(1);
    assert.ok(sheets[0].includes('Diazepam 10 mg') && !sheets[0].includes('Dipirona') && !sheets[0].includes('Oxandrolona'));
    assert.ok(sheets[1].includes('Oxandrolona 2,5 mg') && !sheets[1].includes('Diazepam'));
    assert.ok(sheets[2].includes('Dipirona 500 mg') && sheets[2].includes('Vitamina D') && sheets[2].includes('Beber bastante água'));
    for (const s of sheets) assert.ok(/med-num">1\./.test(s), 'recomeça em 1.');
    assert.ok(/med-num">2\./.test(sheets[2]), 'o simples tem 2 medicamentos numerados');
});

test('rodapé de comprador só nos documentos especiais; título padrão preservado em getPrintHTML', () => {
    const docs = buildDocuments(items);
    const sheets = html(docs).split('<div class="sheet">').slice(1);
    assert.ok(sheets[0].includes('IDENTIFICAÇÃO DO COMPRADOR'));
    assert.ok(sheets[1].includes('IDENTIFICAÇÃO DO COMPRADOR'));
    assert.ok(!sheets[2].includes('IDENTIFICAÇÃO DO COMPRADOR'));
    const antigo = PrescriptionView.getPrintHTML(data, {}, { displayName: 'Dr. Teste' }, 'SIMPLES');
    assert.ok(antigo.includes('RECEITUÁRIO MÉDICO') && antigo.includes('Dipirona') && antigo.includes('Diazepam'), 'getPrintHTML continua imprimindo tudo num documento');
    assert.ok(PrescriptionView.getPrintHTML(data, {}, { displayName: 'Dr. Teste' }, 'ESPECIAL').includes('RECEITA DE CONTROLE ESPECIAL'));
});

test('documento com mais itens que o máximo por folha (9 no comum) continua a numeração', () => {
    const muitos = Array.from({ length: 12 }, (_, i) => med('Item ' + (i + 1), null));
    const h = PrescriptionView.getPrintDocumentsHTML({ name: 'X', items: muitos }, {}, { displayName: 'Dr' }, [{ items: muitos, printType: 'SIMPLES', title: null, note: '' }]);
    const sheets = h.split('<div class="sheet">').slice(1);
    assert.equal(sheets.length, 2);
    assert.ok(/med-num">10\./.test(sheets[1]), 'a 2ª folha começa no item 10 (máximo de 9 por folha)');
    assert.ok(!/med-num">10\./.test(sheets[0]));
});

test('receitas do mesmo tipo: cada receita vira uma folha com a numeração recomeçando em 1', () => {
    const itens = [med('A simples', null), med('B simples', null), med('C simples', null)];
    const docs = buildDocuments(itens, {}, { 1: 2 });
    const sheets = PrescriptionView.getPrintDocumentsHTML({ name: 'X', items: itens }, {}, { displayName: 'Dr' }, docs).split('<div class="sheet">').slice(1);
    assert.equal(sheets.length, 2);
    assert.ok(sheets[0].includes('A simples') && sheets[0].includes('C simples') && !sheets[0].includes('B simples'));
    assert.ok(sheets[1].includes('B simples') && !sheets[1].includes('A simples'));
    assert.ok(/med-num">1\./.test(sheets[1]));
});

test('verificação eletrônica: QR, código e hash quando emitido; faixa "sem verificação" quando offline', () => {
    const base = { name: 'Maria', birthdate: '', items: [{ name: 'Diazepam', usage: 'u', total: '1 caixa' }] };
    const doc = (verification) => [{ items: base.items, printType: 'ESPECIAL', title: 'T', note: '', verification }];
    const v = { url: 'https://site/v/abc', codigoCurto: 'K7M4-2QXP-9TZB', hash8: 'deadbeef', validoAte: '2026-11-11T12:00:00Z', qr: 'data:image/png;base64,AAA' };
    const ok = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(v));
    assert.ok(ok.includes('K7M4-2QXP-9TZB') && ok.includes('deadbeef') && ok.includes('https://site/v/abc') && ok.includes('class="verify-qr"'));
    const off = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(null));
    assert.ok(off.includes('sem verificação eletrônica') && !off.includes('verify-qr"'));
    const legacy = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(undefined));
    assert.ok(!legacy.includes('verificação eletrônica') && !legacy.includes('class="verify-box"'));
});

test('paciente sem CPF: passaporte ou justificativa saem na identificação', () => {
    const mk = (extra) => PrescriptionView.getPrintHTML({ name: 'M', birthdate: '', items: [{ name: 'n', usage: 'u' }], ...extra }, {}, {}, 'SIMPLES');
    assert.ok(mk({ passaporte: 'AB123', passaportePais: 'Peru' }).includes('Passaporte:</strong> AB123 (Peru)'));
    assert.ok(mk({ justificativaSemCpf: 'criança sem CPF' }).includes('CPF não informado:</strong> criança sem CPF'));
    assert.ok(mk({ cpf: '123', passaporte: 'AB123' }).includes('CPF:</strong> 123'));
});

test('CPF do prescritor só sai no documento com anabolizante (C5)', () => {
    const data = { name: 'M', birthdate: '', prescriberCpf: '111.444.777-35', items: [] };
    const simple = { items: [{ name: 'Dipirona', usage: 'u', total: '1' }], printType: 'SIMPLES', title: null, note: '' };
    const ana = { items: [{ name: 'Oxandrolona', usage: 'u', total: '1', catalog: { control_type: 'C5' } }], printType: 'ESPECIAL', title: null, note: '' };
    const html = PrescriptionView.getPrintDocumentsHTML(data, {}, {}, [simple]);
    assert.ok(!html.includes('111.444.777-35'));
    const html2 = PrescriptionView.getPrintDocumentsHTML(data, {}, {}, [simple, ana]);
    assert.equal((html2.match(/111\.444\.777-35/g) || []).length, 2); // 2 vias do documento C5, nenhuma do simples
});

test('aviso de assinatura digital na impressão: NÃO por padrão, SIM só quando verificada; sem QR não imprime o aviso', () => {
    const base = { name: 'Maria', birthdate: '', items: [{ name: 'Diazepam', usage: 'u', total: '1 caixa' }] };
    const doc = (verification) => [{ items: base.items, printType: 'ESPECIAL', title: 'T', note: '', verification }];
    const v = { url: 'https://site/v/abc', codigoCurto: 'K7M4-2QXP-9TZB', hash8: 'deadbeef', validoAte: '2026-11-11T12:00:00Z', qr: 'data:image/png;base64,AAA' };
    const nao = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc({ ...v, assinatura: { digital: false } }));
    assert.ok(nao.includes('Assinatura digital: NÃO') && nao.includes('válida somente com assinatura manuscrita do médico'));
    const semCampo = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(v));
    assert.ok(semCampo.includes('Assinatura digital: NÃO'));
    const sim = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc({ ...v, assinatura: { digital: true, signatario: 'Dr. <b>X</b>' } }));
    assert.ok(sim.includes('Assinatura digital: SIM') && sim.includes('Dr. &lt;b&gt;X&lt;/b&gt;') && !sim.includes('Assinatura digital: NÃO'));
    const offline = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(null));
    assert.ok(offline.includes('válido somente com assinatura manuscrita do médico'));
    const semQr = PrescriptionView.getPrintDocumentsHTML(base, {}, {}, doc(undefined));
    assert.ok(!semQr.includes('Assinatura digital') && !semQr.includes('verify-box"'));
});
