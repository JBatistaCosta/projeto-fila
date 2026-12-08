// Crescimento infantil pelas curvas da OMS (z-score e percentil). Cálculo em utils/crescimentoOms.js; tabelas em data/curvasOms.js (geradas das planilhas oficiais da OMS). Status: a conferir.
import { CURVAS_OMS } from '../curvasOms.js';
import { INDICADORES, VELOCIDADES, DIAS_MES, idadeEmDias, calcularIndicador, calcularVelocidade, curvaIndicador, ZS_PERCENTIS } from '../../utils/crescimentoOms.js';
import { svgCurvas } from '../../utils/graficoCurvas.js';
import { hojeSaoPaulo } from '../../utils/idade.js';

const hojeISO = () => { const h = hojeSaoPaulo(); return `${h.year}-${String(h.month).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`; };
const num = (x) => (x === undefined || x === '' ? null : Number(x));
const fmt = (n, c) => { const t = n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }); return /^-0(,0+)?$/.test(t) ? t.slice(1) : t; };   // sem "-0,00"
const idadeTxt = (d) => { const m = Math.floor(d / DIAS_MES); const r = Math.round(d - m * DIAS_MES); return `${m} ${m === 1 ? 'mês' : 'meses'} e ${r} ${r === 1 ? 'dia' : 'dias'}`; };

/** Idade em dias (corrigida pela prematuridade até 24 meses) e os indicadores que dá para calcular com o que foi preenchido. */
function analisar(v) {
    const dataMed = v.dataMedida || hojeISO();
    const idadeReal = idadeEmDias(v.nascimento, dataMed);
    if (idadeReal === null) return { idadeReal: null, itens: [], avisos: [] };
    // IG ao nascer em dias (semanas completas + dias); a termo = 280 dias, pré-termo = menos de 259 dias (37 semanas)
    const igSem = num(v.igNascer);
    const ig = igSem === null ? null : igSem + (num(v.igDias) || 0) / 7;
    const igDiasTot = igSem === null ? null : igSem * 7 + (num(v.igDias) || 0);
    const corrige = igDiasTot !== null && igDiasTot < 259 && idadeReal < 730;
    const faltou = igDiasTot === null ? 0 : 280 - igDiasTot;
    const idade = corrige ? Math.max(0, idadeReal - faltou) : idadeReal;
    const peso = num(v.peso), est = num(v.estatura), pc = num(v.pc);
    // Comprimento (deitado) abaixo de 24 meses e estatura (em pé) a partir dos 24 meses; medida feita do outro jeito: +0,7 ou -0,7 cm (OMS)
    const ajuste = idade <= 1856 ? (idade < 730 && v.posicao === 'pe' ? 0.7 : idade >= 730 && v.posicao === 'deitado' ? -0.7 : 0) : 0;
    const estOms = est === null ? null : est + ajuste;
    const pedidos = [];
    if (peso !== null) pedidos.push({ indicador: 'pi', valor: peso });
    if (est !== null) pedidos.push({ indicador: 'ei', valor: estOms });
    if (peso !== null && est !== null) pedidos.push({ indicador: 'imc', valor: peso / ((est / 100) ** 2) });
    if (peso !== null && est !== null) pedidos.push({ indicador: 'pe', valor: peso, estaturaCm: estOms });
    if (pc !== null) pedidos.push({ indicador: 'pc', valor: pc });
    for (const ind of ['pb', 'pt', 'ps']) if (num(v[ind]) !== null) pedidos.push({ indicador: ind, valor: num(v[ind]) });
    const itens = [], avisos = [];
    for (const p of pedidos) {
        // IMC e peso para estatura só entram nos pedidos acima; peso para estatura vale até 5 anos, IMC para a idade em qualquer idade da tabela
        const r = calcularIndicador(CURVAS_OMS, { ...p, sexo: v.sexo, idadeDias: idade });
        if (r.erro) { if (!(p.indicador === 'pe' && idade > 1856) && !(p.indicador === 'pc' && idade > 1856) && !(p.indicador === 'pi' && idade > 3652)) avisos.push(r.erro); continue; }
        itens.push({ ...p, ...r });
    }
    // Velocidades: comparam a medida de agora com a anterior (peso em g, comprimento e perímetro cefálico em cm); idades com a mesma correção da prematuridade
    const velocidades = [];
    const dataAnt = v.dataAnterior || '';
    if (dataAnt) {
        const idadeAntReal = idadeEmDias(v.nascimento, dataAnt);
        if (idadeAntReal === null || idadeAntReal >= idadeReal) avisos.push('Velocidade: a data da medida anterior precisa estar entre o nascimento e a data das medidas.');
        else {
            const idadeAnt = corrige ? Math.max(0, idadeAntReal - faltou) : idadeAntReal;
            const pares = [['vp', peso, num(v.pesoAnterior), 1000], ['vc', est, num(v.estaturaAnterior), 1], ['vh', pc, num(v.pcAnterior), 1]];
            for (const [tipo, atual, ant, f] of pares) {
                if (atual === null || ant === null) continue;
                const r = calcularVelocidade(CURVAS_OMS, { tipo, sexo: v.sexo, idade1Dias: idadeAnt, idade2Dias: idade, incremento: (atual - ant) * f });
                if (r.erro) avisos.push(r.erro); else velocidades.push({ tipo, incremento: (atual - ant) * f, ...r });
            }
            if (!velocidades.length && !avisos.length) avisos.push('Velocidade: preencha a medida anterior do mesmo tipo da medida de agora (peso, comprimento ou perímetro cefálico).');
        }
    }
    return { idadeReal, idade, corrige, ig, igDias: igDiasTot, ajuste, itens, velocidades, avisos, dataMed };
}

