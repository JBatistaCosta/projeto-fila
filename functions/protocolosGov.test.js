const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./protocolosGov.js');

const resp = (corpo, status = 200) => ({ ok: status < 400, status, text: async () => corpo, arrayBuffer: async () => Buffer.from(corpo) });

test('só aceita PDFs do gov.br (Saúde/Conitec)', () => {
    assert.ok(P.urlPermitida('https://www.gov.br/saude/pt-br/assuntos/pcdt/a/acromegalia.pdf'));
    assert.ok(P.urlPermitida('https://www.gov.br/conitec/pt-br/midias/protocolos/x.pdf'));
    assert.ok(!P.urlPermitida('https://evil.com/a.pdf'));
    assert.ok(!P.urlPermitida('http://www.gov.br/saude/pt-br/assuntos/pcdt/a/x.pdf'));
    assert.ok(!P.urlPermitida('https://www.gov.br/saude/pt-br/assuntos/pcdt/a/x.pdf?x=1'));
    assert.ok(!P.urlPermitida('https://www.gov.br.evil.com/saude/pt-br/assuntos/pcdt/a/x.pdf'));
});

test('listar: acha PDFs da letra e de pastas; pára se bloquear', async () => {
    const raiz = 'https://www.gov.br/saude/pt-br/assuntos/pcdt/a';
    const paginas = {
        [raiz]: `<a href="${raiz}/acromegalia.pdf/view">x</a><a href="${raiz}/artrite-reumatoide">p</a><a href="${raiz}/a/RSS">r</a>`,
        [`${raiz}/artrite-reumatoide`]: `<a href="${raiz}/artrite-reumatoide-portaria.pdf/view">y</a>`,
    };
    const r = await P.listar({ letra: 'a' }, { fetchFn: async (u) => resp(paginas[u] || '', paginas[u] ? 200 : 404), espera: 0 });
    assert.deepEqual(r.itens.map((i) => i.nome), ['acromegalia', 'artrite reumatoide portaria']);
    await assert.rejects(P.listar({ letra: 'a' }, { fetchFn: async () => resp('', 403), espera: 0 }), P.Bloqueio);
    await assert.rejects(P.listar({ letra: '1' }), /Letra/);
});

test('baixar: confere PDF e tamanho', async () => {
    const url = 'https://www.gov.br/saude/pt-br/assuntos/pcdt/a/acromegalia.pdf';
    const ok = await P.baixar({ url }, { fetchFn: async (u) => { assert.ok(u.endsWith('/@@display-file/file')); return resp('%PDF-1.4 abc'); } });
    assert.equal(ok.nome, 'acromegalia'); assert.ok(ok.base64);
    await assert.rejects(P.baixar({ url }, { fetchFn: async () => resp('<html>') }), /PDF/);
    await assert.rejects(P.baixar({ url: 'https://x.com/a.pdf' }), /não permitido/);
});
