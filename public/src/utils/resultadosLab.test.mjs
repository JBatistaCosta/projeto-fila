import test from 'node:test';
import assert from 'node:assert/strict';
import { lerNumero, normalizarItem, normalizarColeta, validarColeta, buscarExamesResultado, itensDoPainel, referenciaDoItem, referenciaInterna, validarReferencias, classificar, montarTabela, pontosDaLinha, textoColeta, textoReferencia } from './resultadosLab.js';
import { EXAMES_RESULTADO, acharExame } from '../data/examesResultado.js';
import { PAINEIS } from '../data/paineisLab.js';
import { REFERENCIAS_INTERNAS } from '../data/referenciasLab.js';
import { FONTES_REFERENCIA } from '../data/referenciasFontes.js';

test('lerNumero: vírgula, milhar e sinais', () => {
    assert.deepEqual(lerNumero('13,2'), { valor: 13.2, sinal: '' });
    assert.deepEqual(lerNumero('18.450'), { valor: 18450, sinal: '' });
    assert.deepEqual(lerNumero('1.234,5'), { valor: 1234.5, sinal: '' });
    assert.deepEqual(lerNumero('12.5'), { valor: 12.5, sinal: '' });
    assert.deepEqual(lerNumero('<0,1'), { valor: 0.1, sinal: '<' });
    assert.deepEqual(lerNumero('> 500'), { valor: 500, sinal: '>' });
    assert.equal(lerNumero('reagente'), null);
    assert.equal(lerNumero(''), null);
    assert.equal(lerNumero('1,2,3'), null);
});

test('catálogo e painéis: ids únicos e painéis só citam exames existentes', () => {
    const ids = EXAMES_RESULTADO.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const e of EXAMES_RESULTADO) assert.ok(['num', 'qual', 'texto'].includes(e.tipo), e.id);
    for (const p of PAINEIS) for (const id of p.exames) assert.ok(acharExame(id), `${p.id} cita ${id}`);
    for (const g of ['Reumatologia', 'Pediatria', 'Cardiologia', 'Endocrinologia', 'Pneumologia', 'Gastroenterologia', 'Obstetrícia']) assert.ok(PAINEIS.some((p) => p.grupo === g), g);
});

test('referências internas: tabela válida, toda linha com fonte, trecho e status; nenhuma "revisada" sem o João', () => {
    assert.deepEqual(validarReferencias(REFERENCIAS_INTERNAS, FONTES_REFERENCIA), []);
    assert.ok(REFERENCIAS_INTERNAS.length > 0);
    assert.ok(REFERENCIAS_INTERNAS.every((r) => r.status === 'a_conferir'));   // só o João marca "revisado"
    for (const f of Object.values(FONTES_REFERENCIA)) assert.ok(f.url && f.citacao && f.metodo && f.leitura && f.curta);
});

test('validarReferencias acusa fonte ausente, faixa invertida e unidade errada', () => {
    const ruins = [{ exameId: 'hb', unidade: 'mg/dL', sexo: 'X', min: 5, max: 1, fonteId: 'nada', trecho: '', status: 'ok' }];
    assert.ok(validarReferencias(ruins, {}).length >= 5);
});

test('referência interna a conferir só vale com o modo de teste; faixa de idade exige idade conhecida', () => {
    const it = normalizarItem({ exameId: 'hb', valor: 10, unidade: 'g/dL' });
    const base = { sexo: 'Feminino', nascimento: '1990-01-01', dataColeta: '2026-12-11' };
    assert.equal(referenciaDoItem(it, base), null);                                   // a_conferir: desligada
    const r = referenciaDoItem(it, { ...base, incluirAConferir: true });
    assert.deepEqual([r.min, r.max, r.fonte, r.aConferir], [11.5, 14.8, 'interna', true]);
    assert.equal(classificar(it, r), 'abaixo');
    assert.equal(referenciaDoItem(it, { sexo: 'Feminino', incluirAConferir: true }), null);   // sem nascimento não chuta a faixa
    const idosa = referenciaDoItem(it, { sexo: 'Feminino', nascimento: '1950-01-01', dataColeta: '2026-12-11', incluirAConferir: true });
    assert.deepEqual([idosa.min, idosa.max], [11.3, 15.1]);
    const sem = referenciaDoItem(it, { ...base, nascimento: '2015-01-01', incluirAConferir: true });
    assert.equal(sem, null);                                                          // menor de 18: a fonte não cobre
});

test('busca: sigla exata primeiro, sem acento', () => {
    assert.equal(buscarExamesResultado('TSH')[0].id, 'tsh');
    assert.equal(buscarExamesResultado('hb')[0].id, 'hb');
    assert.equal(buscarExamesResultado('potassio')[0].id, 'k');
    assert.equal(buscarExamesResultado('k+')[0].id, 'k');
    assert.deepEqual(buscarExamesResultado('zzzz'), []);
});

