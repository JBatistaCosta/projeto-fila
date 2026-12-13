import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTextoResultados } from './resultadosTexto.js';
import { normalizarDitado, comandoDeVoz, mesclarFala, gramaticaDitado, gramaticaSiglas, inserirSiglas, ajustarSigla } from './ditado.js';

test('números por extenso viram dígitos', () => {
    const n = normalizarDitado;
    assert.equal(n('hemoglobina dez vírgula oito'), 'hemoglobina 10,8');
    assert.equal(n('hematócrito trinta e dois'), 'hematócrito 32'.replace('ó', 'o'));
    assert.equal(n('leucócitos nove mil seiscentos e setenta'), 'leucocitos 9670');
    assert.equal(n('plaquetas duzentos e cinquenta mil'), 'plaquetas 250000');
    assert.equal(n('creatinina um vírgula vinte e cinco'), 'creatinina 1,25');
    assert.equal(n('tsh zero vírgula zero cinco'), 'tsh 0,05');
    assert.equal(n('pcr vinte e nove vírgula cinco miligramas por decilitro'), 'pcr 29,5 mg/dl');
    assert.equal(n('potássio quatro vírgula dois'), 'potassio 4,2');
    assert.equal(n('glicose cento e dez'), 'glicose 110');
    assert.equal(n('ferritina mil e duzentos'), 'ferritina 1200');
    assert.equal(n('hb dez vírgula oito ht trinta e dois'), 'hb 10,8 ht 32');
    assert.equal(n('sódio cento e quarenta e um'), 'sodio 141');
});

test('números separados não se juntam e texto sem número fica igual', () => {
    assert.equal(normalizarDitado('hb dez ht dez'), 'hb 10 ht 10');
    assert.equal(normalizarDitado('anti hiv não reagente'), 'anti hiv nao reagente');
    assert.equal(normalizarDitado(''), '');
    assert.equal(normalizarDitado('saturação noventa e oito por cento'), 'saturacao 98%');
});

test('comandos de voz', () => {
    assert.deepEqual(comandoDeVoz('hb dez aplicar'), { texto: 'hb dez', comando: 'aplicar' });
    assert.deepEqual(comandoDeVoz('aplicar'), { texto: '', comando: 'aplicar' });
    assert.deepEqual(comandoDeVoz('Limpar'), { texto: '', comando: 'limpar' });
    assert.deepEqual(comandoDeVoz('hb dez'), { texto: 'hb dez', comando: '' });
});

test('siglas faladas letra a letra', () => {
    assert.equal(normalizarDitado('tê ésse agá dois vírgula um'), 'tsh 2,1');
    assert.equal(normalizarDitado('pê cê erre vinte e nove'), 'pcr 29');
    assert.equal(normalizarDitado('tê quatro livre um vírgula quatro'), 't4 livre 1,4');
    assert.equal(normalizarDitado('hb e ht'), 'hb e ht');   // "e" sozinho continua "e"
    assert.equal(normalizarDitado('dê dois'), 'de 2');      // uma letra só não vira sigla
});

test('mescla: vocabulário de exames + português livre, pela confiança', () => {
    const P = (txt) => txt.split(' ').map((x) => { const [w, c] = x.split('='); return { w, c: Number(c) }; });
    // G só ouviu "traços" (confiança baixa) onde havia fala livre: entra o texto livre
    assert.equal(mesclarFala(P('traços=0.18 hemoglobina=1 onze=1'), P('o=1 paciente=1 refere=0.83 a=0.5 dor=1 torácica=1 hemoglobina=0.86 use=0.4')), 'o paciente refere a dor torácica hemoglobina onze');
    // F entendeu mal um termo técnico ("eu considero os" no lugar de "leucócitos"): vale G
    assert.equal(mesclarFala(P('leucócitos=1 nove=1 mil=1'), P('eu=0.57 considero=0.26 os=0.41 nove=1 mil=1')), 'leucócitos nove mil');
    assert.equal(mesclarFala(P('creatinina=1 um=1 vírgula=1 vinte=1 cinco=1'), P('creatinina=1 um=1 veículo=0.5 a=0.5 vinte=1 e=1 cinco=1')), 'creatinina um vírgula vinte cinco');
    assert.equal(mesclarFala('', 'texto livre'), 'texto livre');
    assert.equal(mesclarFala('hb dez', ''), 'hb dez');
    assert.equal(mesclarFala('hemoglobina dez', 'hemoglobina dez'), 'hemoglobina dez');
});

