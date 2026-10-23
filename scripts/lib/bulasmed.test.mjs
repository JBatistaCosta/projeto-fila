import test from 'node:test';
import assert from 'node:assert/strict';
import * as b from './bulasmed.mjs';

const XML = `<?xml version="1.0"?><urlset>
<url><loc>https://www.bulas.med.br/p/bulas-de-medicamentos/1335548/abilify.htm</loc></url>
<url><loc>https://www.bulas.med.br/p/bulas-de-medicamentos/1346118/aceclofenaco-comprimido-100-mg.htm</loc></url>
<url><loc>https://www.bulas.med.br/p/bulas-de-medicamentos/1346123/aceclofenaco-creme-15-mg-g.htm</loc></url>
<url><loc>https://www.bulas.med.br/p/substancias/1460100/trazodona-cloridrato-de.htm</loc></url>
<url><loc>https://www.bulas.med.br/p/laboratorios/1328543/x.htm</loc></url></urlset>`;

test('normalizeSlug', () => {
    assert.equal(b.normalizeSlug('Abilify 10 mg'), 'abilify');
    assert.equal(b.normalizeSlug('Dipirona Sódica (Novalgina)'), 'dipirona-sodica');
    assert.equal(b.normalizeSlug('  AAS Infantil 100mg '), 'aas-infantil');
    assert.equal(b.normalizeSlug(''), '');
});
test('parseSitemap só indexa produtos', () => {
    const i = b.parseSitemap(XML);
    assert.equal(i.total, 3);
    assert.equal(i.porSlug.get('abilify')[0].id, '1335548');
    assert.equal(i.porSlug.get('aceclofenaco').length, 2);
});
test('findCandidates: exato e prefixado', () => {
    const i = b.parseSitemap(XML);
    assert.equal(b.findCandidates({ cmed: { trade_name: 'Abilify 15 mg' } }, i).exatos.length, 1);
    const r = b.findCandidates({ cmed: { name: 'Aceclofenaco' } }, i);
    assert.equal(r.exatos.length, 0);
    assert.equal(r.prefixados.length, 2);
    assert.deepEqual(b.findCandidates({ cmed: {} }, i).exatos, []);
});
test('extractRegMs e regMatches', () => {
    assert.equal(b.extractRegMs('<p>Reg. MS - 1.0180.0279<br />'), '101800279');
    assert.equal(b.extractRegMs('<b>Registro: 1.0573.0187</b>'), '105730187');
    assert.equal(b.extractRegMs('sem registro'), null);
    assert.ok(b.regMatches('1018002790014', '101800279'));
    assert.ok(b.regMatches('1.0180.0279.001-4', '101800279'));
    assert.ok(!b.regMatches('1018002800014', '101800279'));
    assert.ok(!b.regMatches('', '101800279'));
});
test('extractBulaHtml acha o div, limpa script e fecha pela profundidade', () => {
    const miolo = '<p>' + 'texto '.repeat(120) + '</p>';
    const html = `<html><div id="x"><div id="txtContent77"><div>a</div>${miolo}<script>evil()</script></div><div>fora</div></div>`;
    const out = b.extractBulaHtml(html, '77');
    assert.ok(out.includes('texto'));
    assert.ok(!out.includes('evil'));
    assert.ok(!out.includes('fora'));
    assert.equal(b.extractBulaHtml(html, '99'), null);
    assert.equal(b.extractBulaHtml('<div id="txtContent5"><div>curto</div></div>', '5'), null);
});
test('decodeLatin1 e decodeEntities', () => {
    assert.equal(b.decodeLatin1(Buffer.from([0x61, 0xe7, 0xe3, 0x6f])), 'açãο'.replace('ο', 'o'));
    assert.equal(b.toText('<p>a&nbsp;&eacute;&amp;b &#233;</p>'), 'a &eacute;&b é');
});
test('temBula e tentativaRecente', () => {
    assert.ok(b.temBula({ product_specific: { bulasmed_url: 'x' } }));
    assert.ok(!b.temBula({ product_specific: {} }));
    const agora = new Date('2026-10-23T00:00:00Z');
    assert.ok(b.tentativaRecente({ product_specific: { bulasmed_tentativa_em: new Date('2026-10-10T00:00:00Z') } }, agora));
    assert.ok(!b.tentativaRecente({ product_specific: { bulasmed_tentativa_em: new Date('2026-08-01T00:00:00Z') } }, agora));
    assert.ok(!b.tentativaRecente({}, agora));
});
test('planoCasamento', () => {
    const i = b.parseSitemap(XML);
    assert.deepEqual(b.planoCasamento({ cmed: { trade_name: 'Abilify', registro_anvisa: '1018002790014' } }, i).exigeRegistro, true);
    assert.equal(b.planoCasamento({ cmed: { trade_name: 'Abilify' } }, i).aCheckar.length, 1);
    assert.equal(b.planoCasamento({ cmed: { name: 'Aceclofenaco' } }, i).aCheckar.length, 0);
});
