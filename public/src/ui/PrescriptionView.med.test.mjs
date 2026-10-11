// Rodar com: node --test public/src/ui/PrescriptionView.med.test.mjs
// Nome da medicação em três níveis na lista da tela e na impressão, e selos do item.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null };
globalThis.window = {};
const { PrescriptionView } = await import('./PrescriptionView.js');
const { buildMedDisplay } = await import('../utils/medDisplay.js');

const TOBRADEX = {
    name: 'Tobramicina; Dexametasona', trade_name: 'Tobradex', concentration: '3.0mg/g + 1.0mg/g', form: 'Pomada', presentation: 'Pomada Oftálmica, Bisnaga 3,5 g',
    substances_detailed: [{ name: 'Tobramicina', dosage: '3.0mg/g' }, { name: 'Dexametasona', dosage: '1.0mg/g' }],
};
const item = (extra = {}) => ({
    name: 'Tobradex 3 mg/g + 1 mg/g Pomada', display: buildMedDisplay(TOBRADEX), usage: 'Aplicar 1 aplicação por via tópica, de 12/12 horas, por 7 dias.', total: '1 bisnaga',
    catalog: { id: 'x', source: 'global', registro_anvisa: '123', control_type: 'Tarja Vermelha', therapeutic_class: 'S01 - Oftalmológicos', is_high_alert: false, hospital_only: false },
    ...extra,
});

test('lista da tela: marca + concentração, apresentação em itálico, substâncias abaixo e posologia', () => {
    const html = PrescriptionView.getListHTML([item()]);
    assert.ok(html.includes('>Tobradex<'), 'título só com a marca (a concentração está na linha de substâncias)');
    assert.ok(!html.includes('Tobradex 3 mg/g'));
    assert.ok(html.includes('italic') && html.includes('Pomada Oftálmica, Bisnaga 3,5 g'));
    assert.ok(html.includes('Tobramicina 3 mg/g + Dexametasona 1 mg/g'));
    assert.ok(html.indexOf('Tobradex') < html.indexOf('Tobramicina 3 mg/g') && html.indexOf('Tobramicina 3 mg/g') < html.indexOf('Aplicar 1 aplicação'));
    assert.ok(!html.includes('3.0mg/g'), 'concentração em pt-BR, sem 3.0mg/g');
});

test('item sem display (digitado à mão ou antigo) continua mostrando só o nome', () => {
    const html = PrescriptionView.getListHTML([{ name: 'Dipirona 500 mg', usage: '1 comprimido', total: '10 comprimidos', catalog: null }]);
    assert.ok(html.includes('Dipirona 500 mg'));
    assert.ok(!html.includes('italic'));
});

test('selos do item: tipo de receita (nome ou código da lista), alto risco e uso hospitalar', () => {
    assert.ok(PrescriptionView.getListHTML([item()]).includes('Receituário Simples'));
    const c3 = PrescriptionView.getListHTML([item({ catalog: { control_type: 'C3', is_high_alert: true, hospital_only: true } })]);
    assert.ok(c3.includes('>C3<'), 'badge com o código da lista');
    assert.ok(c3.includes('Lista C3 (Portaria 344/98)'));
    assert.ok(c3.includes('Alto risco'));
    assert.ok(c3.includes('Uso hospitalar'));
    const none = PrescriptionView.getListHTML([item({ catalog: { control_type: 'B1', is_high_alert: false, hospital_only: false } })]);
    assert.ok(none.includes('>B1<'));
    assert.ok(!none.includes('Alto risco') && !none.includes('Uso hospitalar'));
    assert.ok(!PrescriptionView.getListHTML([{ name: 'X', usage: 'y', catalog: null }]).includes('Receituário Simples'), 'sem catálogo, sem selos');
});

test('impressão: três níveis com classes próprias; não imprime tarja nem registro', () => {
    const html = PrescriptionView.getPrintHTML({ name: 'Maria', birthdate: '', items: [item()] }, { nomeInstituicao: 'UPA' }, { displayName: 'Dr. X' }, 'SIMPLES');
    assert.ok(html.includes('Tobradex') && !html.includes('Tobradex 3 mg/g'));
    assert.ok(html.includes('class="med-pres"') && html.includes('Pomada Oftálmica, Bisnaga 3,5 g'));
    assert.ok(html.includes('class="med-subst"') && html.includes('Tobramicina 3 mg/g + Dexametasona 1 mg/g'));
    assert.ok(!html.includes('Tarja Vermelha') && !html.includes('123'), 'tarja e registro não saem na impressão');
});

test('texto de marca e substâncias passa por escapeHtml', () => {
    const d = buildMedDisplay({ name: '<img src=x onerror=alert(1)>', trade_name: '<b>Marca</b>', concentration: '5 mg', presentation: '"><script>x</script>' });
    const html = PrescriptionView.getListHTML([{ name: 'n', display: d, usage: 'u', catalog: null }]);
    assert.ok(!html.includes('<img src=x') && !html.includes('<script>x') && !html.includes('<b>Marca'));
    const printed = PrescriptionView.getPrintHTML({ name: 'M', birthdate: '', items: [{ name: 'n', display: d, usage: 'u' }] }, {}, {}, 'SIMPLES');
    assert.ok(!printed.includes('<img src=x') && !printed.includes('<script>x') && !printed.includes('<b>Marca'));
});
