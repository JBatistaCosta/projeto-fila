import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTextoResultados, separarGrupos } from './resultadosTexto.js';
import { formVazio, aplicarTextoNoForm, coletaDoForm } from './resultadosForm.js';
import { validarColeta } from './resultadosLab.js';

// Os exemplos reais de prontuário que o João enviou (sem dados de paciente).
const EX = {
    sepse: `* LAB (11/12/2026 - 08:15): HB 10,8 G/DL | HT 32,4% | LEUCÓCITOS 18.450/MM³ (BASTÕES 12% / SEGMENTADOS 76% / LINFÓCITOS 8% / MONÓCITOS 4%) | PLAQUETAS 118.000/MM³ | PCR 184 MG/L | UREIA 112 MG/DL | CREATININA 2,6 MG/DL | NA+ 134 MEQ/L | K+ 5,4 MEQ/L | LACTATO ARTERIAL 3,4 MMOL/L.
* GASOMETRIA ARTERIAL (AA): PH 7,28 | PCO2 29 MMHG | PO2 74 MMHG | HCO3- 13,5 MEQ/L | BE -11,2 | SATO2 93%.
* EAS / SUMÁRIO DE URINA: DENSIDADE 1.025 | PH 5,5 | LEUCÓCITOS INCONTÁVEIS | HEMÁCIAS 18 P/C | NITRITO POSITIVO | BACTERIÚRIA INTENSA.`,
    sca: `* LAB (11/12/2026 - 10:30): HB 14,1 G/DL | HT 42,0% | LEUCÓCITOS 9.800/MM³ (S/ DESVIO) | PLAQUETAS 245.000/MM³ | TROPONINA I ULTRASSENSÍVEL (0H) 48 NG/L -&gt; (3H) 612 NG/L | CK-MB 44 U/L | UREIA 46 MG/DL | CREATININA 1,1 MG/DL | NA+ 140 MEQ/L | K+ 4,1 MEQ/L | MAGNÉSIO 1,9 MG/DL | GLICEMIA 168 MG/DL | INR 1,05 | TTPA 28 SEG (REL 0,98).`,
    uti: `* EXAMES LAB (11/12): HB 8,4 | HT 25,2 | LEUC 14.200 (BAST 6%) | PLAQ 165.000 | PCR 96 | UR 88 | CR 1,9 | NA 146 | K 3,8 | MG 2,1 | CAI 1,12 | TGO 54 | TGP 48 | BT 1,4 (BD 0,9 / BI 0,5) | ALBUMINA 2,4 | INR 1,24.
* GASO (VM - FIO2 45%): PH 7,36 | PCO2 41 | PO2 92 | HCO3 22,8 | BE -2,1 | SATO2 97% | RELAÇÃO P/F 204 | LACTATO 1,6.`,
    ubs: `* EXAMES LABORATORIAIS (04/12/2026): GLICEMIA DE JEJUM 148 MG/DL | HBA1C 7,9% | COLESTEROL TOTAL 218 MG/DL | HDL 38 MG/DL | LDL (CALCULADO) 136 MG/DL | TRIGLICERÍDEOS 220 MG/DL | CREATININA 0,95 MG/DL | TFG (CKD-EPI) 78 ML/MIN/1,73M² | UREIA 34 MG/DL | NA+ 139 MEQ/L | K+ 4,5 MEQ/L | ÁCIDO ÚRICO 6,8 MG/DL | TSH 2,84 MUI/L | T4 LIVRE 1,15 NG/DL | RAC (RELAÇÃO ALBUMINA/CREATININA URINÁRIA) 42 MG/G.`,
    prenatal: `* ROTINA PRÉ-NATAL (02/12/2026): TIPAGEM SANGUÍNEA O POSITIVO | COOMBS INDIRETO NEGATIVO | HB 12,2 G/DL | HT 36,8% | LEUCÓCITOS 8.100/MM³ | PLAQUETAS 270.000/MM³ | GLICEMIA JEJUM 82 MG/DL | VDRL NÃO REAGENTE | ANTI-HIV 1/2 NÃO REAGENTE | HBSAG NÃO REAGENTE | ANTI-HCV NÃO REAGENTE | TOXOPLASMOSE IGG REAGENTE / IGM NÃO REAGENTE | RUBÉOLA IGG REAGENTE / IGM NÃO REAGENTE | EAS SEM ALTERAÇÕES | UROCULTURA NEGATIVA.`,
    dengue: `* LAB D1 (09/12): HB 13,5 | HT 40,2% | LEUC 4.100 (LINF 52%) | PLAQ 142.000 | NS1 REAGENTE.
* LAB D3 (11/12): HB 15,2 | HT 45,8% (HEMOCONCENTRAÇÃO &gt; 10%) | LEUC 2.850 | PLAQ 68.000 | TGO 112 | TGP 94 | ALBUMINA 3,3.`,
    figado: `* LAB (11/12/2026): HB 11,9 | HT 35,5% | LEUC 13.600 (SEG 81%) | PLAQ 198.000 | AMILASE 1.240 U/L | LIPASE 1.890 U/L | TGO 210 U/L | TGP 265 U/L | FA 410 U/L | GGT 580 U/L | BT 5,8 MG/DL (BD 4,6 / BI 1,2) | LDH 340 U/L | TRIGLICERÍDEOS 195 MG/DL | CÁLCIO TOTAL 8,6 MG/DL | PCR 115 MG/L.`,
    exemplo: `EXAMES LABORATORIAIS (09/12/2026):
- HEMOGRAMA: HM 3,68 | HB 11,1 G/DL | HT 32,0% | VCM 87,0 | RDW 16,8% (ANEMIA NORMOCÍTICA/NORMOCRÔMICA LEVE) | LEUCÓCITOS 9.670/MM³ (BAST 0% / SEG 79% [7.639] / LINF 12,3% [1.189] — NEUTROFILIA RELATIVA E LINFOPENIA) | PLAQUETAS 335.000/MM³.
- FUNÇÃO RENAL: UREIA 57 MG/DL | CREATININA 0,80 MG/DL.
- MARCADOR INFLAMATÓRIO: PCR 29,48 MG/DL (ELEVAÇÃO ACENTUADA — SUGESTIVO DE PROCESSO INFECCIOSO BACTERIANO ASSOCIADO / SEPSE DE FOCO PULMONAR PRECIPITANDO DESCOMPENSAÇÃO CARDÍACA E CHOQUE MISTO).`,
};
const ler = (t) => lerTextoResultados(t, { hoje: '2026-12-11' });
const achar = (c, id, extra = {}) => c.itens.find((i) => i.exameId === id && Object.entries(extra).every(([k, v]) => i[k] === v));

