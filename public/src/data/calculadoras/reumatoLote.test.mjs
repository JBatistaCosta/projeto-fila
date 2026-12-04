import test from 'node:test';
import assert from 'node:assert/strict';
import { calculadoraPorId } from './index.js';
import { calcular } from '../../utils/calculadoras.js';

const cls = (v) => calcular(calculadoraPorId('miopatias-2017'), v).extras.find(e => e.rotulo === 'Classificação').texto;
test('miopatias 2017: cortes sem e com biópsia', () => {
    assert.match(cls({ idade: '45', msup: true, heliotropo: true, jo1: true }), /definitiva/);          // 9,8 sem biópsia
    assert.match(cls({ idade: '30', sinal: true, enzimas: true }), /provável/);                          // 5,9 sem biópsia
    assert.match(cls({ idade: '45', enzimas: true, perifascicular: true }), /Não classificado/);         // biópsia desmarcada: só 3,4
    assert.match(cls({ idade: '45', biopsia: true, enzimas: true, perifascicular: true, perimisial: true }), /provável/);   // 6,7 com biópsia
    assert.match(cls({ idade: '45', biopsia: true, enzimas: true, perifascicular: true, jo1: true }), /definitiva/);          // 9,1 (2,2+1,4+1,9+3,8) ≥ 8,7
});
test('IgG4: só o maior item de cada domínio conta (um campo por domínio)', () => {
    const c = calculadoraPorId('igg4-2019');
    const r = calcular(c, { entrada: true, pancreas: 'biliar', rim: 'cortex' });
    assert.equal(r.total, 29);
});

const sub = (v) => calcular(calculadoraPorId('miopatias-2017'), v).extras.find(e => e.rotulo.startsWith('Subtipo'))?.texto;
test('miopatias 2017: árvore de subclassificação (Figura 2)', () => {
    assert.equal(sub({ idade: '45', msup: true, heliotropo: true, jo1: true }), 'Dermatomiosite');
    assert.match(sub({ idade: '45', heliotropo: true, sinal: true, jo1: true, enzimas: true }), /^Dermatomiosite amiopática/);
    assert.equal(sub({ idade: '12', sinal: true, heliotropo: true, msup: true, jo1: true }), 'Dermatomiosite juvenil');
    assert.match(sub({ idade: '12', msup: true, minf: true, jo1: true, enzimas: true, pescoco: true, proxdist: true, disfagia: true }) || '', /^Miosite juvenil/);
    assert.match(sub({ idade: '60', msup: true, minf: true, pescoco: true, jo1: true, enzimas: true, proxdist: true, disfagia: true }), /^Polimiosite/);
    assert.equal(sub({ idade: '60', biopsia: true, msup: true, minf: true, pescoco: true, enzimas: true, vacuolos: true, perimisial: true }), 'Miosite com corpos de inclusão');
    assert.equal(sub({ idade: '60', msup: true, minf: true, pescoco: true, jo1: true, enzimas: true, proxdist: true, flexoresDedos: true, semResposta: true }), 'Miosite com corpos de inclusão');
    assert.match(sub({ idade: '60', msup: true, minf: true, pescoco: true, jo1: true, enzimas: true, proxdist: true, flexoresDedos: true }), /^Polimiosite/);   // sem a falta de resposta, não é IBM
    assert.match(sub({ idade: '30', sinal: true, enzimas: true }), /^Dermatomiosite amiopática/);   // 5,9: provável, então o subtipo aparece
    assert.equal(sub({ idade: '30', enzimas: true, disfagia: true }), undefined);                    // 3,3: abaixo do corte, sem subtipo
});
