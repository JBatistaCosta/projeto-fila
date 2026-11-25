import test from 'node:test';
import assert from 'node:assert/strict';
import { resumoDeExames, resumoDeReceita } from './resumoDocumento.js';

test('exames de laboratório: itens e notas', () => {
    const r = resumoDeExames('lab', { exams: [{ name: 'Hemograma completo', observation: 'em jejum' }, { name: '' }], justification: 'Check-up', obs: 'Jejum de 12 h' });
    assert.equal(r.titulo, 'Exames solicitados');
    assert.deepEqual(r.itens, [{ t: 'Hemograma completo', d: 'em jejum' }]);
    assert.deepEqual(r.notas, [{ r: 'Indicação clínica', v: 'Check-up' }, { r: 'Observações de coleta', v: 'Jejum de 12 h' }]);
});

test('exames de imagem: lado, incidências, contraste, CID e urgência', () => {
    const r = resumoDeExames('imagem', { urgencia: 'urgente', cid: 'J18.9', justification: 'Tosse', exams: [
        { modality: 'RX', bodyPart: 'Tórax', side: 'N/A', incidences: ['PA', 'Perfil'] },
        { modality: 'TC', bodyPart: 'Crânio', side: 'Bilateral', contrast: 'com', observation: 'Comparar com anterior' },
    ] });
    assert.deepEqual(r.itens[0], { t: 'Radiografia de tórax', d: 'Incidências: PA, Perfil' });
    assert.deepEqual(r.itens[1], { t: 'Tomografia computadorizada de crânio', d: 'Bilateral · Com contraste · Comparar com anterior' });
    assert.equal(r.notas[0].v, 'Urgente');
    assert.ok(r.notas.some((n) => n.r === 'CID-10' && n.v === 'J18.9'));
});

test('receita: medicamentos com posologia e quantidade; observação sem quantidade', () => {
    const r = resumoDeReceita([
        { name: 'Dipirona 500 mg', usage: 'Tomar 1 comprimido de 6/6 h se dor', total: '1 caixa' },
        { isObs: true, name: 'Orientação', usage: 'Beber água' },
    ]);
    assert.equal(r.itens.length, 2);
    assert.equal(r.itens[0].q, '1 caixa');
    assert.match(r.itens[0].t, /Dipirona/);
    assert.equal(r.itens[1].q, undefined);
});