test('gramática é JSON com o vocabulário e [unk]', () => {
    const g = JSON.parse(gramaticaDitado());
    assert.ok(g.includes('[unk]') && g[0].includes('hemoglobina') && g[0].includes('vírgula') && g[0].includes('creatinina'));
});

test('modelo escreve o "e" de "cento e vinte" como "i"/"em" e "treze" como "três e"', () => {
    assert.equal(normalizarDitado('colesterol total cento i oitenta i dois'), 'colesterol total 182');
    assert.equal(normalizarDitado('vcm oitenta em nove'), 'vcm 89');
    assert.equal(normalizarDitado('hemoglobina três e vírgula dois'), 'hemoglobina 13,2');
    assert.equal(normalizarDitado('cálcio nove e vírgula quatro'), 'calcio 9,4');
    assert.equal(normalizarDitado('hemoglobina três vírgula dois'), 'hemoglobina 3,2');   // "três vírgula dois" de verdade continua 3,2
});

test('siglas por letra: sinônimos do modelo, letra perdida e HbA1c', () => {
    assert.equal(normalizarDitado('esse aga dois vírgula cinco'), 'tsh 2,5');            // "tê" perdido: sh → tsh (mais pedida)
    assert.equal(normalizarDitado('ele dê ele cem'), 'ldl 100');
    assert.equal(normalizarDitado('agá bê a um cê sete vírgula um'), 'hba1c 7,1');
    assert.equal(normalizarDitado('pê cê erre zero vírgula quatro'), 'pcr 0,4');
    assert.equal(ajustarSigla('sh'), 'tsh'); assert.equal(ajustarSigla('hbc'), 'hba1c'); assert.equal(ajustarSigla('xyz'), 'xyz');
    assert.equal(normalizarDitado('vê agá ésse doze'), 'vhs 12');
});

test('apelidos padrão e os do médico (que valem primeiro)', () => {
    assert.equal(normalizarDitado('hemoglobina delicada seis vírgula cinco por cento'), 'hba1c 6,5%');
    assert.equal(normalizarDitado('retina quarenta e cinco'), 'ferritina 45');
    assert.equal(normalizarDitado('retina quarenta e cinco', [{ fala: 'retina', escrito: 'tsh' }]), 'tsh 45');
    assert.equal(normalizarDitado('a gata bê'), 'hb');
});

test('inserirSiglas: sequência de letras do reconhecedor de letras entra no lugar do que o vocabulário engoliu', () => {
    const g = [{ w: 'dois', c: 1, s: 1.0, e: 1.3 }, { w: 'vírgula', c: 1, s: 1.3, e: 1.6 }, { w: 'cinco', c: 1, s: 1.6, e: 2.0 }];
    const l = [{ w: 'esse', c: 0.9, s: 0.5, e: 0.7 }, { w: 'agá', c: 0.9, s: 0.7, e: 0.95 }, { w: 'dois', c: 1, s: 1.0, e: 1.3 }];
    assert.equal(mesclarFala(inserirSiglas(g, l), []), 'esse aga dois vírgula cinco');
    assert.equal(normalizarDitado(mesclarFala(inserirSiglas(g, l), [])), 'tsh 2,5');
    // sem tempo (texto puro) ou sem letras: nada muda
    assert.deepEqual(inserirSiglas('dois vírgula cinco', l).map((p) => p.w), ['dois', 'vírgula', 'cinco']);
    assert.deepEqual(inserirSiglas(g, []).map((p) => p.w), ['dois', 'vírgula', 'cinco']);
    // uma letra só ou letras em cima de um exame confiante não entram
    const exame = [{ w: 'hemoglobina', c: 1, s: 0.5, e: 1.2 }, { w: 'dois', c: 1, s: 1.3, e: 1.6 }];
    assert.deepEqual(inserirSiglas(exame, [{ w: 'agá', c: 0.9, s: 0.5, e: 0.8 }, { w: 'bê', c: 0.9, s: 0.8, e: 1.1 }]).map((p) => p.w), ['hemoglobina', 'dois']);
    assert.ok(JSON.parse(gramaticaSiglas())[0].includes('esse'));
});

