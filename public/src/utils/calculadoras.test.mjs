import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumero, idadeEmAnos, valoresDoPaciente, calcular, textoResultado, validarCalculadora, pontuacaoMaximaDosCampos, pontuacaoMinimaDosCampos } from './calculadoras.js';
import { CALCULADORAS, calculadoraPorId } from '../data/calculadoras/index.js';

const hoje = { year: 2026, month: 11, day: 26 };

test('parseNumero aceita vírgula e recusa texto', () => {
    assert.equal(parseNumero('1,25'), 1.25);
    assert.equal(parseNumero(' 3 '), 3);
    assert.equal(parseNumero(''), null);
    assert.equal(parseNumero('abc'), null);
    assert.equal(parseNumero(undefined), null);
});

test('idadeEmAnos conta anos completos', () => {
    assert.equal(idadeEmAnos('1960-11-26', hoje), 66);
    assert.equal(idadeEmAnos('1960-11-27', hoje), 65);
    assert.equal(idadeEmAnos('2026-11-27', hoje), null);
    assert.equal(idadeEmAnos('', hoje), null);
});

test('valoresDoPaciente só preenche campos que pedem e ignora sexo indeterminado', () => {
    const curb = calculadoraPorId('curb65');
    assert.deepEqual(valoresDoPaciente(curb, { birthdate: '1950-01-01', gender: 'Feminino' }, hoje), { idade: '76' });
    const ckd = calculadoraPorId('ckdepi2021');
    assert.deepEqual(valoresDoPaciente(ckd, { birthdate: '1950-01-01', gender: 'Feminino' }, hoje), { idade: '76', sexo: 'F' });
    assert.deepEqual(valoresDoPaciente(ckd, { birthdate: '1950-01-01', gender: 'Indeterminado' }, hoje), { idade: '76' });
    assert.deepEqual(valoresDoPaciente(ckd, null, hoje), {});
});

test('todo arquivo de dados está completo e coerente', () => {
    for (const c of CALCULADORAS) assert.deepEqual(validarCalculadora(c), [], c.id);
    assert.deepEqual(CALCULADORAS.map(c => c.id), ['alvarado', 'curb65', 'ckdepi2021', 'gota', 'wells-tep', 'chads-vasc', 'qsofa', 'glasgow', 'imc', 'superficie-corporal', 'centor-mcisaac', 'wells-tvp', 'ar-2010', 'behcet-icbd', 'behcet-isg', 'les-2019', 'ssc-2013', 'sjogren-2016', 'pmr-2012', 'gca-2022', 'takayasu-2022', 'gpa-2022', 'mpa-2022', 'egpa-2022', 'saf-2023', 'slicc-2012', 'caspar-2006', 'asas-axial-2009', 'asas-periferica-2011', 'igg4-2019', 'cppd-2023', 'miopatias-2017', 'ldl-friedewald', 'ldl-sampson', 'nao-hdl', 'homa-ir', 'homa-beta', 'chumlea-estatura', 'chumlea-peso', 'rabito-peso', 'rabito-altura', 'chumlea-peso-1988', 'prevent-10a', 'pce-2013', 'dm-diagnostico-sbd', 'findrisc', 'dm2-rastreamento-sbd', 'gestacao-metas-glicemicas-sbd', 'gestacao-hba1c-preconcepcional-sbd', 'dm-metas-controle-sbd', 'hipoglicemia-niveis-sbd', 'dm1-dose-insulina-sbd', 'dm2-nph-inicio-sbd', 'dm2-nph-titulacao-sbd', 'insulina-bolus-correcao-sbd', 'nph-glargina-sbd', 'idade-gestacional-dpp', 'framingham-2008', 'apgar', 'silverman-andersen', 'pram', 'downes', 'pews-brighton', 'pews-rio', 'emerg-parada', 'emerg-intubacao', 'emerg-outras', 'emerg-clinicas', 'emerg-cartao', 'deficit-ferro-ganzoni', 'repos-sodio', 'repos-agua-livre', 'repos-potassio', 'repos-magnesio', 'infusao-ml-h', 'infusao-dose', 'westley-crupe', 'glasgow-pediatrico', 'idade-corrigida-prematuro', 'holliday-segar', 'capurro-somatico', 'new-ballard', 'crescimento-oms', 'ottawa-tornozelo-pe', 'ottawa-joelho', 'mirels-1989', 'gustilo-anderson', 'beighton', 'timi-scassst', 'crusade-sangramento']);
    assert.equal(new Set(CALCULADORAS.map(c => c.id)).size, CALCULADORAS.length);
});

test('casos de teste de cada calculadora', () => {
    for (const c of CALCULADORAS) {
        for (const caso of c.casosTeste) {
            const r = calcular(c, caso.valores);
            const nome = `${c.id} ${JSON.stringify(caso.valores)}`;
            if (caso.faltando) { assert.equal(r.completo, false, nome); assert.deepEqual(r.faltando, caso.faltando, nome); continue; }
            assert.equal(r.completo, true, nome);
            if (caso.total !== undefined) assert.equal(r.total, caso.total, nome);
            if (caso.valor !== undefined) assert.equal(r.valor, caso.valor, nome);
            if (caso.faixa) assert.equal(r.faixa?.rotulo, caso.faixa, nome);
            if (caso.avisos !== undefined) assert.equal(r.avisos.length, caso.avisos, nome);
        }
    }
});

