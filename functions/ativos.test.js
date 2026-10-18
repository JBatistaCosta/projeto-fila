const test = require('node:test');
const assert = require('node:assert/strict');
const { ativoDaParte, ativosDoNome, mEqPorGrama } = require('./ativos.js');

const nomes = (n) => ativosDoNome(n).ativos.map(a => a.nome);

test('o nome já é o ativo', () => {
    assert.deepEqual(nomes('Estradiol'), ['Estradiol']);
    assert.equal(ativosDoNome('Losartana').confianca, 'alta');
    assert.deepEqual(nomes('Ácido Acetilsalicílico'), ['Ácido Acetilsalicílico']);
});

test('sal na frente: o ativo sai e o sal fica guardado', () => {
    const a = ativoDaParte('Cloridrato de Fluoxetina');
    assert.equal(a.nome, 'Fluoxetina');
    assert.equal(a.sal, 'Cloridrato');
    assert.equal(a.forma_salina, 'Cloridrato de Fluoxetina');
    assert.equal(ativoDaParte('Besilato de Anlodipino').nome, 'Anlodipino');
    assert.equal(ativoDaParte('Valerato de Estradiol').sal, 'Valerato');
});

test('hidratação sai do nome e fica registrada', () => {
    const a = ativoDaParte('Cloridrato de Ciprofloxacino Monoidratado');
    assert.equal(a.nome, 'Ciprofloxacino');
    assert.equal(a.sal, 'Cloridrato');
    assert.equal(a.hidratacao, 'Monoidratado');
    assert.equal(ativoDaParte('Amoxicilina Tri-hidratada').nome, 'Amoxicilina');
});

test('base de contra-íon e adjetivo no fim', () => {
    const a = ativoDaParte('Alendronato de Sódio');
    assert.equal(a.nome, 'Alendronato');
    assert.equal(a.sal, 'Sódio');
    const l = ativoDaParte('Losartana Potássica');
    assert.equal(l.nome, 'Losartana');
    assert.equal(l.sal, 'Potássica');
    assert.equal(ativoDaParte('Clorpromazina Cloridrato').sal, 'Cloridrato');
});

test('Picossulfato de Sódio: fármaco + contra-íon, não eletrólito', () => {
    const a = ativoDaParte('Picossulfato de Sódio');
    assert.equal(a.tipo, 'ativo');
    assert.equal(a.nome, 'Picossulfato');
    assert.equal(a.sal, 'Sódio');
});

test('associações: um ativo por parte, cada um com seu sal', () => {
    const r = ativosDoNome('Cloridrato de Metformina – Glibenclamida');
    assert.deepEqual(r.ativos.map(a => a.nome), ['Metformina', 'Glibenclamida']);
    assert.deepEqual(r.ativos.map(a => a.sal), ['Cloridrato', null]);
    assert.deepEqual(nomes('Levonorgestrel – Etinilestradiol'), ['Levonorgestrel', 'Etinilestradiol']);
});

test('eletrólitos: composto inteiro, íon, valência e mEq por grama', () => {
    const nacl = ativoDaParte('Cloreto de Sódio');
    assert.equal(nacl.tipo, 'eletrolito');
    assert.equal(nacl.nome, 'Cloreto de Sódio');
    assert.equal(nacl.ion, 'Na');
    assert.equal(nacl.massa_molar, 58.44);
    assert.equal(mEqPorGrama(nacl), 17.11);
    assert.equal(mEqPorGrama(ativoDaParte('Cloreto de Potássio')), 13.41);
    assert.equal(mEqPorGrama(ativoDaParte('Bicarbonato de Sódio')), 11.9);
});

test('eletrólito hidratado: a massa molar inclui a água do nome', () => {
    const mg = ativoDaParte('Sulfato de Magnésio Heptaidratado');
    assert.equal(mg.ion, 'Mg');
    assert.equal(mg.valencia, 2);
    assert.equal(mg.massa_molar, 246.48);
    assert.equal(mg.hidratacao, 'Heptaidratado');
    assert.equal(mEqPorGrama(mg), 8.11);
    assert.equal(ativoDaParte('Cloreto de Cálcio Di-hidratado').massa_molar, 147.01);
});