test('atalhos padrão: nome por extenso vira a sigla (TGO, GGT… que o modelo não consegue soletrar)', () => {
    const lido = (fala) => lerTextoResultados(normalizarDitado(fala), { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId}=${i.valor}`)).join(' ');
    assert.equal(lido('transaminase oxalacética vinte e dois'), 'tgo=22');
    assert.equal(lido('gama glutamil transferase dezoito'), 'ggt=18');
    assert.equal(lido('hormônio tireoestimulante dois vírgula cinco'), 'tsh=2.5');
    assert.equal(lido('proteína c reativa zero vírgula quatro'), 'pcr=0.4');
    assert.equal(lido('te gue o vinte e dois'), 'tgo=22');
    assert.equal(lido('hemoglobina delicada seis vírgula cinco por cento'), 'hba1c=6.5');
});

test('GGT também por "gama GT"', () => {
    const lido = (fala) => lerTextoResultados(normalizarDitado(fala), { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId}=${i.valor}`)).join(' ');
    assert.equal(lido('gama gt dezoito'), 'ggt=18');
    assert.equal(lido('gama gê tê dezoito'), 'ggt=18');
});

test('apelidos padrão por exame: vários por exame, sem repetir fala e sem quebrar o que o leitor já entende', async () => {
    const { EXAMES_APELIDOS, APELIDOS_PADRAO } = await import('../data/apelidosPadraoVoz.js');
    assert.ok(EXAMES_APELIDOS.filter((e) => e.falas.length > 1).length >= 20, 'muitos exames têm mais de um apelido');
    const falas = APELIDOS_PADRAO.map((a) => a.fala);
    assert.equal(new Set(falas).size, falas.length);
    assert.ok(falas.every((f) => f === f.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));
    const lido = (fala) => lerTextoResultados(normalizarDitado(fala), { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId}=${i.valor}`)).join(' ');
    assert.equal(lido('colesterol ldl cem'), 'ldl=100');
    assert.equal(lido('ele de ele cem'), 'ldl=100');
    assert.equal(lido('quarenta e dois'), '');   // "e dois" nunca vira estradiol
});

test('siglas soletradas letra por letra e nomes do EAS/FAN/HbA1c (pedido do João)', () => {
    const lido = (fala) => lerTextoResultados(normalizarDitado(fala), { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId}=${i.valor ?? i.texto}`)).join(' ');
    assert.equal(lido('H.B.A.1.c sete vírgula um'), 'hba1c=7.1');
    assert.equal(lido('h b a um c sete vírgula um'), 'hba1c=7.1');
    assert.equal(lido('hemoglobina glicosilada seis vírgula cinco'), 'hba1c=6.5');
    assert.equal(lido('tê gê ó vinte e dois'), 'tgo=22');
    assert.equal(lido('t g o vinte e dois'), 'tgo=22');
    assert.equal(lido('T.G.P. trinta'), 'tgp=30');
    assert.equal(normalizarDitado('fã reagente'), 'fan reagente');
    assert.equal(normalizarDitado('fam reagente'), 'fan reagente');
    for (const nome of ['urianalise', 'uroanalise', 'e a esse', 'E.A.S.', 'e a s']) assert.equal(normalizarDitado(nome), 'eas', nome);
    assert.equal(normalizarDitado('hemoglobina a 1 c'), 'hba1c');
    assert.equal(normalizarDitado('vitamina d 32'), 'vitamina d 32');   // "d" sozinha não é sigla soletrada
});

test('fala corrida: "por" que some ("seis vírgula cinco cento"), "mil" que some ("sete quatrocentos")', () => {
    assert.equal(normalizarDitado('hba1c seis vírgula cinco cento'), 'hba1c 6,5%');
    assert.equal(normalizarDitado('glicose cento e dez'), 'glicose 110');   // "cento" de verdade não vira %
    assert.equal(normalizarDitado('leucócitos sete quatrocentos'), 'leucocitos 7400');
    assert.equal(normalizarDitado('plaquetas duzentos e cinquenta mil'), 'plaquetas 250000');
    assert.equal(normalizarDitado('hemácias quatro vírgula cinco'), 'hemacias 4,5');
    assert.equal(normalizarDitado('creatinina zero vírgula nove miligramas decilitro'), 'creatinina 0,9 mg/dl');
});
