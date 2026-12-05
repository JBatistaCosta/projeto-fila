import test from 'node:test';
import assert from 'node:assert/strict';
import { parseComando } from './comandoPosologia.js';

test('1cp vo 8/8h 7d', () => {
    const r = parseComando('1cp vo 8/8h 7d');
    assert.deepEqual(r.desconhecidos, []);
    assert.deepEqual(r.erros, []);
    assert.equal(r.frase, 'Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias.');
});

test('apelidos e ordem livre, SOS com condição', () => {
    const r = parseComando('5 ml VO q6h por 3 dias ?febre');
    assert.equal(r.frase, 'Tomar 5 mL por via oral, de 6/6 horas, por 3 dias, se febre.');
    assert.equal(parseComando('500mg ev 12/12h').posology.dose.unit, 'mg');
    assert.equal(parseComando('1 cp vo sos se dor').posology.condition, 'dor');
});

test('momento, contínuo, vírgula e meio comprimido, nota', () => {
    const r = parseComando('½ cp vo 12/12h apos uc #tomar_com_agua');
    assert.equal(r.frase, 'Tomar 0,5 comprimido por via oral, de 12/12 horas, após as refeições, uso contínuo. Tomar com agua.');
    assert.equal(parseComando('1,5ml vo 2x 5d').posology.dose.qty, '1,5');
    assert.equal(parseComando('1cp vo 1x/sem uc').posology.frequency.kind, 'weekly');
});

test('o que não é entendido volta como desconhecido e faltas viram erros', () => {
    const r = parseComando('1cp vo 8/8h banana');
    assert.deepEqual(r.desconhecidos, ['banana']);
    assert.ok(parseComando('vo 8/8h').erros.some((e) => /dose/.test(e)));
    assert.ok(parseComando('1cp 8/8h').erros.some((e) => /via/.test(e)));
    assert.equal(parseComando('').posology, null);
});
