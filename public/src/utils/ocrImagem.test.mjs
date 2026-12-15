import test from 'node:test';
import assert from 'node:assert/strict';
import { corrigirNumeroOcr, limparRotuloPontilhado, textoDaLinha, textoDeBlocos, confiancaDeBlocos } from './ocrImagem.js';
import { prepararTextoLaudo } from './resultadosPdf.js';

const w = (text, x0, x1, confidence = 90) => ({ text, bbox: { x0, x1, y0: 0, y1: 20 }, confidence });

test('números: letras parecidas com dígitos só dentro de números', () => {
    assert.equal(corrigirNumeroOcr('1O,5'), '10,5');
    assert.equal(corrigirNumeroOcr('l2.4'), '12.4');
    assert.equal(corrigirNumeroOcr('Hemoglobina'), 'Hemoglobina');
    assert.equal(corrigirNumeroOcr('OOO'), 'OOO');   // sem nenhum dígito: não mexe
    assert.equal(corrigirNumeroOcr('uUul/mML'), 'µUI/mL');
});

test('rótulos pontilhados lidos como lixo voltam à sigla (VCM, HCM, CHCM, RDW)', () => {
    assert.equal(limparRotuloPontilhado('V.C.Micccceee'), 'VCM:');
    assert.equal(limparRotuloPontilhado('H.C.Micicccc'), 'HCM:');
    assert.equal(limparRotuloPontilhado('C.HLCIMilcccu'), 'CHCM:');
    assert.equal(limparRotuloPontilhado('R.D.IAWiccceaae'), 'RDW:');
    assert.equal(limparRotuloPontilhado('HEMOGLOBINA........:'), 'HEMOGLOBINA........:');
});

test('linha: vão grande entre palavras vira coluna (3 espaços); palavra de confiança 0 não some', () => {
    const t = textoDaLinha([w('Glicose', 0, 70), w('92', 300, 330), w('mg/dL', 400, 460), w('70', 560, 590), w('a', 600, 610), w('99', 620, 650)]);
    assert.equal(t, 'Glicose   92   mg/dL   70 a 99');
});

test('blocos: linhas de cima para baixo, linhas quase na mesma altura se juntam, confiança média', () => {
    const L = (y, words) => ({ bbox: { y0: y, y1: y + 20 }, words });
    const blocks = [{ paragraphs: [{ lines: [L(100, [w('Hematocrito', 0, 100), w('40', 300, 330), w('%', 400, 410)]), L(10, [w('Data', 0, 40), w('da', 45, 60), w('coleta:', 65, 120), w('10/12/2026', 125, 230)])] }] }];
    assert.equal(textoDeBlocos(blocks), 'Data da coleta: 10/12/2026\nHematocrito   40   %');
    assert.equal(confiancaDeBlocos(blocks), 90);
});

test('duas páginas de OCR: rótulo não continua na página seguinte; nome do paciente no fim da linha é achado', () => {
    const pag1 = 'Data da coleta: 10/12/2026\nHemoglobina   13,5   g/dL   12,0 a 16,0\nAnti-HIV 1/2   Nao reagente';
    const pag2 = 'Laboratório Exemplo Fictício\nPaciente: PACIENTE DE TESTE\nData da coleta: 10/12/2026\nTSH   2,10   µUI/mL   0,40 a 4,00';
    const r = prepararTextoLaudo(`${pag1}\n\f\n${pag2}`);
    assert.match(r.texto, /^Anti-HIV 1\/2 Nao reagente$/m);
    assert.equal(r.paciente, 'PACIENTE DE TESTE');
    assert.deepEqual(r.laboratorio, { nome: 'Laboratório Exemplo Fictício', origem: 'texto' });
    assert.match(r.texto, /TSH 2,10/);
});