test('sepse: valores, unidade, diferencial, urina e exame desconhecido como livre', () => {
    const r = ler(EX.sepse);
    assert.equal(r.coletas.length, 1);
    const c = r.coletas[0];
    assert.equal(c.data, '2026-12-11');
    assert.deepEqual([achar(c, 'hb').valor, achar(c, 'hb').unidade], [10.8, 'g/dL']);
    assert.deepEqual([achar(c, 'leuco').valor, achar(c, 'leuco').unidade], [18450, '/mm³']);
    assert.deepEqual([achar(c, 'bast').valor, achar(c, 'seg').valor, achar(c, 'linf').valor, achar(c, 'mono').valor], [12, 76, 8, 4]);
    assert.equal(achar(c, 'lactato').valor, 3.4);   // "LACTATO ARTERIAL 3,4"
    assert.equal(achar(c, 'lactato').unidade, 'mmol/L');
    assert.equal(achar(c, 'be').valor, -11.2);
    assert.equal(achar(c, 'hco3').valor, 13.5);
    assert.equal(achar(c, 'pco2').unidade, 'mmHg');
    assert.equal(achar(c, 'urina-densidade').valor, 1.025);   // 1.025 é densidade, não 1025
    assert.equal(achar(c, 'urina-ph').valor, 5.5);
    assert.equal(achar(c, 'urina-leuco').texto, 'Incontáveis');
    assert.deepEqual([achar(c, 'urina-hemacias').valor, achar(c, 'urina-hemacias').unidade], [18, '/campo']);
    assert.equal(achar(c, 'urina-nitrito').texto, 'Positivo');
    assert.equal(achar(c, 'urina-bacterias').texto, 'Intensa');   // bacteriúria = bactérias na urina (catálogo do EAS)
    assert.ok(!c.itens.some((i) => i.livre));
});

