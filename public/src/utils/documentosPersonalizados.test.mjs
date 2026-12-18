import test from 'node:test';
import assert from 'node:assert/strict';
import { TIPOS_DOCUMENTO, acharTipo, valoresPadrao, normalizarValores, validarValores, temposDe, montarGrade, htmlDocumento, textoDocumento, registroDocumento, campoVisivel } from './documentosPersonalizados.js';

test('os dois documentos da 1ª entrega existem e têm campos com padrão', () => {
    assert.deepEqual(TIPOS_DOCUMENTO.map((t) => t.id), ['curva-glicemica', 'curva-pressorica', 'acompanhamento-glicemia-pa']);
    for (const t of TIPOS_DOCUMENTO) {
        assert.ok(t.titulo && t.rotulo && t.descricao);
        assert.deepEqual(validarValores(t.id, valoresPadrao(t.id)), [], t.id);
    }
});

test('valoresPadrao devolve cópia (mexer não altera o padrão)', () => {
    const a = valoresPadrao('curva-pressorica'); a.periodos.push('tarde');
    assert.deepEqual(valoresPadrao('curva-pressorica').periodos, ['manha', 'noite']);
});

test('normalizarValores limita números e ignora opções desconhecidas', () => {
    const v = normalizarValores('curva-pressorica', { dias: 99, periodos: ['noite', 'xx', 'manha'], medidas: 0, fc: 'sim' });
    assert.equal(v.dias, 7); assert.equal(v.medidas, 3); assert.equal(v.fc, false);
    assert.deepEqual(v.periodos, ['manha', 'noite']);   // na ordem do tipo
    assert.equal(normalizarValores('curva-glicemica', { modelo: 'outro' }).modelo, 'diario');
});

test('validação: precisa de momento (glicemia) e de período (pressão)', () => {
    assert.equal(validarValores('curva-glicemica', { modelo: 'diario', momentos: [], outros: '' }).length, 1);
    assert.equal(validarValores('curva-glicemica', { modelo: 'tolerancia', tempos: 'abc' }).length, 1);
    assert.equal(validarValores('curva-pressorica', { periodos: [] }).length, 1);
});

test('temposDe ordena, tira repetidos e valores fora da faixa', () => {
    assert.deepEqual(temposDe('120, 0; 60 60 -5 700 1.5'), [0, 60, 120]);
});

test('grade da curva glicêmica diária e do teste de tolerância', () => {
    const d = montarGrade('curva-glicemica', { modelo: 'diario', dias: 3, momentos: ['jejum', 'deitar'] });
    assert.equal(d.linhas, 3); assert.deepEqual(d.colunas.map((c) => c.rotulo), ['Jejum', 'Ao deitar']);
    const t = montarGrade('curva-glicemica', { modelo: 'tolerancia', tempos: '0, 60, 120' });
    assert.equal(t.linhas, 1); assert.deepEqual(t.colunas.map((c) => c.rotulo), ['Jejum (0 min)', '60 min', '120 min']);
});

test('grade da curva pressórica: períodos × (hora + medidas + FC)', () => {
    const g = montarGrade('curva-pressorica', { dias: 5, periodos: ['manha', 'noite'], medidas: 2, fc: true });
    assert.equal(g.linhas, 5); assert.equal(g.colunas.length, 2 * (1 + 2 + 1));
    assert.equal(g.colunas[0].grupo, 'Manhã');
});

test('HTML: escapa texto, mostra paciente e conta linhas; sem valor de referência clínico', () => {
    const h = htmlDocumento('curva-pressorica', { dias: 4, periodos: ['manha'], medidas: 1, orientacao: '<b>x</b>' }, { nome: 'ANA <script>', idade: '40 anos' });
    assert.ok(!h.includes('<script>')); assert.ok(!h.includes('<b>x</b>'));
    assert.match(h, /ANA &lt;script&gt;/);
    assert.equal((h.match(/<tr style="height/g) || []).length, 4);
    assert.doesNotMatch(h, /140|90|meta|normal/i);
});

test('texto simples e registro do histórico', () => {
    const txt = textoDocumento('curva-glicemica', { modelo: 'tolerancia', tempos: '0,120', carga: 'a definir' }, { nome: 'Ana' });
    assert.match(txt, /CURVA GLICÊMICA/); assert.match(txt, /Carga de glicose: a definir/); assert.match(txt, /120 min/);
    const r = registroDocumento({ tipoId: 'curva-pressorica', valores: { dias: 3 }, paciente: { id: 'p1', name: 'Ana' }, local: { nome: 'Consultório' }, agora: 5 });
    assert.equal(r.titulo, 'CURVA PRESSÓRICA'); assert.equal(r.valores.dias, 3); assert.equal(r.emitida_em_ms, 5); assert.equal(r.pacienteId, 'p1');
});

test('campos condicionais só aparecem no modelo certo', () => {
    const t = acharTipo('curva-glicemica');
    const dias = t.campos.find((c) => c.id === 'dias'), tempos = t.campos.find((c) => c.id === 'tempos');
    assert.equal(campoVisivel(dias, { modelo: 'diario' }), true); assert.equal(campoVisivel(dias, { modelo: 'tolerancia' }), false);
    assert.equal(campoVisivel(tempos, { modelo: 'tolerancia' }), true);
});

test('glicemia: 1 h ou 2 h após a refeição e horários extras escolhidos pelo médico', () => {
    const base = { modelo: 'diario', dias: 2, momentos: ['jejum', 'pos-cafe', 'pos-jantar'], outros: '15h, 22h' };
    assert.deepEqual(montarGrade('curva-glicemica', { ...base, apos: '1' }).colunas.map((c) => c.rotulo), ['Jejum', '1 h após o café', '1 h após o jantar', '15h', '22h']);
    assert.equal(montarGrade('curva-glicemica', { ...base, apos: '2' }).colunas[1].rotulo, '2 h após o café');
    assert.equal(validarValores('curva-glicemica', { modelo: 'diario', momentos: [], outros: '15h' }).length, 0);
});

test('pressão: padrão de 3 medidas por período, uma folha por documento', () => {
    assert.equal(valoresPadrao('curva-pressorica').medidas, 3);
    assert.equal(montarGrade('curva-pressorica', { periodos: ['manha'], medidas: 3 }).colunas.length, 4);
});

test('glicemia e pressão juntas: cada horário tem Glicemia + PA (+FC); horário só de glicemia não tem PA', () => {
    const v = { dias: 5, momentos: ['jejum', 'pos-almoco', 'deitar'], apos: '1', outros: '15h', so_glicemia: ['deitar'], fc: true };
    const g = montarGrade('acompanhamento-glicemia-pa', v);
    assert.equal(g.linhas, 5);
    assert.deepEqual(g.colunas.map((c) => `${c.grupo}|${c.rotulo}`), ['Jejum|Glicemia', 'Jejum|PA', 'Jejum|FC', '1 h após o almoço|Glicemia', '1 h após o almoço|PA', '1 h após o almoço|FC', 'Ao deitar|Glicemia', '15h|Glicemia', '15h|PA', '15h|FC']);
    assert.deepEqual(validarValores('acompanhamento-glicemia-pa', { momentos: [], outros: '' }).length, 1);
    const h = htmlDocumento('acompanhamento-glicemia-pa', v, { nome: 'ANA' });
    assert.match(h, /colspan="3"/); assert.equal((h.match(/<tr style="height/g) || []).length, 5);
    assert.doesNotMatch(h, /140|meta|normal/i);
});