export default {
    id: 'crescimento-oms',
    nome: 'Crescimento infantil: z-score e percentil (curvas da OMS)',
    tipo: 'formula',
    especialidades: ['pediatria'],
    finalidade: 'Calcular z-score, percentil e classificação de peso, estatura (comprimento), IMC, peso para a estatura, perímetro cefálico, perímetro do braço, pregas cutâneas e velocidades de crescimento pelas curvas da OMS (0 a 19 anos).',
    populacao: 'Crianças e adolescentes de 0 a 19 anos. Peso para a idade vale até 10 anos; peso para a estatura, perímetro cefálico, perímetro do braço e pregas, até 5 anos (braço e pregas a partir de 3 meses); velocidades, entre 0 e 24 meses.',
    naoUsarSe: [
        'As curvas da OMS descrevem o crescimento esperado de crianças saudáveis; não foram feitas para prematuros extremos nem para síndromes com curva própria (por exemplo síndrome de Down). Para prematuros, a calculadora usa a idade corrigida até 24 meses quando a idade gestacional ao nascer é informada.',
        'A interpretação depende de várias medidas ao longo do tempo (a curva de crescimento), não de um ponto isolado.',
        'Confira as unidades: peso em kg, medidas em cm. Medidas biologicamente improváveis geram aviso.',
    ],
    campos: [
        { id: 'sexo', secao: 'Paciente', rotulo: 'Sexo', tipo: 'escolha', opcoes: [{ valor: 'F', rotulo: 'Feminino' }, { valor: 'M', rotulo: 'Masculino' }], doPaciente: 'sexo' },
        { id: 'nascimento', rotulo: 'Data de nascimento', tipo: 'data', doPaciente: 'nascimento' },
        { id: 'igNascer', rotulo: 'Idade gestacional ao nascer', tipo: 'numero', unidade: 'semanas', min: 22, max: 42, passo: 1, opcional: true, dica: 'Opcional. Abaixo de 37 semanas, a idade é corrigida até os 24 meses.' },
        { id: 'igDias', rotulo: 'Dias além das semanas', tipo: 'numero', unidade: 'dias', min: 0, max: 6, passo: 1, opcional: true, dica: 'De 0 a 6. Ex.: 32 semanas e 4 dias. A correção usa os dias exatos até 40 semanas (280 dias).' },
        { id: 'dataMedida', secao: 'Medidas de hoje', rotulo: 'Data das medidas (vazio = hoje)', tipo: 'data', opcional: true },
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 0.3, max: 200, passo: 0.01, opcional: true, doPaciente: 'peso' },
        { id: 'estatura', rotulo: 'Comprimento ou estatura', tipo: 'numero', unidade: 'cm', min: 30, max: 230, passo: 0.1, opcional: true, doPaciente: 'altura' },
        { id: 'posicao', rotulo: 'Como a estatura foi medida', tipo: 'escolha', padrao: 'auto', opcoes: [{ valor: 'auto', rotulo: 'Como o esperado pela idade (deitado até 2 anos, em pé depois)' }, { valor: 'deitado', rotulo: 'Deitado (comprimento)' }, { valor: 'pe', rotulo: 'Em pé (estatura)' }] },
        { id: 'pc', rotulo: 'Perímetro cefálico', tipo: 'numero', unidade: 'cm', min: 20, max: 70, passo: 0.1, opcional: true },
        { id: 'pb', secao: 'Perímetro do braço e pregas', rotulo: 'Perímetro do braço (3 meses a 5 anos)', tipo: 'numero', unidade: 'cm', min: 5, max: 30, passo: 0.1, opcional: true, dica: 'Ponto médio entre o acrômio e o olécrano, braço esquerdo.' },
        { id: 'pt', rotulo: 'Prega cutânea tricipital (3 meses a 5 anos)', tipo: 'numero', unidade: 'mm', min: 1, max: 40, passo: 0.1, opcional: true },
        { id: 'ps', rotulo: 'Prega cutânea subescapular (3 meses a 5 anos)', tipo: 'numero', unidade: 'mm', min: 1, max: 40, passo: 0.1, opcional: true },
        { id: 'dataAnterior', secao: 'Medida anterior (para velocidade de crescimento)', rotulo: 'Velocidade: data da medida anterior', tipo: 'data', opcional: true, dica: 'Opcional. A OMS tem velocidade de peso (intervalos de 1, 2, 3, 4 ou 6 meses) e de comprimento e perímetro cefálico (2, 3, 4 ou 6 meses) até 24 meses. Preencha a data e os valores anteriores abaixo.' },
        { id: 'pesoAnterior', rotulo: 'Velocidade: peso anterior', tipo: 'numero', unidade: 'kg', min: 0.3, max: 30, passo: 0.01, opcional: true },
        { id: 'estaturaAnterior', rotulo: 'Velocidade: comprimento anterior', tipo: 'numero', unidade: 'cm', min: 30, max: 120, passo: 0.1, opcional: true },
        { id: 'pcAnterior', rotulo: 'Velocidade: perímetro cefálico anterior', tipo: 'numero', unidade: 'cm', min: 20, max: 60, passo: 0.1, opcional: true },
    ],
    faltaDados: (v) => {
        if (idadeEmDias(v.nascimento, v.dataMedida || hojeISO()) === null) return 'datas coerentes (a data das medidas não pode ser anterior ao nascimento)';
        return ['peso', 'estatura', 'pc', 'pb', 'pt', 'ps'].every((k) => num(v[k]) === null) ? 'pelo menos uma medida (peso, estatura/comprimento, perímetro cefálico, perímetro do braço ou prega)' : '';
    },
    calcular: (v) => { const a = analisar(v); return a.itens.length + a.velocidades.length; },
    extras: (v) => {
        const a = analisar(v);
        const e = [{ rotulo: 'Idade', texto: idadeTxt(a.idadeReal) }];
        if (a.corrige) e.push({ rotulo: 'Idade corrigida usada nas curvas', texto: `${idadeTxt(a.idade)} (nasceu com ${Math.floor(a.igDias / 7)} semanas${a.igDias % 7 ? ` e ${a.igDias % 7} ${a.igDias % 7 === 1 ? 'dia' : 'dias'}` : ''})` });
        for (const i of a.itens) {
            const pct = i.percentil < 0.1 ? 'abaixo de 0,1' : i.percentil > 99.9 ? 'acima de 99,9' : fmt(i.percentil, 1);
            e.push({ rotulo: INDICADORES[i.indicador].nome, texto: `z = ${fmt(i.z, 2)}${i.ajustado ? ' (ajustado pela OMS)' : ''}; percentil ${pct}; ${i.classificacao}${i.improvavel ? ' (valor biologicamente improvável: confira a medida)' : ''}` });
        }
        for (const x of a.velocidades) {
            const pct = x.percentil < 0.1 ? 'abaixo de 0,1' : x.percentil > 99.9 ? 'acima de 99,9' : fmt(x.percentil, 1);
            const inc = x.tipo === 'vp' ? `${fmt(x.incremento, 0)} g` : `${fmt(x.incremento, 1)} cm`;
            e.push({ rotulo: `${VELOCIDADES[x.tipo].nome} (intervalo de ${x.intervalo} ${x.intervalo === 1 ? 'mês' : 'meses'})`, texto: `${inc}; z = ${fmt(x.z, 2)}; percentil ${pct}; ${x.classificacao}${x.improvavel ? ' (valor biologicamente improvável: confira as medidas)' : ''}` });
        }
        for (const t of a.avisos) e.push({ rotulo: 'Atenção', texto: t });
        if (a.ajuste) e.push({ rotulo: 'Correção da posição', texto: `${a.ajuste > 0 ? '+' : '−'}0,7 cm na estatura (medida de um jeito diferente do esperado pela idade, como a OMS orienta)` });
        return e;
    },
    // Gráficos: por indicador, um em escore z (-3 a +3) e um em percentis (3, 15, 50, 85, 97), ambos com o ponto da criança e z e percentil
    graficos: (v) => {
        const a = analisar(v);
        const out = [];
        const COR_P = { 3: '#b91c1c', 15: '#ea580c', 50: '#15803d', 85: '#ea580c', 97: '#b91c1c' };
        const pctTxt = (p) => (p < 0.1 ? '< 0,1' : p > 99.9 ? '> 99,9' : fmt(p, p < 10 || p > 90 ? 1 : 0));
        for (const i of a.itens) {
            const info = INDICADORES[i.indicador];
            const pe = i.indicador === 'pe';
            const x = pe ? i.estaturaCm : a.idade / DIAS_MES;
            const base = {
                xRotulo: pe ? 'Comprimento/estatura (cm)' : 'Idade (anos e meses)',
                yRotulo: `${i.indicador === 'imc' ? 'IMC' : info.nome.split(' ')[0]} (${info.unidade})`,
            };
            const sexoTxt = v.sexo === 'F' ? 'meninas' : 'meninos';
            const texto = `z ${fmt(i.z, 2)} · percentil ${pctTxt(i.percentil)}`;
            const cz = curvaIndicador(CURVAS_OMS, v.sexo, i.indicador, a.idade);
            const cp = curvaIndicador(CURVAS_OMS, v.sexo, i.indicador, a.idade, ZS_PERCENTIS.map((q) => q.z));
            cp.series.forEach((s, k) => { const p = ZS_PERCENTIS[k].p; Object.assign(s, { rotulo: `P${p}`, cor: COR_P[p], forte: true, tracejado: p === 3 || p === 97 }); });
            const z = svgCurvas({ ...base, titulo: `${info.nome} — ${sexoTxt} (escore z)`, eixo: cz.eixo, xs: cz.xs, series: cz.series, ponto: { x, y: i.valor, texto } });
            const p = svgCurvas({ ...base, titulo: `${info.nome} — ${sexoTxt} (percentis)`, eixo: cp.eixo, xs: cp.xs, series: cp.series, ponto: { x, y: i.valor, texto } });
            if (z) out.push({ z, p });
        }
        return out;
    },
    casasDecimais: 0,
    unidadeResultado: '',
    ocultarValor: true,
    faixas: [],
    notas: [
        'Método LMS da OMS: z = ((medida ÷ M)^L − 1) ÷ (L × S) (ou ln(medida ÷ M) ÷ S quando L = 0); o percentil vem do z pela curva normal. Até 5 anos usa a tabela do dia de vida (sem interpolar); de 5 a 19 anos usa a tabela mensal, com interpolação linear entre os meses.',
        'Fora de ±3, peso para a idade, IMC e peso para a estatura usam o z "ajustado" recomendado pela OMS (não extrapola a cauda da curva); estatura para a idade e perímetro cefálico não são ajustados.',
        'Classificação (cortes de z da OMS, a conferir): peso para a idade abaixo de −2 baixo e abaixo de −3 muito baixo; estatura para a idade abaixo de −2 baixa e abaixo de −3 muito baixa; IMC e peso para a estatura abaixo de −2 magreza, abaixo de −3 magreza acentuada, acima de +1 risco de sobrepeso (até 5 anos) ou sobrepeso (a partir de 5 anos), acima de +2 sobrepeso ou obesidade, acima de +3 obesidade; perímetro cefálico abaixo de −2 ou acima de +2 merece atenção.',
        'A OMS usa comprimento (deitado) abaixo de 24 meses e estatura (em pé) a partir de 24 meses. Se a medida foi feita de outro jeito, soma 0,7 cm (em pé antes de 24 meses) ou subtrai 0,7 cm (deitado depois de 24 meses).',
        'Perímetro do braço e pregas tricipital e subescapular: tabelas da OMS por dia de vida de 3 meses a 5 anos (sem classificação oficial da OMS; o aviso usa ±2 só como referência). Pregas em mm, braço em cm.',
        'Velocidades da OMS (incrementos): o z usa o incremento entre duas medidas (peso em g; comprimento e perímetro cefálico em cm) e a idade na primeira medida em meses completos; no peso soma-se a constante Delta da tabela (400 g no intervalo de 1 mês). A tolerância do intervalo é de cerca de 9 dias. A OMS recomenda olhar a velocidade junto das curvas de crescimento; abaixo de −2 ou acima de +2 é só um sinal para investigar (corte a conferir).',
        'Os padrões de 0 a 5 anos são de 2006 (crianças amamentadas, de seis países); a referência de 5 a 19 anos é de 2007. Entre 61 e 228 meses a tabela é mensal.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'WHO Multicentre Growth Reference Study Group. WHO Child Growth Standards: length/height-for-age, weight-for-age, weight-for-length, weight-for-height and body mass index-for-age: methods and development. Geneva: World Health Organization, 2006.', link: 'https://www.who.int/tools/child-growth-standards/standards' },
        { citacao: 'WHO Multicentre Growth Reference Study Group. WHO Child Growth Standards: head circumference-for-age, arm circumference-for-age, triceps skinfold-for-age and subscapular skinfold-for-age. Acta Paediatr Suppl 2007;450.', link: 'https://www.who.int/tools/child-growth-standards/standards/arm-circumference-for-age' },
        { citacao: 'WHO Multicentre Growth Reference Study Group. WHO Child Growth Standards: growth velocity based on weight, length and head circumference: methods and development. Geneva: World Health Organization, 2009.', link: 'https://www.who.int/tools/child-growth-standards/standards/weight-velocity' },
        { citacao: 'de Onis M, Onyango AW, Borghi E, Siyam A, Nishida C, Siekmann J. Development of a WHO growth reference for school-aged children and adolescents. Bull World Health Organ 2007;85(9):660-667.', link: 'https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators' },
    ],
    mudancas: [{ versao: '5', data: '2026-12-08', texto: 'Idade gestacional ao nascer com campo de dias (semanas + dias): a correção da prematuridade usa os dias exatos até 280 dias. Campos agrupados em seções.' }, { versao: '4', data: '2026-11-30', texto: 'Eixo da idade dos gráficos: números só nos anos e traços nos meses intermediários.' }, { versao: '3', data: '2026-11-30', texto: 'Gráficos das curvas da OMS com o ponto da criança, um por indicador, em escore z (−3 a +3) ou em percentis (3, 15, 50, 85, 97), com z e percentil no ponto.' }, { versao: '2', data: '2026-11-30', texto: 'Acrescentados perímetro do braço, pregas tricipital e subescapular (3 meses a 5 anos) e velocidades de peso, comprimento e perímetro cefálico (0 a 24 meses), das tabelas oficiais da OMS.' }, { versao: '1', data: '2026-11-30', texto: 'Criada a partir das tabelas oficiais de z-score da OMS (padrões 0 a 5 anos e referência 5 a 19 anos).' }],
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [
        { id: 'tabelas', rotulo: 'Tabelas da OMS (L, M, S)', descricao: 'Geradas por script das planilhas oficiais; conferir amostras contra a tabela da OMS ou o WHO Anthro.' },
        { id: 'classificacao', rotulo: 'Cortes de classificação', descricao: 'Cortes de z da OMS escritos de memória; conferir com o Caderno da Criança do Ministério da Saúde.' },
        { id: 'velocidades', rotulo: 'Velocidades (incrementos) da OMS', descricao: 'Regra do intervalo, linha pela idade inicial em meses completos, Delta do peso e corte de ±2 escritos por mim; conferir com a página da OMS e o WHO Anthro.' },
        { id: 'braco-pregas', rotulo: 'Perímetro do braço e pregas', descricao: 'Sem classificação oficial da OMS; o texto de ±2 é só referência; conferir.' },
        { id: 'correcao', rotulo: 'Idade corrigida e correção de posição (0,7 cm)', descricao: 'Regras escritas de memória (OMS); conferir.' },
    ],
    versao: '5', atualizadoEm: '2026-12-08',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Tabelas públicas da OMS (uso livre com citação da fonte); textos próprios.',
    status: 'a_conferir',
    casosTeste: [
        // menino ao nascer, 3,3464 kg = mediana (M) da OMS: 1 indicador calculado (peso para a idade)
        { valores: { sexo: 'M', nascimento: '2026-01-01', dataMedida: '2026-01-01', peso: '3,3464' }, valor: 1, avisos: 0 },
        // menina de 1 ano (dia 365), peso, estatura e PC: peso/idade, estatura/idade, IMC, peso/estatura e PC = 5 indicadores
        { valores: { sexo: 'F', nascimento: '2025-01-01', dataMedida: '2026-01-01', peso: '9', estatura: '74', pc: '45' }, valor: 5, avisos: 0 },
        // adolescente de 15 anos: peso/idade (até 10 anos), peso/estatura e PC não existem: só estatura/idade e IMC = 2
        { valores: { sexo: 'M', nascimento: '2011-01-01', dataMedida: '2026-01-01', peso: '55', estatura: '168' }, valor: 2, avisos: 0 },
        // menino de 1 ano: braço 14 cm, prega tricipital 8 mm e subescapular 6 mm = 3 indicadores
        { valores: { sexo: 'M', nascimento: '2025-01-01', dataMedida: '2026-01-01', pb: '14', pt: '8', ps: '6' }, valor: 3, avisos: 0 },
        // velocidade: menino que pesava 4 kg aos 30 dias e 5,6 kg aos 91 dias (intervalo de 2 meses): peso e velocidade de peso = 2 itens
        { valores: { sexo: 'M', nascimento: '2026-01-01', dataMedida: '2026-04-02', peso: '5.6', dataAnterior: '2026-01-31', pesoAnterior: '4' }, valor: 2, avisos: 0 },
        // intervalo de 45 dias não existe na tabela de comprimento: só estatura/idade (1 item) e a velocidade vira aviso
        { valores: { sexo: 'M', nascimento: '2026-01-01', dataMedida: '2026-03-01', estatura: '58', dataAnterior: '2026-01-15', estaturaAnterior: '53' }, valor: 1 },
        { valores: { sexo: 'M', nascimento: '2026-01-10', dataMedida: '2026-01-01', peso: '3' }, faltando: ['datas coerentes (a data das medidas não pode ser anterior ao nascimento)'] },
        { valores: { sexo: 'M', nascimento: '2026-01-01', dataMedida: '2026-01-10' }, faltando: ['pelo menos uma medida (peso, estatura/comprimento, perímetro cefálico, perímetro do braço ou prega)'] },
    ],
};