test('dor torácica: série troponina 0 h/3 h, TTPA com relação, comentário ignorado', () => {
    const c = ler(EX.sca).coletas[0];
    assert.deepEqual([achar(c, 'troponina', { tempoH: 0 }).valor, achar(c, 'troponina', { tempoH: 3 }).valor], [48, 612]);
    assert.equal(achar(c, 'troponina', { tempoH: 3 }).unidade, 'ng/L');
    assert.equal(achar(c, 'ttpa').valor, 28);
    assert.equal(achar(c, 'ttpa-rel').valor, 0.98);
    assert.equal(achar(c, 'leuco').valor, 9800);
    assert.ok(ler(EX.sca).ignorados.includes('S/ DESVIO'));
    assert.ok(!c.itens.some((i) => i.livre));
});

test('UTI compacta: sem unidades (assumidas, marcadas), observação da gasometria, relação P/F', () => {
    const c = ler(EX.uti).coletas[0];
    assert.equal(c.data, '2026-12-11');
    assert.deepEqual([achar(c, 'hb').valor, achar(c, 'hb').unidade, achar(c, 'hb').unidadeAssumida], [8.4, 'g/dL', true]);
    assert.equal(achar(c, 'bast').unidadeAssumida, false);   // "6%" veio com unidade
    assert.equal(achar(c, 'bi').valor, 0.5);
    assert.equal(achar(c, 'cai').valor, 1.12);
    assert.equal(achar(c, 'pf').valor, 204);
    assert.equal(achar(c, 'inr').unidade, '');
    assert.match(c.observacao, /VM - FIO2 45%/);
    assert.ok(ler(EX.uti).avisos.some((a) => /sem ano/.test(a)));
});

test('UBS: LDL calculado, TFG, RAC, ácido úrico, T4 livre', () => {
    const r = ler(EX.ubs), c = r.coletas[0];
    assert.equal(c.data, '2026-12-04');
    assert.deepEqual([achar(c, 'hba1c').valor, achar(c, 'hba1c').unidade], [7.9, '%']);
    assert.equal(achar(c, 'glicemia').valor, 148);
    assert.equal(achar(c, 'ldl').valor, 136);
    assert.equal(achar(c, 'tfg').unidade, 'mL/min/1,73m²');
    assert.equal(achar(c, 'acido-urico').valor, 6.8);
    assert.equal(achar(c, 't4l').valor, 1.15);
    assert.equal(achar(c, 'tsh').unidade, 'mUI/L');
    assert.equal(achar(c, 'rac').valor, 42);
    assert.ok(r.ignorados.includes('CALCULADO'));
});

test('pré-natal: qualitativos e dupla IgG/IgM', () => {
    const c = ler(EX.prenatal).coletas[0];
    assert.equal(c.data, '2026-12-02');
    assert.equal(achar(c, 'tipagem').texto, 'O positivo');
    assert.equal(achar(c, 'hiv').texto, 'Não reagente');
    assert.deepEqual([achar(c, 'toxo-igg').texto, achar(c, 'toxo-igm').texto], ['Reagente', 'Não reagente']);
    assert.deepEqual([achar(c, 'rubeola-igg').texto, achar(c, 'rubeola-igm').texto], ['Reagente', 'Não reagente']);
    assert.equal(achar(c, 'eas').texto, 'Sem alterações');
    assert.equal(achar(c, 'urocultura').texto, 'Negativa');
    assert.equal(achar(c, 'glicemia').valor, 82);
});

test('dengue: dois dias viram duas coletas; comentário ">" ignorado (&gt;)', () => {
    const r = ler(EX.dengue);
    assert.deepEqual(r.coletas.map((c) => c.data), ['2026-12-09', '2026-12-11']);
    assert.equal(achar(r.coletas[0], 'ns1').texto, 'Reagente');
    assert.equal(achar(r.coletas[0], 'linf').valor, 52);
    assert.equal(achar(r.coletas[1], 'ht').valor, 45.8);
    assert.equal(achar(r.coletas[1], 'plaq').valor, 68000);
    assert.ok(r.ignorados.includes('HEMOCONCENTRAÇÃO > 10%'));
});

test('fígado/pâncreas: milhar com ponto, bilirrubinas', () => {
    const c = ler(EX.figado).coletas[0];
    assert.equal(achar(c, 'amilase').valor, 1240);
    assert.equal(achar(c, 'lipase').valor, 1890);
    assert.equal(achar(c, 'bt').valor, 5.8);
    assert.deepEqual([achar(c, 'bd').valor, achar(c, 'bi').valor], [4.6, 1.2]);
    assert.equal(achar(c, 'ca').valor, 8.6);
    assert.equal(achar(c, 'ggt').valor, 580);
});

