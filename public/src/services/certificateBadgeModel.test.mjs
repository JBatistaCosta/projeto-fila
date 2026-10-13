import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeModel, formatRestante, nomeProvedor, opcoesAtivacao } from './certificateBadgeModel.js';

const NOW = new Date('2026-10-13T12:00:00Z');
const ativo = (extra = {}) => ({ habilitada: true, nuvem: true, certificado: { ativo: true, provedor: 'VIDAAS', certificado: null, expiraEm: new Date(NOW.getTime() + 200 * 60e3).toISOString(), ...extra } });

test('formatRestante', () => {
    assert.equal(formatRestante(30), 'menos de 1 min');
    assert.equal(formatRestante(45 * 60), '45 min');
    assert.equal(formatRestante(3 * 3600), '3 h');
    assert.equal(formatRestante(3 * 3600 + 20 * 60), '3 h 20 min');
    assert.equal(formatRestante(-5), 'menos de 1 min');
});

test('badgeModel: oculto quando a unidade não habilitou; indisponível sem nuvem; inativo; ativo', () => {
    assert.equal(badgeModel(null, NOW).estado, 'oculto');
    assert.equal(badgeModel({ habilitada: false }, NOW).estado, 'oculto');
    assert.equal(badgeModel({ habilitada: true, nuvem: false }, NOW).estado, 'indisponivel');
    assert.equal(badgeModel({ habilitada: true, nuvem: true, certificado: { ativo: false } }, NOW).estado, 'inativo');
    const a = badgeModel(ativo(), NOW);
    assert.equal(a.estado, 'ativo');
    assert.match(a.texto, /Certificado ativo · VIDaaS/);
    assert.match(a.titulo, /restam 3 h 20 min/);
});

test('badgeModel: expira sozinho quando o prazo passa e mostra o certificado quando houver mais de um', () => {
    assert.equal(badgeModel(ativo(), new Date(NOW.getTime() + 201 * 60e3)).estado, 'inativo');
    assert.match(badgeModel(ativo({ certificado: 'Dra Ana A3' }), NOW).titulo, /Dra Ana A3/);
});

test('nomeProvedor e opcoesAtivacao (um item por provedor; por certificado quando há vários)', () => {
    assert.equal(nomeProvedor('vidaas'), 'VIDaaS');
    assert.equal(nomeProvedor('XPTO'), 'XPTO');
    const o = opcoesAtivacao([
        { psc: 'VIDAAS', certificados: [{ alias: 'a1', rotulo: 'Ana A3' }, { alias: 'a2', rotulo: 'Ana A1' }], endpoint: 'u1' },
        { psc: 'SAFEID', certificados: [], endpoint: 'u2' },
        { psc: 'REMOTEID', certificados: [{ alias: 'x', rotulo: 'Único' }], endpoint: 'u3' },
    ]);
    assert.deepEqual(o.map(x => [x.rotulo, x.alias]), [['VIDaaS — Ana A3', 'a1'], ['VIDaaS — Ana A1', 'a2'], ['SafeID', null], ['RemoteID', 'x']]);
});

test('chave de teste: o modelo marca teste e acrescenta o aviso ao balão (ativo e inativo); sem o campo, nada muda', () => {
    const aviso = 'Chave de TESTE da Certillion ativa. Restrições: …';
    const a = badgeModel({ ...ativo(), ambienteTeste: true, avisoTeste: aviso }, NOW);
    assert.equal(a.teste, true);
    assert.ok(a.titulo.includes(aviso));
    const i = badgeModel({ habilitada: true, nuvem: true, certificado: { ativo: false }, ambienteTeste: true }, NOW);
    assert.equal(i.teste, true);
    assert.match(i.avisoTeste, /TESTE/);
    assert.equal(badgeModel(ativo(), NOW).teste, false);
    assert.equal(badgeModel(ativo(), NOW).titulo.includes('TESTE'), false);
});