test('Alvarado: máximo 10 e nada marcado dá 0', () => {
    const a = calculadoraPorId('alvarado');
    assert.equal(pontuacaoMaximaDosCampos(a), 10);
    const r = calcular(a, {});
    assert.equal(r.completo, true);
    assert.equal(r.total, 0);
    assert.equal(r.faixa.rotulo, 'Baixa probabilidade de apendicite');
});

test('CURB-65: campo numérico em branco deixa incompleto, nunca zero; limite da regra', () => {
    const c = calculadoraPorId('curb65');
    assert.equal(calcular(c, { confusao: true, idade: '70' }).completo, false);
    assert.equal(calcular(c, { fr: '29', idade: '64' }).total, 0);
    assert.equal(calcular(c, { fr: '30', idade: '65' }).total, 2);
    const fora = calcular(c, { fr: '500', idade: '70' });
    assert.equal(fora.completo, false);
    assert.equal(fora.erros.length, 1);
});

test('CKD-EPI 2021: valores conferidos fora do código e limites das faixas', () => {
    const c = calculadoraPorId('ckdepi2021');
    assert.ok(Math.abs(calcular(c, { creatinina: '1.0', idade: '50', sexo: 'M' }).valor - 92) < 0.5);
    assert.equal(calcular(c, { creatinina: '1.0', idade: '50' }).completo, false);   // sem sexo
    assert.equal(calcular(c, { creatinina: '0', idade: '50', sexo: 'M' }).completo, false);   // creatinina fora do esperado
    // faixas sem buraco: valor entre 89 e 90 não pode ficar sem estágio
    const r = calcular(c, { creatinina: '1.04', idade: '50', sexo: 'M' });
    assert.ok(r.faixa);
    const baixa = calcular(c, { creatinina: '15', idade: '80', sexo: 'M' });
    assert.equal(baixa.faixa.rotulo, 'Estágio G5 (falência renal)');
});

test('textoResultado: com fonte, versão e aviso; sem nome do paciente; vazio se incompleto', () => {
    const a = calculadoraPorId('alvarado');
    const t = textoResultado(a, calcular(a, { migracao: true, dor_fid: true, leucocitose: true }));
    assert.match(t, /Escore de Alvarado: 5\/10 — Probabilidade intermediária\./);
    assert.match(t, /Itens que pontuaram: .*\(\+2\)/);
    assert.match(t, /Fonte: Alvarado A\./);
    assert.match(t, /versão 1/);
    assert.match(t, /Apoio à decisão clínica\. Não substitui o julgamento do médico\. Conteúdo a conferir\./);
    assert.equal(textoResultado(calculadoraPorId('curb65'), calcular(calculadoraPorId('curb65'), {})), '');
    const k = calculadoraPorId('ckdepi2021');
    assert.match(textoResultado(k, calcular(k, { creatinina: '1,0', idade: '50', sexo: 'M' })), /TFG estimada \(CKD-EPI 2021\): 92 mL\/min\/1,73 m²/);
});

test('validarCalculadora acusa dado incompleto', () => {
    const ruim = { id: 'x', tipo: 'escore', campos: [{ id: 'a', rotulo: 'A', tipo: 'sim_nao', pontos: 1 }], pontuacaoMaxima: 2, faixas: [{ de: 0, ate: 1, rotulo: 'r' }], fontes: [{ citacao: 'c' }], status: 'a_conferir', aviso: 'x' };
    const p = validarCalculadora(ruim);
    assert.ok(p.some(s => /fonte precisa/.test(s)));
    assert.ok(p.some(s => /pontuação máxima/.test(s)));
    assert.ok(p.some(s => /falta casosTeste/.test(s)));
});