test('eletrólito sem hidratação no nome: usa a forma comercial padrão', () => {
    const mg = ativoDaParte('Sulfato de Magnésio');
    assert.equal(mg.massa_molar, 246.48);      // heptaidratado (ampola 50%: 500 mg/mL = 4,06 mEq/mL)
    assert.equal(mEqPorGrama(mg), 8.11);
    assert.equal(mEqPorGrama(ativoDaParte('Cloreto de Cálcio')), 13.6);   // dihidratado (10%: 1,36 mEq/mL)
    assert.equal(mEqPorGrama(ativoDaParte('Gluconato de Cálcio')), 4.65); // rótulo: 100 mg/mL = 0,465 mEq/mL
    assert.equal(mEqPorGrama(ativoDaParte('Acetato de Sódio')), 12.19);   // rótulo: 164 mg/mL = 2 mEq/mL
    assert.equal(mEqPorGrama(ativoDaParte('Cloreto de Magnésio')), 9.84);
    assert.equal(mEqPorGrama(ativoDaParte('Citrato de Sódio')), 10.2);
    assert.equal(mEqPorGrama(ativoDaParte('Citrato de Potássio')), 9.25);
    assert.equal(ativoDaParte('Sulfato de Magnésio').confianca, 'alta');
});

test('o nome manda: hidratação escrita vence a forma padrão', () => {
    assert.equal(ativoDaParte('Gluconato de Cálcio Monoidratado').massa_molar, 448.39);
    assert.equal(ativoDaParte('Sulfato de Magnésio Anidro').massa_molar, 120.37);
});

test('lítio, bário, alumínio e zinco não são eletrólitos de reposição', () => {
    for (const n of ['Carbonato de Lítio', 'Sulfato de Bário', 'Hidróxido de Alumínio', 'Sulfato de Zinco']) {
        const a = ativoDaParte(n);
        assert.equal(a.tipo, 'ativo', n);
        assert.equal(a.nome, n);
        assert.equal(a.ion, undefined);
    }
    assert.equal(ativoDaParte('Cloreto de Sódio').tipo, 'eletrolito');
});

test('biológicos e extratos ficam sem ativo simples', () => {
    assert.equal(ativosDoNome('Vacina Influenza').confianca, 'sem_ativo');
    assert.deepEqual(nomes('Polissacarídeo de Pneumococo'), []);
});

test('sem "de" ou nomes longos vão para revisão', () => {
    assert.equal(ativosDoNome('Succinato Sódico').confianca, 'revisar');
    assert.equal(ativosDoNome('Heparina de Baixo Peso Molecular').confianca, 'revisar');
});

test('conhecidos (DCB) elevam a confiança', () => {
    const c = new Set(['fluoxetina']);
    assert.equal(ativosDoNome('Cloridrato de Fluoxetina', { conhecidos: c }).confianca, 'alta');
    assert.equal(ativosDoNome('Cloridrato de Zzzzina', { conhecidos: c }).confianca, 'media');
});

test('"Gliconato" do catálogo vale como gluconato (mEq do cálcio)', () => {
    const a = ativoDaParte('Gliconato de Cálcio');
    assert.equal(a.tipo, 'eletrolito');
    assert.equal(a.ion, 'Ca');
    assert.equal(a.massa_molar, 430.37);
    assert.equal(ativoDaParte('Gliconato de Zinco').tipo, 'ativo');
});

test('adjetivo dissódico sai do nome mesmo com hidratação', () => {
    const a = ativoDaParte('Pemetrexede Dissódico Heptaidratado');
    assert.equal(a.nome, 'Pemetrexede');
    assert.equal(a.sal, 'Dissódico');
    assert.equal(a.hidratacao, 'Heptaidratado');
});

test('micronizado não faz parte do nome do ativo', () => {
    const a = ativoDaParte('Valerato de Estradiol Micronizado');
    assert.equal(a.nome, 'Estradiol');
    assert.equal(a.sal, 'Valerato');
});

test('éster de sal com adjetivo na frente vira ativo + sal', () => {
    const d = ativoDaParte('Fosfato Dissódico de Dexametasona');
    assert.equal(d.nome, 'Dexametasona');
    assert.equal(d.sal, 'Fosfato Dissódico');
    const t = ativoDaParte('Maleato Ácido de Timolol');
    assert.equal(t.nome, 'Timolol');
    assert.equal(t.sal, 'Maleato Ácido');
    assert.equal(ativoDaParte('Succinato Sódico de Hidrocortisona').nome, 'Hidrocortisona');
});