test('normalizarColeta descarta itens vazios e aceita número como texto', () => {
    const c = normalizarColeta({ data: '2026-12-11', itens: [{ exameId: 'hb', valor: '13,2', unidade: 'g/dL' }, { exameId: 'ht' }, { exameId: 'fan', texto: '1/160 nuclear' }] });
    assert.equal(c.itens.length, 2);
    assert.equal(c.itens[0].valor, 13.2);
    assert.equal(c.itens[0].nome, 'Hemoglobina');
    assert.equal(c.itens[1].valor, null);
    assert.equal(c.origem, 'manual');
});

test('validarColeta', () => {
    const base = normalizarColeta({ data: '2026-12-11', itens: [{ exameId: 'hb', valor: 13 }] });
    assert.deepEqual(validarColeta(base, '2026-12-11'), []);
    assert.ok(validarColeta({ ...base, data: '' }, '2026-12-11')[0].includes('data'));
    assert.ok(validarColeta({ ...base, data: '2027-01-01' }, '2026-12-11')[0].includes('futura'));
    assert.ok(validarColeta({ ...base, itens: [] }, '2026-12-11')[0].includes('ao menos'));
    const inv = normalizarColeta({ data: '2026-12-11', itens: [{ exameId: 'hb', valor: 13, refMin: 16, refMax: 12 }] });
    assert.ok(validarColeta(inv, '2026-12-11')[0].includes('mínima'));
});

test('itensDoPainel traz a unidade sugerida', () => {
    const it = itensDoPainel('hemograma');
    assert.equal(it[0].exameId, 'hb');
    assert.equal(it[0].unidade, 'g/dL');
    assert.equal(it[0].valor, null);
});

test('referência: laboratório vence a interna; sem referência não alerta', () => {
    const tabela = [{ exameId: 'hb', unidade: 'g/dL', sexo: 'Feminino', idadeMinAnos: 18, idadeMaxAnos: 120, min: 100, max: 200, fonte: 'teste', trecho: 't', status: 'revisado' }];
    const itLab = normalizarItem({ exameId: 'hb', valor: 10, unidade: 'g/dL', refMin: 12, refMax: 16 });
    const rLab = referenciaDoItem(itLab, { tabela });
    assert.equal(rLab.fonte, 'laboratorio');
    assert.equal(classificar(itLab, rLab), 'abaixo');
    const itSem = normalizarItem({ exameId: 'hb', valor: 150, unidade: 'g/dL' });
    assert.equal(referenciaDoItem(itSem, { tabela: [] }), null);
    assert.equal(classificar(itSem, null), 'sem_ref');
    const rInt = referenciaDoItem(itSem, { sexo: 'Feminino', nascimento: '1990-01-01', dataColeta: '2026-12-11', tabela });
    assert.equal(rInt.fonte, 'interna');
    assert.equal(classificar(itSem, rInt), 'dentro');
    assert.equal(referenciaDoItem(itSem, { sexo: 'Masculino', nascimento: '1990-01-01', dataColeta: '2026-12-11', tabela }), null);
    assert.equal(referenciaInterna('hb', 'mg/dL', {}, tabela), null);
});

test('classificar: limites, sinais e qualitativos', () => {
    const ref = { min: 10, max: 20 };
    assert.equal(classificar({ valor: 10, sinal: '' }, ref), 'dentro');
    assert.equal(classificar({ valor: 20.1, sinal: '' }, ref), 'acima');
    assert.equal(classificar({ valor: 9.9, sinal: '' }, ref), 'abaixo');
    assert.equal(classificar({ valor: 5, sinal: '>' }, ref), 'indeterminado');
    assert.equal(classificar({ valor: 25, sinal: '>' }, ref), 'acima');
    assert.equal(classificar({ valor: 8, sinal: '<' }, ref), 'abaixo');
    assert.equal(classificar({ valor: null, texto: 'reagente' }, ref), 'qualitativo');
    assert.equal(classificar({ valor: 1, sinal: '' }, { min: null, max: null }), 'sem_ref');
});

test('montarTabela: colunas por data, linhas por exame, mesma coleta e exame com tempo', () => {
    const c1 = { id: 'a', data: '2026-12-09', criado_em_ms: 1, itens: [{ exameId: 'hb', valor: 13.5, unidade: 'g/dL', refMin: 12, refMax: 16 }, { exameId: 'plaq', valor: 142000, unidade: '/mm³' }] };
    const c2 = { id: 'b', data: '2026-12-11', criado_em_ms: 2, itens: [{ exameId: 'hb', valor: 15.2, unidade: 'g/dL', refMin: 12, refMax: 16 }, { exameId: 'troponina', valor: 48, unidade: 'ng/L', tempoH: 0 }, { exameId: 'troponina', valor: 612, unidade: 'ng/L', tempoH: 3 }] };
    const t = montarTabela([c2, c1]);
    assert.deepEqual(t.datas, ['2026-12-09', '2026-12-11']);
    const hb = t.linhas.find((l) => l.exameId === 'hb');
    assert.equal(hb.celulas[0].estado, 'dentro');
    assert.equal(hb.celulas[1].estado, 'dentro');
    const tr = t.linhas.filter((l) => l.exameId === 'troponina');
    assert.equal(tr.length, 2);
    assert.equal(tr[1].nome, 'Troponina (3 h)');
    assert.equal(tr[0].celulas[0], null);
    assert.deepEqual(pontosDaLinha(t, hb).map((p) => p.valor), [13.5, 15.2]);
    assert.equal(t.linhas[0].exameId, 'hb');   // ordem do catálogo
});

