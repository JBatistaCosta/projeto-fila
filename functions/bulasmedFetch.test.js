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

test('triagem: recorta só as seções clínicas e cai para o texto inteiro se não reconhecer o modelo', () => {
    const { selectSensitiveSections } = require('./bulasmedFetch.js');
    const bula = ['IDENTIFICAÇÃO DO MEDICAMENTO', 'Dipirona 500 mg', 'RESULTADOS DE EFICÁCIA', 'estudo longo...',
        'INDICAÇÕES', 'Dor e febre', 'CONTRAINDICAÇÕES', 'Alergia', 'POSOLOGIA E MODO DE USAR', '1 comprimido 6/6h',
        'CUIDADOS DE ARMAZENAMENTO DO MEDICAMENTO', 'Guardar fresco', 'DIZERES LEGAIS', 'MS 1.234'].join('\n');
    const r = selectSensitiveSections(bula);
    assert.equal(r.filtered, true);
    assert.match(r.text, /Dor e febre/);
    assert.match(r.text, /6\/6h/);
    assert.match(r.text, /Guardar fresco/);   // armazenamento alimenta product_specific.storage
    assert.doesNotMatch(r.text, /estudo longo|MS 1\.234/);
    const paciente = 'PARA QUE ESTE MEDICAMENTO É INDICADO?\nDor.\nCOMO DEVO USAR ESTE MEDICAMENTO?\n1 comprimido.';
    const r2 = selectSensitiveSections(paciente);
    assert.equal(r2.filtered, false);
    assert.equal(r2.text, paciente);
});

test('na bula do paciente segue para a do profissional (mais um pedido) e cai para o paciente se falhar', async () => {
    const PAC = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/1347108/toragesic-sublingual.htm';
    const pagina = (aba, texto) => `<html><body>${aba}<div class="date">Atualizado em 01/02/2024</div>
<article itemprop="articleBody"><h2>INDICAÇÕES</h2><p>${texto}</p></article></body></html>`;
    const htmlPac = pagina(`<span class="tab active tabPat">Bula do paciente</span><a href="${URL_OK}" class="tab tabProf">Bula do profissional</a>`, 'texto do paciente');
    const htmlPro = pagina('<span class="tab active tabProf">Bula do profissional</span>', 'texto do profissional');
    const resp = (html) => ({ ok: true, status: 200, headers: { get: () => 'text/html; charset=utf-8' }, arrayBuffer: async () => Buffer.from(html) });
    const chamadas = [];
    const fake = async (u) => { chamadas.push(u); return resp(u === PAC ? htmlPac : htmlPro); };
    let r = await fetchBulasmed(PAC, fake);
    assert.equal(r.audience, 'profissional');
    assert.equal(r.url, URL_OK);
    assert.equal(chamadas.length, 2);
    r = await fetchBulasmed(PAC, async (u) => { if (u === URL_OK) throw new Error('fora do ar'); return resp(htmlPac); });
    assert.equal(r.audience, 'paciente');
    assert.equal(r.url, PAC);
    r = await fetchBulasmed(PAC, fake, { preferProfessional: false });
    assert.equal(r.audience, 'paciente');
});

test('o link da aba do profissional só vale se for endereço de bula do BulasMed', () => {
    const html = `<a href="https://evil.test/x.htm" class="tab tabProf">Prof</a><article itemprop="articleBody"><p>texto</p></article>`;
    assert.equal(parseBulasmedHtml(html).professionalUrl, null);
});

