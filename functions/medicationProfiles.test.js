const test = require('node:test');
const assert = require('node:assert/strict');
const { planProfileRegexmed, presentableName, nameKey } = require('./medicationProfiles.js');

const cmed = (over = {}) => ({
    name: 'Losartana Potássica', trade_name: 'Cozaar', registro_anvisa: '1000000010011', ean_list: ['789'],
    form: 'Comprimido', concentration: '50mg', presentation: '50 mg Com CT BL X 30', base_cost: 8, ...over,
});
const profile = (c, regexmed) => ({ cmed: { ...c, source_version_id: 'v8' }, ...(regexmed ? { regexmed } : {}) });

test('perfil novo: nome do sistema vem do CMED e fica ativo', () => {
    const r = planProfileRegexmed(cmed(), null, 'v9');
    assert.equal(r.kind, 'added');
    assert.deepEqual(r.regexmed, {
        status: 'active', inactivated_at: null, inactivated_in_version: null,
        name: 'Losartana Potássica', trade_name: 'Cozaar', first_seen_version: 'v9',
        ativos: [{ nome: 'Losartana', sal: 'Potássica', forma_salina: 'Losartana Potássica', hidratacao: null, tipo: 'ativo' }],
        ativos_confianca: 'alta', ativos_origem: 'regra',
    });
});

test('perfil antigo sem regexmed: o nome que o sistema já mostrava vira o nome do sistema', () => {
    const c = cmed();
    const r = planProfileRegexmed(cmed({ name: 'LOSARTANA (NOVO)' }), profile(c), 'v9');
    assert.equal(r.regexmed.name, 'Losartana Potássica');
    assert.equal(r.regexmed.first_seen_version, 'v8');
});

test('nome do sistema nunca é sobrescrito; nome novo da CMED vai para revisão', () => {
    const c = cmed();
    const p = profile(c, { name: 'Losartana Potássica', trade_name: 'Cozaar', status: 'active', first_seen_version: 'v5' });
    const r = planProfileRegexmed(cmed({ trade_name: 'Cozaar Novo' }), p, 'v9');
    assert.equal('name' in r.regexmed, false);
    assert.equal('trade_name' in r.regexmed, false);
    assert.equal(r.nameReview, true);
    assert.equal(r.regexmed.name_review.cmed_trade_name, 'Cozaar Novo');
});

test('alterado, igual e reativado', () => {
    const c = cmed();
    const ativo = profile(c, { name: 'x', trade_name: 'y', status: 'active', first_seen_version: 'v5' });
    assert.equal(planProfileRegexmed(cmed(), ativo, 'v9').kind, 'unchanged');
    assert.equal(planProfileRegexmed(cmed({ base_cost: 9 }), ativo, 'v9').kind, 'changed');
    const inativo = profile(c, { name: 'x', trade_name: 'y', status: 'inactive', first_seen_version: 'v5' });
    const r = planProfileRegexmed(cmed(), inativo, 'v9');
    assert.equal(r.kind, 'reactivated');
    assert.equal(r.regexmed.status, 'active');
});

test('nome só com a fórmula: ";" vira " – " no perfil novo e no perfil antigo', () => {
    assert.equal(presentableName('Levonorgestrel;etinilestradiol'), 'Levonorgestrel – Etinilestradiol');
    assert.equal(presentableName('Losartana Potássica'), 'Losartana Potássica');
    const novo = planProfileRegexmed(cmed({ name: 'Levonorgestrel;etinilestradiol', trade_name: 'Neovlar' }), null, 'v9');
    assert.equal(novo.regexmed.name, 'Levonorgestrel – Etinilestradiol');
    const c = cmed({ name: 'Levonorgestrel;etinilestradiol', trade_name: 'Neovlar' });
    const antigo = planProfileRegexmed(c, profile(c, { name: 'Levonorgestrel;etinilestradiol', trade_name: 'Neovlar', status: 'active', first_seen_version: 'v5' }), 'v9');
    assert.equal(antigo.regexmed.name, 'Levonorgestrel – Etinilestradiol');
    assert.equal('trade_name' in antigo.regexmed, false);
});

