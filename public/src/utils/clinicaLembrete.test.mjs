import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as C from './clinicaLembrete.js';
const S = createRequire(import.meta.url)('../../../functions/clinicaLembrete.js');

test('paridade: o texto do WhatsApp é igual ao do e-mail; máscara e validação iguais', () => {
    for (const d of [{ clinicaNome: 'Vida', pacienteNome: 'JOÃO PEDRO SOUZA', dia: '2026-12-10', inicioMin: 570, profissionalNome: 'Dra. Ana', telefoneClinica: '(85) 3000-0000' }, { pacienteNome: '', dia: '2027-01-03', inicioMin: 0 }])
        assert.equal(C.textoLembrete(d), S.montarLembrete(d).texto);
    for (const e of ['maria@x.com', 'x', '', 'a@b']) { assert.equal(C.mascararEmail(e), S.mascararEmail(e)); assert.equal(C.emailValido(e), S.emailValido(e)); }
});
test('número do WhatsApp: com ou sem 55, fixo ou celular, inválido vira vazio', () => {
    assert.equal(C.numeroWhatsapp('(85) 99999-1234'), '5585999991234'); assert.equal(C.numeroWhatsapp('+55 85 99999-1234'), '5585999991234');
    assert.equal(C.numeroWhatsapp('8530001234'), '558530001234'); assert.equal(C.numeroWhatsapp('123'), ''); assert.equal(C.numeroWhatsapp(''), '');
    assert.match(C.linkWhatsapp('85999991234', 'Olá\nTudo bem?'), /^https:\/\/wa\.me\/5585999991234\?text=Ol%C3%A1%0ATudo%20bem%3F$/); assert.equal(C.linkWhatsapp('1', 'x'), '');
    assert.equal(C.mascararTelefone('(85) 99999-1234'), '(85) *****-1234');
});
test('último lembrete em texto', () => {
    assert.equal(C.textoUltimoLembrete([]), '');
    const t = new Date(2026, 11, 10, 14, 5).getTime();
    assert.equal(C.textoUltimoLembrete([{ canal: 'email', emMs: t - 1000 }, { canal: 'whatsapp', emMs: t }]), 'WhatsApp em 10/12 às 14:05');
});