test('banco de bulas: divide por seções sem perder texto e monta o documento com apelido do link do paciente', () => {
    const { splitSections, buildBulaDocument, bulaIdFromUrl } = require('./bulasmedFetch.js');
    const bula = ['Toragesic', 'IDENTIFICAÇÃO DO MEDICAMENTO', 'cetorolaco 10 mg', 'INDICAÇÕES', 'Dor aguda',
        'CONTRAINDICAÇÕES', 'Alergia', 'DIZERES LEGAIS', 'MS 1.234'].join('\n');
    const sec = splitSections(bula);
    assert.deepEqual(sec.map((x) => x.title), ['Início', 'IDENTIFICAÇÃO DO MEDICAMENTO', 'INDICAÇÕES', 'CONTRAINDICAÇÕES', 'DIZERES LEGAIS']);
    assert.equal(sec.find((x) => x.title === 'INDICAÇÕES').text, 'Dor aguda');
    assert.deepEqual(splitSections('texto simples do paciente'), [{ title: 'Bula', text: 'texto simples do paciente' }]);
    assert.equal(bulaIdFromUrl(URL_OK), '1496990');
    assert.equal(bulaIdFromUrl('https://evil.test/1/a.htm'), null);
    const PAC = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/1347108/toragesic-sublingual.htm';
    const { id, data } = buildBulaDocument({ url: URL_OK, requestedUrl: PAC, text: bula, name: 'Toragesic', audience: 'profissional', bulaDate: '2025-11-07', manufacturer: 'EMS' });
    assert.equal(id, '1496990');
    assert.deepEqual(data.aliases, ['1347108']);
    assert.equal(data.source, 'bulasmed');
    assert.equal(data.sections.length, 5);
});

test('número do glossário do BulasMed (<sup class="tip">) some; sobrescrito comum e doses ficam', () => {
    // trecho real da bula do Venclexta (bulas.med.br/p/bulas-de-medicamentos/bula/1366288/venclexta.htm)
    const html = '<p>Venclexta&reg; em monoterapia est&aacute; indicado para o tratamento da <span tip="" tipWidth="450" class="postTip word_cnt_8587418_41">Leucemia</span><sup class="tip" onclick="document.location.hash=\'#tooltip_leucemia\'; return false;">1</sup> Linfoc&iacute;tica Cr&ocirc;nica (LLC)</p>'
        + '<p>inibidor de receptor de <span class="postTip word_cnt_8587418_64">c&eacute;lula</span><sup class="tip" onclick="document.location.hash=\'#tooltip_celula\'; return false;">2</sup> B (BCRi); dose de 400 mg; 1,5 m<sup>2</sup></p>';
    const txt = htmlToText(html);
    assert.match(txt, /tratamento da Leucemia Linfocítica Crônica/);
    assert.match(txt, /receptor de célula B \(BCRi\)/);
    assert.ok(!/Leucemia 1|célula 2/.test(txt));
    assert.match(txt, /400 mg/);
    assert.match(txt, /m 2/);
});

test('tabela: células da linha ficam separadas por " | " e cada linha na sua linha', () => {
    const t = htmlToText('<table><tr><th>Idade</th><th>Dose</th></tr><tr><td>Adulto</td><td>400 mg</td></tr></table>');
    assert.equal(t, 'Idade | Dose\nAdulto | 400 mg');
});

// ── Site novo do BulasMed (dez/2026): /bula/<nome>, UTF-8, endereços antigos redirecionam ──────────
const HTML_NOVO = (slug, { pro = false, extra = '' } = {}) => `<html><head><link rel="canonical" href="https://www.bulas.med.br/bula/${slug}"/></head><body>
<main><h1 id="bula-titulo">Tylenol Gotas</h1><a href="/laboratorio/janssen">JANSSEN-CILAG FARMACÊUTICA LTDA</a><span>L7623</span>
<div class="band${pro ? ' pro' : ''}"><span>Bula do ${pro ? 'profissional de saúde' : 'paciente'}</span><time dateTime="2019-08-13">Atualizado em <!-- -->13/08/2019</time></div>
<div class="bula-body num"><h2>IDENTIFICAÇÃO DO MEDICAMENTO</h2><p>TYLENOL® Gotas<br>paracetamol</p>
<h3>COMPOSIÇÃO</h3><p>Cada mL (14 a 16 gotas) contém:</p><div class="tw"><table><tbody><tr><td>paracetamol</td><td>200 mg (13,3 mg/gota)</td></tr></tbody></table></div></div>
${extra}</main></body></html>`;

