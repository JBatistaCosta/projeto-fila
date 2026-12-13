import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELOS_INICIAIS } from '../data/modelosDocumentoIniciais.js';
import { idDeRotulo, normalizarModelo, validarModelo, camposCitados, htmlModelo, textoModelo, normalizarValoresModelo, valoresIniciais, duplicarModelo } from './modelosDocumento.js';

const base = {
    nome: 'Declaração simples', titulo: 'declaração',
    campos: [{ rotulo: 'Motivo da consulta', tipo: 'texto' }, { rotulo: 'Data', tipo: 'data' }, { rotulo: 'Retorno', tipo: 'sim' }, { rotulo: 'Turno', tipo: 'lista', opcoes: 'Manhã, Tarde' }],
    corpo: 'Declaro que @{Nome do paciente} ({{motivo_da_consulta}}) em {{data}}. Retorno: {{retorno}}. Turno: {{turno}}.',
};

test('id do campo vem do nome, sem acento nem símbolo', () => {
    assert.equal(idDeRotulo('Motivo da consulta!'), 'motivo_da_consulta');
    assert.equal(idDeRotulo('Observação'), 'observacao');
});

test('normalizar: título em maiúsculas, ids únicos, opções só em lista', () => {
    const m = normalizarModelo({ ...base, campos: [...base.campos, { rotulo: 'Data' }] });
    assert.equal(m.titulo, 'DECLARAÇÃO');
    assert.deepEqual(m.campos.map((c) => c.id), ['motivo_da_consulta', 'data', 'retorno', 'turno', 'data_2']);
    assert.deepEqual(m.campos[3].opcoes, ['Manhã', 'Tarde']); assert.deepEqual(m.campos[0].opcoes, []);
});

test('validação: modelo certo passa; erros comuns são avisados', () => {
    assert.deepEqual(validarModelo(base), []);
    assert.ok(validarModelo({ ...base, nome: '' }).length);
    assert.match(validarModelo({ ...base, corpo: 'Oi {{nao_existe}}' })[0], /não existe/);
    assert.match(validarModelo({ ...base, corpo: 'Oi @{Peso}' })[0], /Variável desconhecida/);
    assert.match(validarModelo({ ...base, campos: [{ rotulo: 'X', tipo: 'lista', opcoes: 'a' }], corpo: 'ok' })[0], /ao menos 2/);
    assert.deepEqual(camposCitados('{{a}} {{ b }} {{a}}'), ['a', 'b']);
});

test('HTML: troca campos e variáveis, escapa tudo, lacuna quando vazio', () => {
    const h = htmlModelo({ ...base, corpo: base.corpo + ' <script>' }, { motivo_da_consulta: 'dor <b>', data: '2026-12-11', retorno: true, turno: 'Tarde' }, { nome: 'ANA & CIA' });
    assert.match(h, /ANA &amp; CIA/); assert.match(h, /dor &lt;b&gt;/); assert.match(h, /11\/12\/2026/); assert.match(h, /Retorno: Sim/); assert.match(h, /Turno: Tarde/);
    assert.ok(!h.includes('<script>'));
    assert.match(htmlModelo(base, {}, {}), /__________/);
});

test('texto simples e valores limpos', () => {
    assert.match(textoModelo(base, { retorno: false, data: '2026-01-02' }, { nome: 'Ana' }), /^DECLARAÇÃO\nDeclaro que Ana/);
    const v = normalizarValoresModelo(base, { turno: 'Noite', data: '02/01/2026', retorno: 'x' });
    assert.equal(v.turno, ''); assert.equal(v.data, ''); assert.equal(v.retorno, false);
    assert.deepEqual(Object.keys(valoresIniciais(base)), ['motivo_da_consulta', 'data', 'retorno', 'turno']);
});

test('duplicar muda o nome e mantém o resto', () => {
    const d = duplicarModelo(base); assert.equal(d.nome, 'Declaração simples (cópia)'); assert.equal(d.campos.length, 4);
});

test('modelos de exemplo: todos válidos, nomes únicos e sem números clínicos', () => {
    assert.ok(MODELOS_INICIAIS.length >= 3);
    assert.equal(new Set(MODELOS_INICIAIS.map((m) => m.nome)).size, MODELOS_INICIAIS.length);
    for (const m of MODELOS_INICIAIS) {
        assert.deepEqual(validarModelo(m), [], m.nome);
        assert.doesNotMatch(m.corpo, /\d+\s*(mg|mmHg|mg\/dL|ml)/i, m.nome);
        const h = htmlModelo(m, valoresIniciais(m), { nome: 'ANA' });
        assert.ok(h.includes('ANA') || !m.corpo.includes('@{Nome do paciente}'));
    }
});
