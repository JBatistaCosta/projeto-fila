const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./envioLinks.js');

const pdf = Buffer.from('%PDF-1.3\nabc').toString('base64');

test('token: 43 caracteres, único e id do banco é hash', () => {
    const a = L.novoToken(), b = L.novoToken();
    assert.ok(L.tokenValido(a)); assert.notEqual(a, b);
    assert.equal(L.idDoToken(a).length, 64);
    assert.ok(!L.idDoToken(a).includes(a));
    assert.equal(L.tokenValido('curto'), false);
    assert.equal(L.linkDoToken(a), L.BASE_URL + a);
});

test('código: normaliza, valida e confere sem guardar o texto', () => {
    assert.equal(L.normalizarCodigo('12/03/2015'), '12032015');
    assert.equal(L.codigoValido('123'), false);
    assert.equal(L.codigoValido('12/03/2015'), true);
    assert.match(L.codigoAleatorio(), /^\d{6}$/);
    const h = L.hashCodigo('12/03/2015');
    assert.equal(JSON.stringify(h).includes('12032015'), false);
    assert.equal(L.conferirCodigo('12032015', h), true);
    assert.equal(L.conferirCodigo('12/03/2015', h), true);
    assert.equal(L.conferirCodigo('12032016', h), false);
    assert.equal(L.conferirCodigo('', h), false);
});

test('validade: padrão 7 dias, máximo 30', () => {
    assert.equal(L.diasValidos(undefined), 7);
    assert.equal(L.diasValidos(90), 7);
    assert.equal(L.diasValidos(14), 14);
    assert.equal(L.expiraEm(1, 0), 86400000);
});

test('validarCriacao: pedido bom e problemas', () => {
    assert.deepEqual(L.validarCriacao({ tipo: 'receita', codigo: '123456', pdfBase64: pdf, email: 'a@b.com' }), []);
    assert.ok(L.validarCriacao({ tipo: 'x', codigo: '1', pdfBase64: '' }).length >= 3);
    assert.match(L.validarCriacao({ tipo: 'receita', codigo: '123456', pdfBase64: Buffer.from('not pdf').toString('base64') })[0], /não é um PDF/);
    assert.match(L.validarCriacao({ tipo: 'receita', codigo: '123456', pdfBase64: pdf, email: 'ruim' })[0], /E-mail/);
    const grande = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(L.MAX_PDF_BYTES)]).toString('base64');
    assert.match(L.validarCriacao({ tipo: 'receita', codigo: '123456', pdfBase64: grande })[0], /grande/);
});

test('situação do link', () => {
    const base = { expiraEm_ms: 1000, tentativasErradas: 0 };
    assert.equal(L.situacao(base, 500), 'ok');
    assert.equal(L.situacao(base, 1000), 'expirado');
    assert.equal(L.situacao({ ...base, revogado: true }, 500), 'revogado');
    assert.equal(L.situacao({ ...base, tentativasErradas: 5 }, 500), 'bloqueado');
    assert.equal(L.situacao(null), 'inexistente');
});

test('e-mail: só link e aviso; sem código, medicamento nem PDF', () => {
    const m = L.montarEmail({ tipo: 'receita', pacienteNome: 'MARIA DA SILVA', medicoNome: 'Dr. <João>', link: 'https://x/d/abc', expiraEm_ms: Date.UTC(2026, 10, 28, 15) });
    assert.match(m.assunto, /receita/);
    assert.match(m.html, /Olá, MARIA!/);
    assert.match(m.html, /&lt;João&gt;/);
    assert.match(m.html, /https:\/\/x\/d\/abc/);
    assert.match(m.html, /28\/11\/2026/);
    assert.ok(!/Silva/i.test(m.html), 'só o primeiro nome');
});
