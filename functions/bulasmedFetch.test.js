const test = require('node:test');
const assert = require('node:assert/strict');
const { isBulasmedUrl, parseBulasmedHtml, fetchBulasmed, htmlToText } = require('./bulasmedFetch.js');

const URL_OK = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/1496990/toragesic-sublingual.htm';
const HTML = `<html><body>
<span class="tab active tabProf">Bula do profissional</span>
<div id="txtContent1" class="content"><div class="header2">
<h1 class="pHeader" itemprop="name">Toragesic (Sublingual) <div class="textTitleProfessional">(x)</div></h1>
<div class="lab"><h3 itemprop="manufacturer">EMS SIGMA PHARMA LTDA</h3></div>
<div class="date">Atualizado em 07/11/2025</div></div>
<article itemprop="articleBody"><h2>INDICA&Ccedil;&Otilde;ES</h2><p>Dor&nbsp;aguda<br/>forte</p><script>x()</script></article>
</body></html>`;

test('só aceita endereços de bula do BulasMed', () => {
    assert.equal(isBulasmedUrl(URL_OK), true);
    for (const u of ['https://example.com/x.htm', URL_OK + '?x=1', URL_OK.replace('www.bulas.med.br', 'bulas.med.br.evil.com'),
        'http://www.bulas.med.br/p/bulas-de-medicamentos/bula/1/a.htm', null, 42]) {
        assert.equal(isBulasmedUrl(u), false, String(u));
    }
});

test('interpreta página: texto, data, fabricante e tipo', () => {
    const p = parseBulasmedHtml(HTML);
    assert.equal(p.bulaDate, '2025-11-07');
    assert.equal(p.manufacturer, 'EMS SIGMA PHARMA LTDA');
    assert.equal(p.audience, 'profissional');
    assert.match(p.text, /INDICAÇÕES/);
    assert.match(p.text, /Dor aguda\nforte/);
    assert.doesNotMatch(p.text, /x\(\)/);
});

test('página sem artigo devolve null; entidades numéricas funcionam', () => {
    assert.equal(parseBulasmedHtml('<html></html>'), null);
    assert.equal(htmlToText('a&#176;C &amp; b'), 'a°C & b');
});

test('fetch decodifica ISO-8859-1 e recusa url estranha sem tocar a rede', async () => {
    const bytes = Buffer.from(HTML.replace('INDICA&Ccedil;&Otilde;ES', 'Indicação'), 'latin1');
    const fake = async () => ({ ok: true, status: 200, headers: { get: () => 'text/html; charset=ISO-8859-1' }, arrayBuffer: async () => bytes });
    const r = await fetchBulasmed(URL_OK, fake);
    assert.match(r.text, /Indicação/);
    await assert.rejects(() => fetchBulasmed('https://evil.test/a.htm', () => { throw new Error('rede'); }), /não é de uma bula/);
});