test('unidades diferentes do mesmo exame não se misturam', () => {
    const t = montarTabela([
        { data: '2026-01-01', itens: [{ exameId: 'pcr', valor: 5, unidade: 'mg/L' }] },
        { data: '2026-02-01', itens: [{ exameId: 'pcr', valor: 0.5, unidade: 'mg/dL' }] },
    ]);
    assert.equal(t.linhas.length, 2);
});

test('textoColeta e textoReferencia', () => {
    const c = { data: '2026-12-11', laboratorio: 'Lab X', identificacao: 'P-123', observacao: 'jejum', itens: [{ exameId: 'hb', valor: 10, unidade: 'g/dL', refMin: 12, refMax: 16 }, { exameId: 'hiv', texto: 'não reagente' }] };
    const t = textoColeta(c);
    assert.match(t, /coleta em 11\/12\/2026 \(Lab X\)/);
    assert.match(t, /Hemoglobina: 10 g\/dL \(ref\. 12 a 16\) — abaixo da referência/);
    assert.match(t, /Anti-HIV 1\/2: não reagente/);
    assert.match(t, /ID da coleta: P-123/);
    assert.match(t, /Obs\.: jejum/);
    assert.equal(textoReferencia({ min: 5, max: null, texto: '' }), '≥ 5');
});

test('complemento do item aparece no texto da coleta', () => {
    const c = { data: '2026-12-11', itens: [{ exameId: 'fan', texto: 'Reagente 1/160, padrão nuclear homogêneo', complemento: 'células em mitose coradas' }] };
    assert.match(textoColeta(c), /FAN \(anticorpo antinuclear\): Reagente 1\/160, padrão nuclear homogêneo \(células em mitose coradas\)/);
    assert.equal(normalizarItem({ exameId: 'fan', texto: 'x', complemento: 'a'.repeat(300) }).complemento.length, 200);
});

test('creatinina por sexo e idade e RAC (limite KDIGO) com o modo de teste', () => {
    const it = normalizarItem({ exameId: 'creatinina', valor: 1.5, unidade: 'mg/dL' });
    const mulher = { sexo: 'Feminino', nascimento: '1990-01-01', dataColeta: '2026-12-11', incluirAConferir: true };
    const r = referenciaDoItem(it, mulher);
    assert.deepEqual([r.min, r.max], [0.5, 1.0]);
    assert.equal(classificar(it, r), 'acima');
    const rac = normalizarItem({ exameId: 'rac', valor: 45, unidade: 'mg/g' });
    assert.equal(classificar(rac, referenciaDoItem(rac, mulher)), 'acima');
    const rac2 = normalizarItem({ exameId: 'rac', valor: 12, unidade: 'mg/g' });
    assert.equal(classificar(rac2, referenciaDoItem(rac2, mulher)), 'dentro');
    assert.equal(referenciaDoItem(rac, { ...mulher, incluirAConferir: false }), null);
});

test('idade completa: anos, meses e dias, e faixa de referência em dias', async () => {
    const { idadeCompleta, textoIdadeCompleta, referenciaInterna } = await import('./resultadosLab.js');
    assert.deepEqual(idadeCompleta('2020-01-31', '2022-03-01'), { anos: 2, meses: 1, dias: 1, totalDias: 760 });
    assert.equal(textoIdadeCompleta('2020-01-31', '2022-03-01'), '2 anos, 1 mês e 1 dia');
    assert.equal(textoIdadeCompleta('2026-12-13', '2026-12-13'), '0 dias');
    assert.equal(textoIdadeCompleta('2026-12-01', '2026-12-13'), '12 dias');
    assert.equal(textoIdadeCompleta('', '2026-12-13'), '');
    assert.equal(idadeCompleta('2027-01-01', '2026-12-13'), null);
    const tab = [{ exameId: 'hb', unidade: 'g/dL', sexo: '', idadeMinDias: 0, idadeMaxDias: 28, min: 13.5, max: 20, status: 'revisado' }];
    assert.ok(referenciaInterna('hb', 'g/dL', { idadeDias: 10 }, tab));
    assert.equal(referenciaInterna('hb', 'g/dL', { idadeDias: 40 }, tab), null);
    assert.equal(referenciaInterna('hb', 'g/dL', {}, tab), null);
});