test('revisão de nome ignora ordem das substâncias, maiúscula, acento e separador; limpa marcação antiga', () => {
    assert.equal(nameKey('Levonorgestrel;etinilestradiol'), nameKey('Etinilestradiol – levonorgestrel'));
    assert.equal(nameKey('Cloridrato de Bupivacaína;glicose'), nameKey('GLICOSE + cloridrato de bupivacaina'));
    assert.notEqual(nameKey('Beta-long'), nameKey('Beta long'));
    const c = cmed({ name: 'Etinilestradiol;levonorgestrel', trade_name: 'Neovlar' });
    const p = profile(cmed({ name: 'Levonorgestrel;etinilestradiol', trade_name: 'Neovlar' }),
        { name: 'Levonorgestrel – Etinilestradiol', trade_name: 'Neovlar', status: 'active', first_seen_version: 'v5', name_review: { cmed_name: 'x', seen_in_version: 'v8' } });
    const r = planProfileRegexmed(c, p, 'v9');
    assert.equal(r.nameReview, false);
    assert.equal('name_review' in r.regexmed, true);
    assert.notEqual(r.regexmed.name_review?.cmed_name, 'x');
    const novo = planProfileRegexmed(cmed({ name: 'Losartana Potássica', trade_name: 'Cozaar Novo' }),
        profile(cmed(), { name: 'Losartana Potássica', trade_name: 'Cozaar', status: 'active', first_seen_version: 'v5' }), 'v9');
    assert.equal(novo.nameReview, true);
});

test('nome da CMED já dispensado na revisão não é marcado de novo; um nome diferente volta a ser', () => {
    const c = cmed();
    const base = { name: 'Losartana Potássica', trade_name: 'Cozaar', status: 'active', first_seen_version: 'v5',
        name_review_dismissed: { cmed_name: 'Losartana Potássica', cmed_trade_name: 'Cozaar Novo' },
        name_review: { cmed_name: 'Losartana Potássica', cmed_trade_name: 'Cozaar Novo', seen_in_version: 'v8' } };
    const r1 = planProfileRegexmed(cmed({ trade_name: 'COZAAR novo' }), profile(c, base), 'v9');
    assert.equal(r1.nameReview, false);
    assert.equal('name_review' in r1.regexmed, true);   // marca antiga é apagada (FieldValue.delete)
    const r2 = planProfileRegexmed(cmed({ trade_name: 'Cozaar Outro' }), profile(c, base), 'v9');
    assert.equal(r2.nameReview, true);
});

test('padronização: cada parte com maiúscula inicial, acento corrigido, idempotente', () => {
    assert.equal(presentableName('Cloreto de Sodio'), 'Cloreto de Sódio');
    assert.equal(presentableName('SODIO'), 'SÓDIO');
    assert.equal(presentableName('acido acetilsalicilico;cafeina'), 'Ácido acetilsalicílico – Cafeína');
    assert.equal(presentableName('Cassia angustifolia'), 'Cassia angustifolia');
    assert.equal(presentableName('Hidroxiureia'), 'Hidroxiureia');
    const uma = presentableName('cloreto de sodio;glicose');
    assert.equal(presentableName(uma), uma);
    assert.equal(nameKey('Cloreto de Sodio'), nameKey('Cloreto de Sódio'));
});

