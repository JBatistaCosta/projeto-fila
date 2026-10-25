import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pdfParaTexto, textoDaPagina } from './pdfTexto.js';
import { parseBulaAnvisa } from './anvisaPdf.js';

const req = createRequire(new URL('../../../functions/package.json', import.meta.url));

async function pdfDeTeste(linhas) {
    const { PDFDocument, StandardFonts } = req('pdf-lib');
    const doc = await PDFDocument.create();
    const fonte = await doc.embedFont(StandardFonts.Helvetica);
    let pagina = doc.addPage([595, 842]);
    let y = 800;
    for (const l of linhas) {
        if (y < 40) { pagina = doc.addPage([595, 842]); y = 800; }
        pagina.drawText(l, { x: 40, y, size: 10, font: fonte });
        y -= 14;
    }
    return await doc.save();
}

test('textoDaPagina junta itens e respeita hasEOL', () => {
    assert.equal(textoDaPagina([{ str: 'a', hasEOL: false }, { str: 'b', hasEOL: true }, { str: 'c' }]), 'ab\nc');
    assert.equal(textoDaPagina(null), '');
});

test('PDF real gerado no teste: texto extraído alimenta o leitor de bulas', async () => {
    const pdfjs = await import(new URL('../../../functions/node_modules/pdfjs-dist/legacy/build/pdf.mjs', import.meta.url));
    const corpo = 'Texto da seção com informações clínicas suficientes para passar do mínimo.';
    const bytes = await pdfDeTeste([
        'MEDTESTE', 'I - IDENTIFICACAO DO MEDICAMENTO', 'Nome comercial: MedTeste', corpo,
        'II - INFORMACOES TECNICAS AOS PROFISSIONAIS DE SAUDE', '1. INDICACOES', corpo,
        '2. CONTRAINDICACOES', corpo, '3. POSOLOGIA E MODO DE USAR', corpo,
        'III - DIZERES LEGAIS', 'Registro: 1.2345.0678', 'Registrado por:', 'Lab Teste Ltda.',
        'Esta bula foi aprovada pela Anvisa em 05/10/2026.',
    ]);
    const texto = await pdfParaTexto(bytes, pdfjs);
    const r = parseBulaAnvisa(texto, 'medteste.pdf');
    assert.deepEqual(r.registros, ['123450678']);
    assert.equal(r.bula_date, '2026-10-05');
    assert.equal(r.name, 'MedTeste');
    assert.equal(r.manufacturer, 'Lab Teste Ltda.');
    assert.ok(r.sections.some((s) => s.title === '1. INDICACOES' || /INDICA/.test(s.title)));
});

test('PDF sem texto (página em branco) dá erro claro', async () => {
    const pdfjs = await import(new URL('../../../functions/node_modules/pdfjs-dist/legacy/build/pdf.mjs', import.meta.url));
    const { PDFDocument } = req('pdf-lib');
    const doc = await PDFDocument.create(); doc.addPage([200, 200]);
    const bytes = await doc.save();
    await assert.rejects(() => pdfParaTexto(bytes, pdfjs), /sem texto/);
});
