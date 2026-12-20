import test from 'node:test';
import assert from 'node:assert/strict';
import { acharModeloLaudo } from '../data/laudosUs.js';
import { normalizarModeloPessoal, validarModeloPessoal, copiaPessoal, exportarModelo, lerModeloJson, modeloVazioPessoal, nomeArquivoModelo } from './modelosLaudoUs.js';
import { validarModelo, estadoInicial, montarAchados, registroLaudo } from './laudoUs.js';

test('copia de um modelo pronto é válida, editável e mantém medidas e cálculos', () => {
    const c = copiaPessoal(acharModeloLaudo('tireoide'));
    assert.equal(c.titulo, 'Ultrassonografia de tireoide (cópia)'); assert.equal(c.status, 'proprio'); assert.equal(c.baseId, 'tireoide');
    assert.deepEqual(validarModeloPessoal(c), []); assert.deepEqual(validarModelo(c), []);
    assert.equal(c.orgaos[0].calculos[0].fator, 0.479);
    c.orgaos[0].normal = 'Lobo direito sem alterações (minha frase).';
    assert.match(montarAchados(c, estadoInicial(c))[0].texto, /minha frase/);
});

test('normalizar limita, gera ids únicos e descarta cálculo inválido', () => {
    const m = normalizarModeloPessoal({ titulo: ' X ', orgaos: [
        { id: 'a', nome: 'A', normal: 'n', opcoes: [{ rotulo: 'r', achado: 'a' }, { id: 'op1', rotulo: 'r2', achado: 'a2' }, { id: 'op1', rotulo: 'r3', achado: 'a3' }],
          medidas: [{ id: 'm1', rotulo: 'M', unid: 'cm' }], calculos: [{ id: 'c1', tipo: 'inexistente', de: ['m1'] }, { id: 'c2', tipo: 'soma', de: ['m9'] }, { id: 'c3', rotulo: 'S', unid: 'cm', tipo: 'soma', de: ['m1'] }] },
        { id: 'a', nome: 'B', normal: 'n' }] });
    assert.equal(m.titulo, 'X');
    assert.equal(new Set(m.orgaos.map((o) => o.id)).size, 2);
    assert.equal(new Set(m.orgaos[0].opcoes.map((o) => o.id)).size, 3);
    assert.deepEqual(m.orgaos[0].calculos.map((c) => c.id), ['c3']);
    assert.deepEqual(validarModelo(m), []);
});

test('validar: título, estrutura, normal e opção sem achado', () => {
    assert.ok(validarModeloPessoal(normalizarModeloPessoal(modeloVazioPessoal())).length >= 3);
    const m = normalizarModeloPessoal({ titulo: 'T', orgaos: [{ nome: 'F', normal: 'n', opcoes: [{ rotulo: 'x' }] }] });
    assert.deepEqual(validarModeloPessoal(m), ['F, opção 1: falta a frase do achado.']);
});

test('exportar e importar: ida e volta igual; arquivo errado dá erro claro', () => {
    const c = copiaPessoal(acharModeloLaudo('abdome-superior'));
    const txt = exportarModelo(c);
    const { modelo, erros } = lerModeloJson(txt);
    assert.deepEqual(erros, []); assert.equal(modelo.titulo, c.titulo); assert.equal(modelo.orgaos.length, c.orgaos.length);
    assert.match(lerModeloJson('{').erros[0], /JSON/); assert.match(lerModeloJson('{"a":1}').erros[0], /não é um modelo/);
    assert.ok(lerModeloJson(JSON.stringify({ formato: 'laudo-us-modelo', modelo: { titulo: '', orgaos: [] } })).erros.length >= 1);
    assert.equal(nomeArquivoModelo({ titulo: 'Abdôme Total (cópia)' }), 'laudo-us-abdome-total-copia.json');
});

test('o histórico de um laudo com modelo pessoal guarda uma cópia do modelo', () => {
    const c = copiaPessoal(acharModeloLaudo('tireoide'));
    const r = registroLaudo({ modelo: c, estado: { impressao: 'ok' }, paciente: { name: 'Ana' }, agora: 1 });
    assert.equal(r.modelo.titulo, c.titulo);
    assert.equal(JSON.stringify(r).includes('undefined'), false);
    assert.equal(registroLaudo({ modelo: acharModeloLaudo('tireoide'), estado: {}, agora: 1 }).modelo, undefined);
});