test('hemograma com absolutos entre colchetes e comentários interpretativos nunca viram resultado', () => {
    const r = ler(EX.exemplo), c = r.coletas[0];
    assert.equal(r.coletas.length, 1);
    assert.equal(c.data, '2026-12-09');   // data só no cabeçalho, linhas seguintes herdam
    assert.equal(achar(c, 'seg', { unidade: '%' }).valor, 79);
    assert.equal(achar(c, 'seg', { unidade: '/mm³' }).valor, 7639);
    assert.equal(achar(c, 'linf', { unidade: '/mm³' }).valor, 1189);
    assert.equal(achar(c, 'rdw').valor, 16.8);
    assert.equal(achar(c, 'pcr').valor, 29.48);
    assert.equal(achar(c, 'pcr').unidade, 'mg/dL');
    assert.ok(!c.itens.some((i) => /sepse|sugestivo|anemia/i.test(i.nome + i.texto)));
    assert.ok(r.ignorados.some((x) => /SUGESTIVO DE PROCESSO/.test(x)));
});

test('texto livre numa linha: "em dd/mm/aaaa" cria outra coleta; sem data avisa', () => {
    const r = ler('Hb 13,2; Ht 40; Leuco 7.800; TSH 2,1 em 05/12/2026');
    assert.equal(r.coletas.length, 2);
    const tsh = r.coletas.find((c) => c.data === '2026-12-05');
    assert.equal(tsh.itens[0].valor, 2.1);
    const semData = r.coletas.find((c) => c.data === '');
    assert.deepEqual(semData.itens.map((i) => i.exameId), ['hb', 'ht', 'leuco']);
    assert.ok(r.avisos.some((a) => /não traz a data/.test(a)));
});

test('texto vazio ou sem exames: avisa e não inventa nada', () => {
    assert.deepEqual(ler('').coletas, []);
    const r = ler('Paciente bem, sem queixas. Retorno em 30 dias.');
    assert.deepEqual(r.coletas, []);
    assert.ok(r.avisos.length >= 1);
});

test('comparadores e data inválida', () => {
    const c = ler('(10/01/2026): PCR <0,5 mg/L | HIV não reagente').coletas[0];
    assert.deepEqual([c.itens[0].valor, c.itens[0].sinal], [0.5, '<']);
    const r = ler('(31/02/2026): HB 13');
    assert.ok(r.avisos.some((a) => /Data inválida/.test(a)));
    assert.equal(r.coletas[0].data, '');
});

test('barra do formulário: preenche cartões, atualiza o mesmo exame, bloqueia várias datas', () => {
    const f = formVazio('2026-12-11');
    let r = aplicarTextoNoForm(f, 'hb 13,2 tsh 2,1 pcr 29,5 mg/dl');
    assert.equal(r.novos, 3);
    assert.equal(f.itens.find((i) => i.exameId === 'pcr').unidade, 'mg/dL');
    assert.equal(f.itens.find((i) => i.exameId === 'hb').assumida, true);
    r = aplicarTextoNoForm(f, 'hb 11,0');
    assert.deepEqual([r.novos, r.atualizados], [0, 1]);
    assert.equal(f.itens.filter((i) => i.exameId === 'hb').length, 1);
    assert.equal(f.itens.find((i) => i.exameId === 'hb').valorTxt, '11');
    const bloq = aplicarTextoNoForm(f, 'LAB D1 (09/12): HB 13,5\nLAB D3 (11/12): HB 15,2');
    assert.match(bloq.bloqueado, /mais de uma data/);
    const c = coletaDoForm(f);
    assert.deepEqual(validarColeta(c, '2026-12-11'), []);
});

test('barra: data única do texto vira a data do formulário vazio', () => {
    const f = formVazio('2026-12-11');
    aplicarTextoNoForm(f, '(04/12/2026): HB 13,2');
    assert.equal(f.data, '2026-12-04');
    assert.equal(f.itens.length, 1);
});