test('motor: pontos negativos, decimais, padrão de escolha, regras em ordem e desvios', () => {
    const g = calculadoraPorId('gota');
    assert.equal(pontuacaoMaximaDosCampos(g), 23);
    assert.equal(pontuacaoMinimaDosCampos(g), -6);
    // escolha sem valor usa o padrão (não fica incompleto)
    assert.equal(calcular(g, { entrada: true }).completo, true);
    // critério suficiente decide sem mostrar total
    const r = calcular(g, { entrada: true, cristais: true });
    assert.equal(r.semTotal, true);
    assert.match(textoResultado(g, r), /^Gota: critérios ACR\/EULAR 2015 — Classificada como gota/);
    // texto com pontos negativos
    assert.match(textoResultado(g, calcular(g, { entrada: true, urato: 'menor4' })), /\(-4\)/);
    // Wells: meio ponto no texto e no limite das faixas (6 = intermediária, 6,5 = alta)
    const w = calculadoraPorId('wells-tep');
    assert.match(textoResultado(w, calcular(w, { fc: true })), /Escore de Wells \(embolia pulmonar\): 1,5\/12,5/);
    assert.equal(calcular(w, { diag: true, fc: true, imob: true }).faixa.rotulo, 'Probabilidade intermediária');
    assert.equal(calcular(w, { diag: true, fc: true, imob: true, previo: true }).faixa.rotulo, 'Probabilidade alta');
    // idade com várias regras: vale a primeira que bater (75 → 2 pontos, não 1)
    const c = calculadoraPorId('chads-vasc');
    assert.equal(calcular(c, { idade: '75', sexo: 'M' }).total, 2);
    assert.equal(calcular(c, { idade: '65', sexo: 'M' }).total, 1);
    // fórmula sem faixas (superfície corporal) funciona
    const sc = calculadoraPorId('superficie-corporal');
    const rs = calcular(sc, { peso: '70', altura: '170' });
    assert.equal(rs.completo, true);
    assert.equal(rs.faixa, null);
    assert.match(textoResultado(sc, rs), /1,82 m²/);
    // Glasgow: mínimo 3 e máximo 15 vêm das opções
    const gl = calculadoraPorId('glasgow');
    assert.equal(pontuacaoMinimaDosCampos(gl), 3);
    assert.equal(pontuacaoMaximaDosCampos(gl), 15);
    // arquivo com padrão inválido é acusado
    const ruim = { ...calculadoraPorId('gota'), campos: [{ id: 'x', rotulo: 'X', tipo: 'escolha', padrao: 'z', opcoes: [{ valor: 'a', rotulo: 'A', pontos: 0 }] }], pontuacaoMaxima: 0, pontuacaoMinima: 0, faixas: [{ de: 0, rotulo: 'r' }] };
    assert.ok(validarCalculadora(ruim).some(s => /padrão do campo x/.test(s)));
});

test('PREVENT: devolve também ASCVD e insuficiência cardíaca (exemplo publicado do pacote preventr) e entra no texto', async () => {
    const { calculadoraPorId } = await import('../data/calculadoras/index.js');
    const { calcular, textoResultado } = await import('./calculadoras.js');
    const c = calculadoraPorId('prevent-10a');
    const r = calcular(c, { sexo: 'F', idade: '50', col: '200', hdl: '45', pas: '160', imc: '35', egfr: '90', antiHas: true, estatina: false, dm: true, fuma: false });
    assert.equal(r.valor, 9.2);
    assert.equal(r.faixa.rotulo, 'Risco calculado intermediário (5% a menos de 20%)');
    assert.deepEqual(r.extras.map(e => e.texto), ['14,7 %', '8,1 %']);
    assert.match(textoResultado(c, r), /insuficiência cardíaca em 10 anos: 8,1 %/i);
});

test('PCE 2013: homem branco 55 anos (exemplo clássico) e fora da faixa de idade', async () => {
    const { calculadoraPorId } = await import('../data/calculadoras/index.js');
    const { calcular } = await import('./calculadoras.js');
    const c = calculadoraPorId('pce-2013');
    const base = { sexo: 'M', raca: 'B', idade: '55', col: '213', hdl: '50', pas: '120', antiHas: false, dm: false, fuma: false };
    assert.equal(calcular(c, base).valor, 5.4);
    assert.ok(calcular(c, { ...base, idade: '35' }).erros.length > 0);
});

test('idade gestacional: calendário de marcos com datas e estado', async () => {
    const { default: ig } = await import('../data/calculadoras/idade-gestacional-dpp.js');
    const { calcular, textoMarcos } = await import('./calculadoras.js');
    // DUM 01/01/2026, calculado em 01/03/2026 = 59 dias (8+3)
    const r = calcular(ig, { dum: '2026-01-01', ref: '2026-03-01' });
    assert.ok(r.marcos.length >= 20);
    const por = (id) => r.marcos.find(m => m.id === id);
    assert.equal(por('tri1').estado, 'agora');
    assert.equal(por('tri1').fim, '08/04/2026');      // 13+6 = dia 97 → 01/01 + 97
    assert.equal(por('us1').estado, 'futuro');
    assert.equal(por('us1').inicio, '19/03/2026');    // 11+0 = 77 dias
    assert.equal(por('us1').quando, 'abre em 18 dias');
    assert.equal(por('dpp').inicio, '08/10/2026');    // 280 dias
    assert.equal(por('dpp').ponto, true);
    // mais adiante: o morfológico já passou
    const r2 = calcular(ig, { dum: '2026-01-01', ref: '2026-07-01' });   // 181 dias = 25+6
    assert.equal(r2.marcos.find(m => m.id === 'morfo').estado, 'passou');
    assert.equal(r2.marcos.find(m => m.id === 'totg').estado, 'agora');   // 24+0 a 28+0 e hoje 25+6
    assert.equal(r2.marcos.find(m => m.id === 'tri2').estado, 'agora');
    const txt = textoMarcos(ig, r);
    assert.match(txt, /Calendário da gestação/);
    assert.ok(!txt.includes('Rastreio de pré-eclâmpsia'));   // só essenciais
    assert.match(textoMarcos(ig, r, { soEssenciais: false }), /Rastreio de pré-eclâmpsia/);
});
