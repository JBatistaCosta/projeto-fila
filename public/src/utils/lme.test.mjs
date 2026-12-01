import test from 'node:test';
import assert from 'node:assert/strict';
import { montarLme, faltandoObrigatorios, linhasDeMedicamentos, dataBR, MAX_MEDICAMENTOS } from './lme.js';

test('dataBR converte ISO e mantém texto', () => {
    assert.equal(dataBR('2026-11-26'), '26/11/2026');
    assert.equal(dataBR('26/11/2026'), '26/11/2026');
    assert.equal(dataBR(''), '');
});

test('linhasDeMedicamentos: só itens LME, sem observação, no máximo 6, 6 meses em branco', () => {
    const itens = [{ name: 'Adalimumabe 40 mg' }, { name: 'Dipirona' }, { isObs: true, name: 'obs' }, ...Array.from({ length: 8 }, (_, i) => ({ name: `Med ${i}` }))];
    const l = linhasDeMedicamentos(itens, (i) => i.name !== 'Dipirona');
    assert.equal(l.length, MAX_MEDICAMENTOS);
    assert.equal(l[0].nome, 'Adalimumabe 40 mg');
    assert.deepEqual(l[0].qtdes, ['', '', '', '', '', '']);
});

test('montarLme normaliza e limita', () => {
    const l = montarLme({
        estabelecimento: { cnes: '12.34567-89', nome: ' Clínica ' }, paciente: { nome: ' Maria ', peso: '70,5 kg', altura: '165cm' },
        medicamentos: [{ nome: 'X', qtdes: ['1', '1'] }, { nome: '' }], cid: 'M05.8',
        tratamentoPrevio: { resposta: 'SIM', relato: 'MTX' }, incapaz: { resposta: 'talvez' },
        medico: { nome: 'Dr. A', cns: '898 0012 3456 7890 99', data: '2026-11-26' }, extras: { raca: 'Parda', documentoTipo: 'CPF', documentoNumero: '529.982.247-25' },
    });
    assert.equal(l.estabelecimento.cnes, '1234567');
    assert.equal(l.paciente.peso, '70,5');
    assert.equal(l.paciente.altura, '165');
    assert.equal(l.medicamentos.length, 1);
    assert.equal(l.medicamentos[0].qtdes.length, 6);
    assert.equal(l.incapaz.resposta, '');
    assert.equal(l.medico.cns.length, 15);
    assert.equal(l.paciente.documentoNumero, '52998224725');
});

test('faltandoObrigatorios lista o que falta e some quando completo', () => {
    const vazio = montarLme({});
    const f = faltandoObrigatorios(vazio);
    assert.ok(f.some((x) => x.startsWith('1 -')) && f.some((x) => x.startsWith('9 -')) && f.some((x) => x.startsWith('19 -')) && f.some((x) => x.startsWith('21 -')));
    const completo = montarLme({
        estabelecimento: { cnes: '1234567' }, paciente: { nome: 'M', mae: 'N', peso: '70', altura: '165' },
        medicamentos: [{ nome: 'X', qtdes: ['2'] }], cid: 'M05', anamnese: 'texto',
        tratamentoPrevio: { resposta: 'NAO' }, incapaz: { resposta: 'NAO' },
        medico: { nome: 'Dr', cns: '898001234567890', data: '26/11/2026' }, extras: { raca: 'Branca', documentoTipo: 'CNS', documentoNumero: '700000000000005' },
    });
    assert.deepEqual(faltandoObrigatorios(completo), []);
});

test('incapaz SIM exige responsável', () => {
    const l = montarLme({ incapaz: { resposta: 'SIM' } });
    assert.ok(faltandoObrigatorios(l).includes('13 - Nome do responsável'));
});