test('digitação sem separador não corta unidade parecida com exame (seg) nem o diferencial', () => {
    const c = ler('(10/12/2026): ttpa 28 seg inr 1,1 vdrl não reagente hiv não reagente').coletas[0];
    assert.deepEqual(c.itens.map((i) => i.exameId), ['ttpa', 'inr', 'vdrl', 'hiv']);
    assert.equal(c.itens[0].unidade, 'seg');
    assert.equal(c.itens[3].texto, 'Não reagente');
});

test('EAS completo: no contexto de urina glicose/sangue/cetonas são da urina; fora dele, glicose é glicemia', () => {
    const c = ler('(10/12/2026): EAS: aspecto límpido | cor amarelo citrino | densidade 1.020 | ph 6,0 | proteínas negativo | glicose negativo | cetonas ausentes | bilirrubina negativo | urobilinogênio normal | sangue negativo | nitrito negativo | leucócitos 3 /campo | hemácias 1 /campo | células epiteliais raras | cilindros ausentes | cristais ausentes | bactérias raras | muco ausente').coletas[0];
    assert.deepEqual(c.itens.filter((i) => !i.exameId.startsWith('urina-')), []);
    assert.equal(achar(c, 'urina-glicose').texto, 'Negativo');
    assert.equal(achar(c, 'urina-celulas').texto, 'Raras');
    assert.equal(achar(c, 'urina-densidade').valor, 1.02);
    assert.equal(c.itens.length, 18);
    const fora = ler('(10/12/2026): glicose 90 mg/dL').coletas[0];
    assert.equal(fora.itens[0].exameId, 'glicemia');
});

test('grupos com chaves: EAS { ... } dá contexto de urina e o resto da linha segue normal', () => {
    const r = ler('(10/12/2026): HB 11,0 | EAS { densidade 1.025, ph 5,5, glicose negativo, leucócitos 12 /campo } | PCR 29 mg/dL');
    const c = r.coletas[0];
    assert.equal(r.coletas.length, 1);
    assert.deepEqual(c.itens.map((i) => i.exameId), ['hb', 'urina-densidade', 'urina-ph', 'urina-glicose', 'urina-leuco', 'pcr']);
    assert.equal(achar(c, 'urina-densidade').valor, 1.025);
    assert.deepEqual(r.ignorados, []);
});

test('grupos com parênteses (só nomes de grupo) e cabeçalho "(...):" não é grupo', () => {
    const c = ler('(10/12/2026): Leucograma (leuc 9.800 seg 70 linf 20 mono 6 eos 3 baso 1) Coagulograma { tp 12 seg inr 1,1 ttpa 30 seg }').coletas[0];
    assert.deepEqual(c.itens.map((i) => i.exameId), ['leuco', 'seg', 'linf', 'mono', 'eos', 'baso', 'tp', 'inr', 'ttpa']);
    const g = ler('GASOMETRIA ARTERIAL (AA): PH 7,28 | PCO2 29').coletas[0];
    assert.deepEqual(g.itens.map((i) => i.exameId), ['ph', 'pco2']);
    assert.deepEqual(separarGrupos('LAB (11/12/2026): HB 10'), ['LAB (11/12/2026): HB 10']);
});

test('grupo com rótulo livre entre chaves e eritrograma em parênteses', () => {
    const c = ler('(10/12/2026) Eritrograma (hm 4,5 hb 13 ht 40 vcm 88)').coletas[0];
    assert.deepEqual(c.itens.map((i) => i.exameId), ['hm', 'hb', 'ht', 'vcm']);
    const d = ler('(10/12/2026): Sumário de urina { dens 1.010 }').coletas[0];
    assert.equal(d.itens[0].exameId, 'urina-densidade');
});

test('"Inferior a 200" vira sinal <; ASO é o exame ASLO; TFG por etnia são exames separados', () => {
    const r = lerTextoResultados('(10/12/2026): ASO Inferior a 200,0 UI/mL\nRFG Caucasianos 119.3 ml/min/1,73m² ‹ref= > 90›\nRFG Afro Americanos 137.42 ml/min/1,73m² ‹ref= > 90›');
    const it = r.coletas[0].itens;
    assert.equal(it[0].exameId, 'aslo'); assert.equal(it[0].sinal, '<'); assert.equal(it[0].valor, 200);
    assert.deepEqual(it.slice(1).map((x) => x.exameId), ['tfg-caucas', 'tfg-afro']);
    assert.equal(it[2].refTexto, '> 90');
});
