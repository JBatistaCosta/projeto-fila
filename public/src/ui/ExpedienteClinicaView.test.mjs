import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlConfigAgenda, htmlFormConfig, lerFormConfig, htmlBloqueios, htmlFormBloqueio, lerFormBloqueio, textoAlvo } from './ExpedienteClinicaView.js';

test('cartão: sem expediente explica; com expediente lista a semana começando na segunda; só admin edita', () => {
    const vazio = htmlConfigAgenda({ config: {}, souAdmin: false });
    assert.match(vazio, /qualquer horário/); assert.match(vazio, /20 min/); assert.ok(!vazio.includes('btn-config-agenda'));
    const h = htmlConfigAgenda({ config: { duracaoPadraoMin: 30, expediente: { 1: [{ ini: 480, fim: 720 }, { ini: 840, fim: 1080 }] } }, souAdmin: true });
    assert.match(h, /30 min/); assert.match(h, /08:00–12:00 e 14:00–18:00/); assert.ok(h.indexOf('Segunda') < h.indexOf('Domingo')); assert.ok(h.includes('btn-config-agenda')); assert.match(h, /Fechado/);
});
test('formulário do expediente: preenche e lê de volta', () => {
    const h = htmlFormConfig({ config: { duracaoPadraoMin: 25, expediente: { 1: [{ ini: 480, fim: 720 }] } } });
    assert.ok(h.includes('value="25"') && h.includes('data-exp="1-0-i" value="08:00"') && h.includes('data-exp="1-0-f" value="12:00"') && h.includes('data-exp="1-1-i" value=""'));
    assert.equal((h.match(/type="time"/g) || []).length, 28);
    const campos = { 'cfg-dur': '25', '1-0-i': '08:00', '1-0-f': '12:00' };
    const raiz = { querySelector: (q) => { const m = /data-exp="(.+)"/.exec(q); const k = m ? m[1] : q.slice(1); return { value: campos[k] ?? '' }; } };
    const r = lerFormConfig(raiz);
    assert.equal(r.duracaoPadraoMin, 25); assert.deepEqual(r.dados['1'][0], ['08:00', '12:00']); assert.deepEqual(r.dados['2'][1], ['', '']);
    assert.equal(lerFormConfig({ querySelector: () => ({ value: '' }) }).duracaoPadraoMin, null);
});
test('bloqueios: lista com alvo, dia inteiro, desativado, paginada, escapada', () => {
    const bl = [{ id: 'a', dia: '2026-12-25', inicioMin: 0, fimMin: 1440, alvo: 'clinica', alvoId: '', motivo: 'Natal <b>', ativo: true },
        { id: 'b', dia: '2026-12-10', inicioMin: 600, fimMin: 660, alvo: 'sala', alvoId: 's1', motivo: '', ativo: true },
        { id: 'c', dia: '2026-12-11', inicioMin: 600, fimMin: 660, alvo: 'profissional', alvoId: 'm', motivo: '', ativo: false }];
    const h = htmlBloqueios({ bloqueios: bl, salas: { s1: 'Consultório 1' }, nomes: { m: 'Dra. Ana' }, souAdmin: true });
    assert.match(h, /dia inteiro/); assert.match(h, /Clínica toda/); assert.match(h, /Consultório 1/); assert.match(h, /Natal &lt;b&gt;/); assert.ok(h.includes('data-reativar-bloq="c"') && h.includes('data-desativar-bloq="a"') && h.includes('btn-add-bloq'));
    assert.ok(h.indexOf('25/12/2026') < h.indexOf('10/12/2026') && h.indexOf('10/12/2026') < h.indexOf('desativado'), 'ativos primeiro, mais recentes antes');
    assert.ok(!htmlBloqueios({ bloqueios: bl, souAdmin: false }).includes('btn-add-bloq'));
    const muitos = Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, dia: '2026-12-01', inicioMin: i, fimMin: i + 1, alvo: 'clinica', ativo: true }));
    assert.match(htmlBloqueios({ bloqueios: muitos }), /1–10 de 12/);
    assert.equal(textoAlvo({ alvo: 'sala', alvoId: 'zz' }, {}), 'Sala removida');
});
test('formulário do bloqueio: lê alvo, dia inteiro e horas', () => {
    const h = htmlFormBloqueio({ dia: '2026-12-10', salas: [{ id: 's1', nome: 'C1' }], profissionais: [{ uid: 'm', nome: 'Ana' }] });
    assert.ok(h.includes('bl-inteiro') && h.includes('class="sw"') && h.includes('value="s1"') && h.includes('value="2026-12-10"'));
    const mk = (c, inteiro) => ({ querySelector: (q) => (q === '#bl-inteiro' ? { checked: inteiro } : { value: c[q.slice(1)] ?? '' }) });
    assert.deepEqual(lerFormBloqueio(mk({ 'bl-alvo': 'sala', 'bl-sala': 's1', 'bl-dia': '2026-12-10', 'bl-ini': '10:00', 'bl-fim': '11:30', 'bl-motivo': ' x ' }, false)),
        { dia: '2026-12-10', alvo: 'sala', alvoId: 's1', inicioMin: 600, fimMin: 690, motivo: 'x', ativo: true });
    const i = lerFormBloqueio(mk({ 'bl-alvo': 'clinica', 'bl-dia': '2026-12-25' }, true));
    assert.equal(i.inicioMin, 0); assert.equal(i.fimMin, 1440); assert.equal(i.alvoId, '');
});