test('cópia pessoal de um modelo com datas e centis mantém os campos e os cálculos', () => {
    const c = copiaPessoal(acharModeloLaudo('obstetrico-2-3-trimestre'));
    const dat = c.orgaos.find((o) => o.id === 'datacao');
    assert.ok(dat.medidas.some((m) => m.data) && dat.calculos.some((x) => x.tipo === 'dpp_us1'));
    const bio = c.orgaos.find((o) => o.id === 'biometria');
    const ce = bio.calculos.find((x) => x.tipo === 'centil' && x.param === 'hc');
    assert.equal(ce.fator, 10);
    assert.ok(bio.medidas.find((m) => m.id === 'ig_ref_sem').int && bio.medidas.find((m) => m.id === 'ig_ref_sem').semTexto);
    assert.ok(bio.ajuda);
    const dop = copiaPessoal(acharModeloLaudo('doppler-obstetrico')).orgaos.find((o) => o.id === 'umbilical');
    assert.ok(dop.medidas.find((m) => m.id === 'ip').casas);
});

test('modelo próprio criado do zero: medidas, volume, razão e lista de lesões', async () => {
    const { htmlEditorModeloLaudo } = await import('../ui/ModelosLaudoUsView.js');
    const { CALCULOS } = await import('./laudoUs.js');
    const bruto = { titulo: 'Meu exame', orgaos: [{ id: 'o1', nome: 'Cisto', normal: 'Normal.', lesoes: true, opcoes: [],
        medidas: [{ id: 'a', rotulo: 'Comp', unid: 'mm' }, { id: 'b', rotulo: 'Larg', unid: 'mm' }, { id: 'c', rotulo: 'AP', unid: 'mm' }],
        calculos: [{ id: 'v', rotulo: 'Volume', unid: 'mL', tipo: 'elipsoide', de: ['a', 'b', 'c'] }, { id: 'r', rotulo: 'Razão', tipo: 'razao', de: ['a', 'b'] }, { id: 'x', rotulo: 'Ruim', tipo: 'razao', de: ['a', ''] }] }] };
    const m = normalizarModeloPessoal(bruto);
    assert.equal(m.orgaos[0].lesoes, true);
    assert.equal(m.orgaos[0].medidas.length, 3);
    assert.deepEqual(m.orgaos[0].calculos.map((c) => c.id), ['v', 'r']);
    assert.ok(CALCULOS.elipsoide && CALCULOS.razao);
    const h = htmlEditorModeloLaudo({ modelo: m });
    assert.match(h, /data-ml-med-add/);
    assert.match(h, /data-ml-calc-add="0:elipsoide"/);
    assert.match(h, /data-ml-les="0" checked/);
});

test('modalidade do modelo: padrão US, só categorias conhecidas, vai no JSON exportado', async () => {
    const { modalidadeDe, MODALIDADES_LAUDO } = await import('../data/modalidadesLaudo.js');
    assert.deepEqual(MODALIDADES_LAUDO.map((m) => m.sigla).slice(0, 6), ['US', 'TC', 'RNM', 'RX', 'ECG', 'Eco']);
    assert.ok(MODALIDADES_LAUDO.every((m) => m.rotulo && m.nome));
    assert.equal(modalidadeDe({}), 'us'); assert.equal(modalidadeDe({ modalidade: 'inventada' }), 'us'); assert.equal(modalidadeDe({ modalidade: 'rnm' }), 'rnm');
    const v = modeloVazioPessoal('ecg');
    assert.equal(v.modalidade, 'ecg');
    const m = normalizarModeloPessoal({ ...v, titulo: 'ECG', orgaos: [{ id: 'o1', nome: 'Ritmo', normal: 'Ritmo sinusal.', opcoes: [] }] });
    assert.equal(m.modalidade, 'ecg');
    assert.equal(lerModeloJson(exportarModelo(m)).modelo.modalidade, 'ecg');
    assert.equal(normalizarModeloPessoal({ ...m, modalidade: 'x' }).modalidade, 'us');
});

test('especialidade: padrão dos modelos prontos, vem na cópia, vai no JSON e só ids conhecidos', async () => {
    const { especialidadeDe, ESPECIALIDADES_LAUDO, MODALIDADES_LAUDO } = await import('../data/modalidadesLaudo.js');
    const { MODELOS_LAUDO_US } = await import('../data/laudosUs.js');
    assert.ok(MODELOS_LAUDO_US.every((m) => especialidadeDe(m) !== 'outra'));   // todo modelo pronto tem a sua
    assert.equal(especialidadeDe(acharModeloLaudo('mamas')), 'mastologia');
    assert.equal(especialidadeDe({ especialidade: 'inventada' }), 'outra');
    assert.equal(copiaPessoal(acharModeloLaudo('bolsa-escrotal')).especialidade, 'urologia');
    const v = normalizarModeloPessoal({ ...modeloVazioPessoal('ecg'), titulo: 'ECG', especialidade: 'cardiologia', orgaos: [{ id: 'o1', nome: 'Ritmo', normal: 'Sinusal.', opcoes: [] }] });
    assert.equal(lerModeloJson(exportarModelo(v)).modelo.especialidade, 'cardiologia');
    assert.equal(new Set(ESPECIALIDADES_LAUDO.map((e) => e.id)).size, ESPECIALIDADES_LAUDO.length);
    assert.ok(MODALIDADES_LAUDO.length);
});