test('marca: siglas, grafias próprias, "+" colado, ® e texto de portaria; idempotente', () => {
    const { presentableTradeName } = require('./medicationProfiles.js');
    assert.equal(presentableTradeName('Alenthus Xr'), 'Alenthus XR');
    assert.equal(presentableTradeName('Lamitor Cd'), 'Lamitor CD');
    assert.equal(presentableTradeName('Zomig/zomig Od'), 'Zomig/zomig OD');
    assert.equal(presentableTradeName('Bextra Im/iv'), 'Bextra IM/IV');
    assert.equal(presentableTradeName('Aas'), 'AAS');
    assert.equal(presentableTradeName('Furp-metronidazol'), 'FURP-metronidazol');
    assert.equal(presentableTradeName('Novorapid'), 'NovoRapid');
    assert.equal(presentableTradeName('Xr'), 'Xr');          // sigla só depois da primeira palavra
    assert.equal(presentableTradeName('Latuda®'), 'Latuda');
    assert.equal(presentableTradeName('Cloridrato de Tramadol (port. 344/98, L-a2)'), 'Cloridrato de Tramadol');
    assert.equal(presentableTradeName('Olmesartana Medoxomila+hidroclorotiazida'), 'Olmesartana Medoxomila + Hidroclorotiazida');
    assert.equal(presentableTradeName('Cetoconazol+dipropionato de Betametasona+sulfato de Neomicina'),
        'Cetoconazol + Dipropionato de Betametasona + Sulfato de Neomicina');
    for (const n of ['Alenthus Xr', 'Latuda®', 'Losartana+hidroclorotiazida', 'Tylenol Dc', 'Cataflampro']) {
        const um = presentableTradeName(n);
        assert.equal(presentableTradeName(um), um);
    }
    assert.equal(nameKey('Latuda®'), nameKey('Latuda'));
    assert.equal(nameKey('Lorazepam (port.344/98, Lista B1)'), nameKey('Lorazepam'));
});

test('marca: grafias confirmadas por João (siglas pouco comuns) e idempotência', () => {
    const { presentableTradeName } = require('./medicationProfiles.js');
    const { GRAFIAS_CONFIRMADAS } = require('./brandNames.js');
    assert.equal(Object.keys(GRAFIAS_CONFIRMADAS).length, 22);
    assert.equal(presentableTradeName('Diosmin Sdu'), 'Diosmin SDU');
    assert.equal(presentableTradeName('DIOSMIN SDU'), 'Diosmin SDU');
    assert.equal(presentableTradeName('Coristina D Pro'), 'Coristina D PRO');
    assert.equal(presentableTradeName('Depura'), 'DePURA');
    assert.equal(presentableTradeName('Ambisome'), 'AmBisome');
    assert.equal(presentableTradeName('Funed - Talidomida'), 'FUNED - Talidomida');
    assert.equal(presentableTradeName('Rifamicina Sv Sódica'), 'Rifamicina SV Sódica');
    for (const v of Object.values(GRAFIAS_CONFIRMADAS)) assert.equal(presentableTradeName(v), v);
    assert.equal(presentableTradeName('Diosmin Sdu 500'), 'Diosmin Sdu 500');   // só o nome exato
});

test('marca no Sync: perfil antigo com "Teld Hct" é corrigido sem abrir revisão de nome', () => {
    const c = cmed({ name: 'Telmisartana', trade_name: 'Teld Hct' });
    const p = profile(c, { name: 'Telmisartana', trade_name: 'Teld Hct', status: 'active', first_seen_version: 'v5' });
    const r = planProfileRegexmed(c, p, 'v9');
    assert.equal(r.regexmed.trade_name, 'Teld HCT');
    assert.equal(r.nameReview, false);
    const novo = planProfileRegexmed(cmed({ trade_name: 'Latuda®' }), null, 'v9');
    assert.equal(novo.regexmed.trade_name, 'Latuda');
});