test('sais de ferro viram Ferro + sal', () => {
    for (const n of ['Sulfato Ferroso', 'Sulfato Ferroso Heptaidratado', 'Sulfato Ferroso Dessecado']) assert.equal(ativoDaParte(n).nome, 'Ferro', n);
    assert.equal(ativoDaParte('Sulfato Ferroso').sal, 'Sulfato');
    const g = ativoDaParte('Glicinato Férrico');
    assert.equal(g.nome, 'Ferro');
    assert.equal(g.sal, 'Glicinato');
});

test('aviso "(port. 344/98 ...)" não entra no nome do ativo', () => {
    const r = ativosDoNome('Levodopa – Carbidopa (port. 344/98 Lista C 1)');
    assert.deepEqual(r.ativos.map((a) => a.nome), ['Levodopa', 'Carbidopa']);
    assert.equal(ativoDaParte('Ribavirina (port. 344/98 Lista C 1)').nome, 'Ribavirina');
});

test('hidrobrometo na frente vira sal', () => {
    const c = ativoDaParte('Hidrobrometo de Citalopram (port. 344/98 Lista C 1)');
    assert.equal(c.nome, 'Citalopram');
    assert.equal(c.sal, 'Hidrobrometo');
});

test('grafias longas e compostos conhecidos da revisão', () => {
    assert.deepEqual(ativosDoNome('Diosmina – Flavonóides Expressos em Hesperidina').ativos.map((a) => a.nome), ['Diosmina', 'Hesperidina']);
    const d = ativoDaParte('Mesilato de Etexilato de Dabigatrana');
    assert.equal(d.nome, 'Dabigatrana');
    assert.equal(d.sal, 'Mesilato de Etexilato');
    const f = ativoDaParte('Sacarato de Hidróxido Férrico');
    assert.equal(f.nome, 'Ferro');
    assert.equal(f.sal, 'Sacarato de Hidróxido');
    assert.equal(ativoDaParte('Butil Brometo de Escopolamina').nome, 'Escopolamina');
    assert.equal(ativoDaParte('Monofosfato de Riboflavina Sódica').sal, 'Monofosfato Sódica');
    assert.equal(ativoDaParte('Cloreto de Cálcio 2h2o').massa_molar, 147.01);
    assert.equal(ativoDaParte('Carbonato de Sódio').massa_molar, 105.99);
    assert.equal(ativoDaParte('Glicerofosfato de Sódio').confianca, 'media');
});

test('água como veículo não é ativo e não derruba a associação', () => {
    for (const n of ['Água Estéril para Injeção', 'Água para Injeção Q.s.p.', 'Água para Injetáveis Qsp']) {
        assert.equal(ativosDoNome(n).confianca, 'sem_ativo', n);
        assert.deepEqual(ativosDoNome(n).ativos, [], n);
    }
    assert.equal(ativosDoNome('Cloreto de Sódio – Água para Injeção').confianca, 'alta');
});

test('eletrólito separa cátion e ânion com mEq/g de cada', () => {
    const [a] = ativosDoNome('Cloreto de Sódio').ativos;
    assert.deepEqual(a.ions.map((i) => [i.simbolo, i.carga]), [['Na', 1], ['Cl', -1]]);
    assert.equal(a.ions[0].mEq_por_g, 17.11);
    assert.equal(a.ions[1].mEq_por_g, 17.11);
    const [c] = ativosDoNome('Sulfato de Magnésio').ativos;
    assert.deepEqual(c.ions.map((i) => [i.simbolo, i.carga]), [['Mg', 2], ['SO4', -2]]);
});

test('eletrólitos novos: hidróxidos, óxido, gluconato, acetato de Mg e glicerofosfato', () => {
    const mEq = (n) => ativosDoNome(n).ativos[0].ions?.[0].mEq_por_g;
    assert.equal(mEq('Hidróxido de Sódio'), 25);
    assert.equal(mEq('Hidróxido de Magnésio'), 34.29);
    assert.equal(mEq('Óxido de Magnésio'), 49.63);
    assert.equal(mEq('Gliconato de Sódio'), 4.58);
    assert.equal(ativosDoNome('Hidróxido de Magnésio').ativos[0].ions[1].simbolo, 'OH');
    // forma comercial varia: sem hidratação no nome não calcula mEq, mas o ativo continua gravável (média)
    const g = ativosDoNome('Glicerofosfato de Sódio');
    assert.equal(g.confianca, 'media');
    assert.equal(g.ativos[0].ions, undefined);
    assert.equal(ativosDoNome('Acetato de Magnésio Tetraidratado').ativos[0].massa_molar, 214.45);
});
