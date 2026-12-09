const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./clinicaLembrete');

test('texto: primeiro nome, dia da semana, hora; nada clínico; html escapado', () => {
    const m = L.montarLembrete({ clinicaNome: 'Clínica <Vida>', pacienteNome: 'MARIA DA SILVA', dia: '2026-12-10', inicioMin: 570, profissionalNome: 'Dra. Ana', telefoneClinica: '(85) 3000-0000' });
    assert.match(m.texto, /Olá, Maria!/); assert.match(m.texto, /quinta-feira, 10\/12\/2026, às 09:30/); assert.match(m.texto, /com Dra\. Ana/); assert.match(m.texto, /\(85\) 3000-0000/);
    assert.ok(!/Silva/.test(m.texto), 'só o primeiro nome'); assert.match(m.html, /Clínica &lt;Vida&gt;/); assert.match(m.assunto, /10\/12\/2026 às 09:30/);
    assert.ok(!/consulta|exame|procedimento/i.test(m.texto.replace('atendimento', '')), 'sem tipo');
});
test('máscara e validação do e-mail', () => {
    assert.equal(L.mascararEmail('maria@x.com.br'), 'm***@x.com.br'); assert.equal(L.mascararEmail('x'), '');
    assert.ok(L.emailValido('a@b.co') && !L.emailValido('a@b') && !L.emailValido(''));
});
test('quando não enviar: encaixe, situação, repetição em menos de 10 min', () => {
    const agora = 10_000_000;
    assert.ok(L.motivoNaoEnviar({ situacao: 'agendado', semHorario: true }));
    assert.ok(L.motivoNaoEnviar({ situacao: 'chegou' })); assert.ok(L.motivoNaoEnviar({ situacao: 'cancelado' }));
    assert.equal(L.motivoNaoEnviar({ situacao: 'confirmado', agoraMs: agora }), '');
    assert.ok(L.motivoNaoEnviar({ situacao: 'agendado', lembretes: [{ emMs: agora - 60_000 }], agoraMs: agora }));
    assert.equal(L.motivoNaoEnviar({ situacao: 'agendado', lembretes: [{ emMs: agora - 11 * 60_000 }], agoraMs: agora }), '');
});