test('ativos no Sync: grava só com confiança alta, não mexe no nome e respeita o manual', () => {
    const c = cmed({ name: 'Cloridrato de Metformina; Glibenclamida', trade_name: 'Glucovance' });
    const novo = planProfileRegexmed(c, null, 'v8');
    assert.equal(novo.regexmed.name, 'Cloridrato de Metformina – Glibenclamida');
    assert.deepEqual(novo.regexmed.ativos.map(a => a.nome), ['Metformina', 'Glibenclamida']);
    assert.equal(novo.regexmed.ativos[0].sal, 'Cloridrato');
    assert.equal(novo.regexmed.ativos_origem, 'regra');
    assert.ok(!JSON.stringify(novo.regexmed).includes('undefined'));

    // perfil já com os mesmos ativos: nada a regravar
    const igual = planProfileRegexmed(c, profile(c, { ...novo.regexmed, status: 'active' }), 'v9');
    assert.equal(igual.regexmed.ativos, undefined);

    // decisão manual nunca é sobrescrita
    const manual = planProfileRegexmed(c, profile(c, { name: 'Cloridrato de Metformina – Glibenclamida', trade_name: 'Glucovance', status: 'active', first_seen_version: 'v5', ativos: [{ nome: 'X' }], ativos_origem: 'manual' }), 'v9');
    assert.equal(manual.regexmed.ativos, undefined);

    // confiança baixa: não grava
    const incerto = planProfileRegexmed(cmed({ name: 'Succinato Sódico', trade_name: 'Teste' }), null, 'v8');
    assert.equal(incerto.regexmed.ativos, undefined);
});

test('ativos no Sync: eletrólito grava íon, valência e massa molar', () => {
    const p = planProfileRegexmed(cmed({ name: 'Sulfato de Magnésio Heptaidratado', trade_name: 'Sulfato de Magnésio' }), null, 'v8');
    const a = p.regexmed.ativos[0];
    assert.equal(a.tipo, 'eletrolito');
    assert.equal(a.ion, 'Mg');
    assert.equal(a.massa_molar, 246.48);
});

test('ativos no Sync: eletrólito grava cátion e ânion separados (ions)', () => {
    const { planAtivos } = require('./medicationProfiles.js');
    const [a] = planAtivos('Cloreto de Sódio').ativos;
    assert.deepEqual(a.ions.map(i => [i.simbolo, i.carga]), [['Na', 1], ['Cl', -1]]);
});

test('Sync: grava regexmed.calculo para glicose 5% e apaga quando a apresentação deixa de qualificar', () => {
    const { planProfileRegexmed } = require('./medicationProfiles');
    const cmed = { name: 'Glicose', trade_name: 'Glicose', substances_detailed: [{ name: 'Glicose' }], concentration_list: ['5%'], unit_volume: '500mL' };
    const novo = planProfileRegexmed(cmed, null, 'v1');
    assert.strictEqual(novo.regexmed.calculo.kcal_por_embalagem, 85);
    const semDado = planProfileRegexmed({ ...cmed, unit_volume: null }, { regexmed: { name: 'Glicose', trade_name: 'Glicose', first_seen_version: 'v1', calculo: novo.regexmed.calculo }, cmed: {} }, 'v2');
    assert.ok(semDado.regexmed.calculo && semDado.regexmed.calculo.constructor.name !== 'Object');
});

test('Sync: grava regexmed.sais_ions para injetável e apaga quando deixa de qualificar', () => {
    const cmed = { name: 'Ceftriaxona Sódica', trade_name: 'X', presentation: '1 G Po Liof Sol Inj IV Cx 50 FA Vd Trans', substances_detailed: [{ name: 'Ceftriaxona Sódica' }], concentration_list: ['1g'], unit_volume: null };
    const novo = planProfileRegexmed(cmed, null, 'v1');
    assert.strictEqual(novo.regexmed.sais_ions.total.Na, 3.61);
    const comprimido = planProfileRegexmed({ ...cmed, presentation: '1 G Com Ct Bl Al Plas Trans X 28' }, { regexmed: { name: 'Ceftriaxona Sódica', trade_name: 'X', first_seen_version: 'v1', sais_ions: novo.regexmed.sais_ions }, cmed: {} }, 'v2');
    assert.ok(comprimido.regexmed.sais_ions && comprimido.regexmed.sais_ions.constructor.name !== 'Object');
});
