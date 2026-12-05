const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./envioLinks.js');

const pdf = Buffer.from('%PDF-1.3\nabc').toString('base64');

test('token: 43 caracteres, único e id do banco é hash', () => {
    const a = L.novoToken(), b = L.novoToken();
    assert.ok(L.tokenValido(a)); assert.notEqual(a, b);
    assert.equal(L.idDoToken(a).length, 64);
    assert.ok(!L.idDoToken(a).includes(a));
    assert.equal(a.length, 10);
    assert.ok(L.tokenValido('A'.repeat(43)), 'link antigo continua valendo');
    assert.equal(L.tokenValido('curto'), false);
    assert.equal(L.linkDoToken(a), L.BASE_URL + a);
});

test('senha: 4 caracteres sem ambíguos, normaliza e confere sem guardar o texto', () => {
    for (let i = 0; i < 200; i++) {
        const x = L.novaSenha();
        assert.match(x, /^[2-9A-HJKMNP-Z]{4}$/);
        assert.ok(!/[01OIL]/.test(x));
    }
    assert.equal(L.normalizarSenha(' ab-c9 '), 'ABC9');
    assert.equal(L.senhaValida('ab3'), false);
    assert.equal(L.senhaValida('ab3k'), true);
    const h = L.hashCodigo('K7M4');
    assert.equal(JSON.stringify(h).includes('K7M4'), false);
    assert.equal(L.conferirCodigo('k7m4', h), true);
    assert.equal(L.conferirCodigo('K7M5', h), false);
    assert.equal(L.conferirCodigo('', h), false);
});

test('validade: padrão 7 dias, máximo 30', () => {
    assert.equal(L.diasValidos(undefined), 7);
    assert.equal(L.diasValidos(90), 7);
    assert.equal(L.diasValidos(14), 14);
    assert.equal(L.expiraEm(1, 0), 86400000);
});

test('validarCriacao: pedido bom e problemas', () => {
    assert.deepEqual(L.validarCriacao({ tipo: 'receita', pdfBase64: pdf, email: 'a@b.com' }), []);
    assert.ok(L.validarCriacao({ tipo: 'x', pdfBase64: '' }).length >= 2);
    assert.match(L.validarCriacao({ tipo: 'receita', pdfBase64: Buffer.from('not pdf').toString('base64') })[0], /não é um PDF/);
    assert.match(L.validarCriacao({ tipo: 'receita', pdfBase64: pdf, email: 'ruim' })[0], /E-mail/);
    const grande = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(L.MAX_PDF_BYTES)]).toString('base64');
    assert.match(L.validarCriacao({ tipo: 'receita', pdfBase64: grande })[0], /grande/);
});

test('situação do link', () => {
    const base = { expiraEm_ms: 1000, tentativasErradas: 0 };
    assert.equal(L.situacao(base, 500), 'ok');
    assert.equal(L.situacao(base, 1000), 'expirado');
    assert.equal(L.situacao({ ...base, revogado: true }, 500), 'revogado');
    assert.equal(L.situacao({ ...base, tentativasErradas: 5 }, 500), 'bloqueado');
    assert.equal(L.situacao(null), 'inexistente');
});

test('e-mail: link e senha; sem medicamento nem PDF', () => {
    const m = L.montarEmail({ tipo: 'receita', pacienteNome: 'MARIA DA SILVA', medicoNome: 'Dr. <João>', link: 'https://x/d/abc', senha: 'K7M4', expiraEm_ms: Date.UTC(2026, 10, 28, 15) });
    assert.match(m.assunto, /receita/);
    assert.match(m.html, /Olá, MARIA!/);
    assert.match(m.html, /&lt;João&gt;/);
    assert.match(m.html, /https:\/\/x\/d\/abc/);
    assert.match(m.html, /28\/11\/2026/);
    assert.match(m.html, /K7M4/);
    assert.ok(!/Silva/i.test(m.html), 'só o primeiro nome');
});

test('validarResumo: só texto simples, com limites; vazio vira null', () => {
    assert.equal(L.validarResumo(null), null);
    assert.equal(L.validarResumo({ itens: [], notas: [] }), null);
    assert.equal(L.validarResumo('texto'), null);
    const r = L.validarResumo({ titulo: 'Exames', itens: [{ t: '  Hemograma ', d: 'jejum', extra: 'x' }, { t: '' }, { t: 'a'.repeat(500) }], notas: [{ r: 'CID', v: 'J18.9' }, { r: 'x', v: '' }] });
    assert.deepEqual(r.itens[0], { t: 'Hemograma', d: 'jejum', q: '' });
    assert.equal(r.itens.length, 2);
    assert.equal(r.itens[1].t.length, 200);
    assert.deepEqual(r.notas, [{ r: 'CID', v: 'J18.9' }]);
    assert.equal(L.validarResumo({ itens: Array.from({ length: 300 }, () => ({ t: 'x' })) }).itens.length, 120);
});

test('esquema é um tipo de documento válido', () => {
    const pdf = Buffer.from('%PDF-1.4 teste').toString('base64');
    assert.deepEqual(L.validarCriacao({ tipo: 'esquema', pdfBase64: pdf }), []);
});