test('site novo: lê nome, laboratório, data, tipo e o corpo da bula (com tabela dentro)', () => {
    const p = parseBulasmedHtml(HTML_NOVO('tylenol-gotas'));
    assert.equal(p.name, 'Tylenol Gotas');
    assert.equal(p.manufacturer, 'JANSSEN-CILAG FARMACÊUTICA LTDA');
    assert.equal(p.bulaDate, '2019-08-13');
    assert.equal(p.audience, 'paciente');
    assert.equal(p.idNum, '7623');
    assert.match(p.text, /Cada mL \(14 a 16 gotas\) contém/);
    assert.match(p.text, /paracetamol \| 200 mg \(13,3 mg\/gota\)/);
    assert.equal(parseBulasmedHtml(HTML_NOVO('tylenol-infantil-profissional', { pro: true })).audience, 'profissional');
});

test('site novo: tenta SEMPRE a bula do profissional da PRÓPRIA página (nome + "-profissional"), nunca a de outra bula listada ao lado', () => {
    const outras = '<a href="/bula/tylenol-infantil-profissional">outra</a>';
    assert.equal(parseBulasmedHtml(HTML_NOVO('tylenol-gotas', { extra: outras })).professionalUrl, 'https://www.bulas.med.br/bula/tylenol-gotas-profissional');
    assert.equal(parseBulasmedHtml(HTML_NOVO('tylenol-gotas-profissional', { pro: true })).professionalUrl, null);
});

test('site novo: prefere a do profissional e cai para a do paciente se ela não existir (404)', async () => {
    const PAC = 'https://www.bulas.med.br/bula/tylenol-gotas';
    const PRO = PAC + '-profissional';
    const resp = (html, status = 200) => ({ ok: status === 200, status, headers: { get: () => 'text/html; charset=utf-8' }, arrayBuffer: async () => Buffer.from(html) });
    let r = await fetchBulasmed(PAC, async (u) => (u === PRO ? resp(HTML_NOVO('tylenol-gotas-profissional', { pro: true })) : resp(HTML_NOVO('tylenol-gotas'))));
    assert.equal(r.audience, 'profissional');
    r = await fetchBulasmed(PAC, async (u) => (u === PRO ? resp('', 404) : resp(HTML_NOVO('tylenol-gotas'))));
    assert.equal(r.audience, 'paciente');
});

test('fetch segue o redirecionamento do endereço antigo só dentro do site e guarda o endereço antigo (id do banco não muda)', async () => {
    const antigo = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/7623/tylenol-gotas.htm';
    const resp = (url, html) => ({ ok: true, status: 200, url, headers: { get: () => 'text/html; charset=utf-8' }, arrayBuffer: async () => Buffer.from(html) });
    const r = await fetchBulasmed(antigo, async (u, opts) => { assert.equal(opts.redirect, 'follow'); return resp('https://www.bulas.med.br/bula/tylenol-gotas', HTML_NOVO('tylenol-gotas')); });
    assert.equal(r.url, antigo);
    assert.match(r.text, /13,3 mg\/gota/);
    await assert.rejects(() => fetchBulasmed(antigo, async () => resp('https://evil.test/x', HTML_NOVO('x'))), /fora do site/);
});

test('o User-Agent não leva e-mail a menos que BULASMED_CONTATO seja definido', async () => {
    let ua = '';
    await fetchBulasmed('https://www.bulas.med.br/bula/tylenol-gotas', async (u, opts) => { ua = opts.headers['User-Agent']; return { ok: true, status: 200, url: u, headers: { get: () => 'text/html; charset=utf-8' }, arrayBuffer: async () => Buffer.from(HTML_NOVO('tylenol-gotas')) }; });
    assert.doesNotMatch(ua, /@/);
});
