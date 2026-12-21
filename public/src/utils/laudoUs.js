// Laudo de ultrassonografia (aba "Laudos US" do módulo do médico): motor sem Firebase, para ter teste (laudoUs.test.mjs).
// O médico marca cada órgão como Normal / Alterado / Não avaliado; o texto sai das frases do modelo ("a conferir").
// Nada é interpretado sozinho: a impressão diagnóstica é escrita pelo médico (o botão só SUGERE as frases das opções marcadas).
import { indiceMotilidade, slgIsquemia, FONTE_SCA, criteriosEstenoseAortica, criteriosInsuficienciaMitral, criteriosInsuficienciaAortica, FONTE_VALVAS } from './ecoValvas.js';
import { faixasEstenoseAci, faixasEstenoseVertebral, FONTE_CAROTIDAS, FONTE_VERTEBRAL } from './dopplerCarotideo.js';
import { escapeHtml as esc } from './escapeHtml.js';
import { CENTIS, CENTIS_NOMES } from '../data/centisIntergrowth.js';
import { impressaoModeloLaudo } from './revisaoLaudosUs.js';
import { normalizarClassificacoes, linhasClassificacoes } from './classificacaoUs.js';
import { modalidadeDe, acharModalidade } from '../data/modalidadesLaudo.js';
import { temLexico, normalizarLexico, lexicoVazio, textoLexico } from './lexicoBirads.js';
import { normalizarEcg } from './ecgCriterios.js';

export const ESTADOS = [['normal', 'Normal'], ['alterado', 'Alterado'], ['nao', 'Não avaliado']];
export const MAX = { indicacao: 300, livre: 800, comentarios: 1500, impressao: 2000, medida: 6, data: 10, lesoes: 10, lesaoLocal: 80, lesaoCarac: 200, textoFinal: 2000 };

/** Estruturas que têm opção de nódulo, cisto, massa, coleção etc. ganham o registro estruturado de lesões (ou `lesoes: true` no modelo). */
const RE_LESAO = /nodulo|lesao|massa|cisto|cistica|solida|mioma|colecao|polipo|calculo|placa/i;
export const temLesoes = (orgao) => orgao?.lesoes === true || (orgao?.opcoes || []).some((op) => RE_LESAO.test(op.id || ''));
export const LESAO_VAZIA = () => ({ local: '', comp: '', larg: '', ap: '', carac: '' });
const lesaoVazia = (l) => !l.local && !l.comp && !l.larg && !l.ap && !l.carac && lexicoVazio(l.lexico);
/** Descritores do léxico (se houver) antes das características livres. */
const caracLesao = (l) => [textoLexico(l.lexico), l.carac].filter(Boolean).join(', ');
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Número digitado (aceita vírgula) → número finito ≥ 0, ou `null`. */
export function numero(v) {
    const s = String(v ?? '').trim().replace(',', '.');
    if (!s || !/^\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

/** 12.3 → "12,3" (no máximo 1 casa; inteiro sem vírgula). */
export function fmt(n) {
    const r = Math.round(n * 10) / 10;
    return String(r).replace('.', ',');
}

/** Fator padrão do elipsoide: π/6 (≈ 0,524). A tireoide usa 0,479 (Brunn 1981), definido no modelo. */
export const FATOR_ELIPSOIDE = Math.PI / 6;

/** Volume do elipsoide: a × b × c × fator (cm × cm × cm = mL). Fórmula geométrica, sem valor de referência. */
export function volumeElipsoide(a, b, c, fator = FATOR_ELIPSOIDE) {
    if (![a, b, c].every((x) => Number.isFinite(x) && x > 0)) return null;
    return a * b * c * fator;
}

/** "AAAA-MM-DD" → dia contado em UTC (número de dias desde 1970), ou `null` se a data não existir. */
export function diaUtc(iso) {
    if (!ISO.test(iso || '')) return null;
    const [a, m, d] = iso.split('-').map(Number);
    const t = Date.UTC(a, m - 1, d);
    const x = new Date(t);
    if (x.getUTCFullYear() !== a || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return null;
    return Math.round(t / 86400000);
}
const isoDeDia = (dia) => new Date(dia * 86400000).toISOString().slice(0, 10);
const dataBRiso = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const textoDia = (dia) => dataBRiso(isoDeDia(dia));

const texto = (x, max) => String(x ?? '').replace(/\s+\n/g, '\n').trim().slice(0, max);

export function estadoInicial(modelo) {
    const orgaos = {};
    for (const o of modelo.orgaos) orgaos[o.id] = { estado: 'normal', opcoes: [], medidas: {}, livre: '', lesoes: [] };
    return { orgaos, indicacao: '', dataExame: '', comentarios: '', impressao: '' };
}

/** Garante um estado completo e válido (ids desconhecidos somem; uma opção por grupo). */
export function normalizarEstado(modelo, est = {}) {
    const base = estadoInicial(modelo);
    for (const o of modelo.orgaos) {
        const e = est.orgaos?.[o.id] || {};
        const estado = ESTADOS.some(([k]) => k === e.estado) ? e.estado : 'normal';
        const opcoes = []; const grupos = new Set();
        for (const id of Array.isArray(e.opcoes) ? e.opcoes : []) {
            const op = (o.opcoes || []).find((x) => x.id === id);
            if (!op || opcoes.includes(id)) continue;
            if (op.grupo) { if (grupos.has(op.grupo)) continue; grupos.add(op.grupo); }
            opcoes.push(id);
        }
        const medidas = {};
        for (const m of o.medidas || []) {
            const v = String(e.medidas?.[m.id] ?? '').trim().slice(0, m.data ? MAX.data : MAX.medida);
            if (v && (!m.data || diaUtc(v) !== null)) medidas[m.id] = v;
        }
        const lesoes = temLesoes(o)
            ? (Array.isArray(e.lesoes) ? e.lesoes : []).slice(0, MAX.lesoes).map((l) => ({
                local: texto(l?.local, MAX.lesaoLocal), carac: texto(l?.carac, MAX.lesaoCarac),
                ...(temLexico(o) && !lexicoVazio(l?.lexico) ? { lexico: normalizarLexico(l.lexico) } : {}),
                ...Object.fromEntries(['comp', 'larg', 'ap'].map((k) => [k, String(l?.[k] ?? '').trim().slice(0, MAX.medida)])),
            }))
            : [];
        const txt = texto(e.texto, MAX.textoFinal);
        base.orgaos[o.id] = { estado, opcoes, medidas, livre: texto(e.livre, MAX.livre), lesoes, ...(typeof e.tabela === 'boolean' ? { tabela: e.tabela } : {}), ...(e.textoEditado && txt ? { texto: txt, textoEditado: true } : {}) };
    }
    if (modelo.tracado) base.ecg = normalizarEcg(est.ecg);
    base.indicacao = texto(est.indicacao, MAX.indicacao);
    base.dataExame = diaUtc(est.dataExame) !== null ? est.dataExame : '';
    base.comentarios = texto(est.comentarios, MAX.comentarios);
    if (est.tabela === true) base.tabela = true;
    const cl = normalizarClassificacoes(modelo, est.classificacoes);
    if (Object.keys(cl).length) base.classificacoes = cl;
    base.impressao = texto(est.impressao, MAX.impressao);
    return base;
}

// --- Cálculos (registro): cada um recebe os valores numéricos das medidas listadas em `de` e devolve { valor, unid } ou null.
const semanasDias = (dias) => { const d = Math.round(dias); return `${Math.floor(d / 7)}s ${d % 7}d`; };
const FORA = (faixa) => ({ valor: `fora do intervalo do método (${faixa})`, unid: '' });
const igHadlock = (sem) => (sem >= 12 && sem <= 42 ? { valor: semanasDias(sem * 7), unid: '' } : FORA('12 a 42 semanas'));

/** Idade gestacional (semanas) por Hadlock 1984 (Radiology 152:497), Tabela 1; medidas em cm. */
export const HADLOCK_IG = {
    ig_bpd: ([bpd]) => 9.54 + 1.482 * bpd + 0.1676 * bpd ** 2,
    ig_hc: ([hc]) => 8.96 + 0.54 * hc + 0.0003 * hc ** 3,
    ig_ac: ([ac]) => 8.14 + 0.753 * ac + 0.0036 * ac ** 2,
    ig_fl: ([fl]) => 10.35 + 2.46 * fl + 0.17 * fl ** 2,
    ig_4p: ([bpd, hc, ac, fl]) => 10.85 + 0.06 * hc * fl + 0.67 * bpd + 0.168 * ac,
};

/** Peso fetal estimado, Hadlock 1985 (AJOG 151:333), BPD, HC, AC e FL em cm; resultado em g. */
export const pesoHadlock4 = (bpd, hc, ac, fl) => 10 ** (1.3596 - 0.00386 * ac * fl + 0.0064 * hc + 0.00061 * bpd * ac + 0.0424 * ac + 0.174 * fl);

/** Idade gestacional (dias) pelo comprimento cabeça-nádega em mm, INTERGROWTH-21st (Papageorghiou 2014, UOG). */
export const igPorCrlDias = (crl) => 40.9041 + 3.21585 * Math.sqrt(crl) + 0.348956 * crl;

export const CALCULOS = {
    elipsoide: ([a, b, c], calc) => ({ valor: fmt(volumeElipsoide(a, b, c, calc?.fator)), unid: 'mL' }),
    razao: ([a, b]) => ({ valor: (a / b).toFixed(2).replace('.', ','), unid: '' }),
    soma: (v) => ({ valor: fmt(v.reduce((x, y) => x + y, 0)), unid: 'cm' }),
    ig_crl: ([crl]) => { const d = igPorCrlDias(crl); return d >= 63 && d <= 97 ? { valor: semanasDias(d), unid: '' } : FORA('9+0 a 13+6 semanas'); },
    peso_hadlock4: ([bpd, hc, ac, fl]) => ({ valor: String(Math.round(pesoHadlock4(bpd, hc, ac, fl))), unid: 'g' }),
    ...Object.fromEntries(Object.entries(HADLOCK_IG).map(([k, f]) => [k, (v) => igHadlock(f(v))])),
};

// --- Cálculos com datas e centis (recebem os textos digitados; devolvem { valor, unid } ou null enquanto faltar dado).
const DIAS_GESTACAO = 280;   // 40 semanas (regra de Naegele: DUM + 280 dias)
const inteiro = (v) => (/^\d{1,3}$/.test(String(v ?? '').trim()) ? Number(v) : null);
const igDiasEntrada = (sem, dias) => {
    const s = inteiro(sem);
    const d = String(dias ?? '').trim() === '' ? 0 : inteiro(dias);
    return s === null || d === null || d > 6 ? null : s * 7 + d;
};
const FORA_IG = { valor: 'fora do intervalo plausível (0 a 44 semanas); confira as datas', unid: '' };
const igPlausivel = (dias) => dias >= 0 && dias <= 44 * 7;

/** Posição de um valor entre os centis de uma linha [P3..P97]: texto curto, só descreve. */
export function posicaoCentil(valor, linha) {
    if (valor < linha[0]) return `abaixo do ${CENTIS_NOMES[0]}`;
    if (valor > linha[linha.length - 1]) return `acima do ${CENTIS_NOMES[CENTIS_NOMES.length - 1]}`;
    const igual = linha.findIndex((x) => Math.abs(x - valor) < 1e-9);
    if (igual >= 0) return `no ${CENTIS_NOMES[igual]}`;
    const i = linha.findIndex((x) => x > valor);
    return `entre ${CENTIS_NOMES[i - 1]} e ${CENTIS_NOMES[i]}`;
}

/** Linha de centis para uma IG (dias) por interpolação linear entre semanas completas; `null` se fora da tabela. */
export function linhaCentis(param, igDias) {
    const t = CENTIS[param];
    if (!t) return null;
    const sem = igDias / 7;
    if (sem < t.semMin || sem > t.semMax) return null;
    const a = Math.floor(sem); const b = Math.min(a + 1, t.semMax);
    const f = sem - a;
    return t.linhas[a].map((x, i) => x + (t.linhas[b][i] - x) * f);
}

export const CALCULOS_BRUTOS = {
    /** Índice de motilidade segmentar (WMSI) e strain na suspeita de isquemia (Diretriz SCASSST 2021). */
    wmsi: (de) => { const t = indiceMotilidade(de); return t ? { valor: `${t} (${FONTE_SCA})`, unid: '' } : null; },
    slg_isquemia: (de) => { const t = slgIsquemia(de); return t ? { valor: `${t} (${FONTE_SCA}; a interpretação é do médico)`, unid: '' } : null; },
    /** Ecocardiograma: faixas de gravidade da diretriz de valvopatias (SBC 2026), cada parâmetro sozinho; a gravidade final é do médico. */
    estenose_aortica: (de) => { const t = criteriosEstenoseAortica(de); return t ? { valor: `${t} (${FONTE_VALVAS}; cada parâmetro isolado, a gravidade final é do médico)`, unid: '' } : null; },
    insuf_mitral: (de) => { const t = criteriosInsuficienciaMitral(de); return t ? { valor: `${t} (${FONTE_VALVAS}, insuficiência mitral primária; cada parâmetro isolado, a gravidade final é do médico)`, unid: '' } : null; },
    insuf_aortica: (de) => { const t = criteriosInsuficienciaAortica(de); return t ? { valor: `${t} (${FONTE_VALVAS}; cada parâmetro isolado, a gravidade final é do médico)`, unid: '' } : null; },
    /** Faixas de estenose da ACI por critério de velocidade (DIC/CBR/SBACV 2023, Tabela 2): só consulta à tabela, cada critério sozinho. */
    estenose_aci: (de) => { const t = faixasEstenoseAci(de); return t ? { valor: `${t} (critérios isolados da ${FONTE_CAROTIDAS}; a graduação final é do médico)`, unid: '' } : null; },
    /** Cortes da Tabela 6 para estenose proximal da vertebral (Hua et al., na diretriz DIC/CBR/SBACV 2023). */
    estenose_vertebral: (de) => { const t = faixasEstenoseVertebral(de); return t ? { valor: `${t} (${FONTE_VERTEBRAL}; a graduação final é do médico)`, unid: '' } : null; },
    /** DPP pela DUM (Naegele: DUM + 280 dias). */
    dpp_dum: ([dum]) => { const d = diaUtc(dum); return d === null ? null : { valor: textoDia(d + DIAS_GESTACAO), unid: '' }; },
    /** IG pela DUM na data do exame. */
    ig_dum: ([dum], c, ctx) => { const d = diaUtc(dum); const x = diaUtc(ctx?.dataExame); if (d === null || x === null) return null; return igPlausivel(x - d) ? { valor: semanasDias(x - d), unid: '' } : FORA_IG; },
    /** DPP pelo primeiro ultrassom: data do exame + (280 − IG que o exame deu). */
    dpp_us1: ([data, sem, dias]) => { const d = diaUtc(data); const ig = igDiasEntrada(sem, dias); if (d === null || ig === null) return null; return igPlausivel(ig) ? { valor: textoDia(d + DIAS_GESTACAO - ig), unid: '' } : FORA_IG; },
    /** IG na data deste exame, contando a partir do primeiro ultrassom. */
    ig_us1: ([data, sem, dias], c, ctx) => { const d = diaUtc(data); const ig = igDiasEntrada(sem, dias); const x = diaUtc(ctx?.dataExame); if (d === null || ig === null || x === null) return null; const hoje = ig + (x - d); return igPlausivel(ig) && igPlausivel(hoje) && x >= d ? { valor: semanasDias(hoje), unid: '' } : FORA_IG; },
    /** DPP pelo CCN deste exame (data do exame + 280 − IG do CCN). */
    dpp_crl: ([crl], c, ctx) => { const x = diaUtc(ctx?.dataExame); const n = numero(crl); if (x === null || !(n > 0)) return null; const ig = Math.round(igPorCrlDias(n)); if (ig < 63 || ig > 97) return null; return { valor: textoDia(x + DIAS_GESTACAO - ig), unid: '' }; },
    /** Posição da medida nos centis do INTERGROWTH-21st para a IG de referência digitada (semanas e dias). */
    centil: ([valor, sem, dias], c) => {
        const n = numero(valor); const ig = igDiasEntrada(sem, dias);
        if (!(n > 0) || ig === null) return null;
        const t = CENTIS[c.param];
        const linha = linhaCentis(c.param, ig);
        if (!linha) return { valor: `fora da tabela (${t.semMin} a ${t.semMax} semanas)`, unid: '' };
        return { valor: `${posicaoCentil(n * (c.fator || 1), linha)} (INTERGROWTH-21st, IG ${semanasDias(ig)})`, unid: '' };
    },
};

/** Linhas de medida de um órgão já preenchidas: [{ rotulo, valor, unid }] (inclui os cálculos). */
export function medidasPreenchidas(orgao, e, ctx = {}) {
    const lin = [];
    const num = {};
    for (const m of orgao.medidas || []) {
        const bruto = e.medidas?.[m.id];
        if (m.data) { if (diaUtc(bruto) !== null) lin.push({ id: m.id, rotulo: m.rotulo, valor: dataBRiso(bruto), unid: '' }); continue; }
        const n = numero(bruto);
        if (n !== null) { num[m.id] = n; if (!m.semTexto) lin.push({ id: m.id, rotulo: m.rotulo, valor: m.casas ? String(bruto).trim().replace('.', ',') : fmt(n), unid: m.unid }); }
    }
    for (const c of orgao.calculos || []) {
        const bruto = CALCULOS_BRUTOS[c.tipo];
        const f = CALCULOS[c.tipo];
        let r = null;
        if (bruto) r = bruto(c.de.map((id) => String(e.medidas?.[id] ?? '').trim()), c, ctx);
        else if (f) {
            const vals = c.de.map((id) => num[id]);
            if (!vals.every((x) => Number.isFinite(x) && x > 0)) continue;
            r = f(vals, c);
        }
        if (r) lin.push({ id: c.id, rotulo: c.rotulo, valor: r.valor, unid: r.unid, calculado: true });
    }
    return lin;
}

/** "1) local, 12 x 8 x 6 mm, características" por lesão preenchida (a numeração é a da lista, que o médico usa para comparar com exames anteriores). */
export function textoLesoes(lesoes = []) {
    const itens = [];
    (lesoes || []).forEach((l, i) => {
        if (!l || lesaoVazia(l)) return;
        const dims = ['comp', 'larg', 'ap'].map((k) => numero(l[k])).filter((n) => n !== null);
        const partes = [l.local, dims.length ? `${dims.map(fmt).join(' x ')} mm` : '', caracLesao(l)].filter(Boolean);
        itens.push(`${i + 1}) ${partes.join(', ')}`);
    });
    return itens.length ? `Lesões registradas: ${itens.join('; ')}.` : '';
}

/** Estado sem as linhas de lesão em branco (é o que vai para o histórico). */
export function semLesoesVazias(estado) {
    const c = JSON.parse(JSON.stringify(estado));
    for (const e of Object.values(c.orgaos || {})) e.lesoes = (e.lesoes || []).filter((l) => !lesaoVazia(l));
    return c;
}

/** Tira das frases-modelo os lembretes ao médico, como "(descrever local e medida nos comentários)": no laudo final eles não fazem sentido. */
export const limparFrase = (t) => String(t ?? '').replace(/\s*\((?:descrever|informar)[^)]*\)/gi, '').replace(/\s+([.,;])/g, '$1').replace(/\s{2,}/g, ' ').trim();

/** "23s 5d" → "23 semanas e 5 dias" (dias zerados somem); outro texto passa como veio. */
const igPorExtenso = (v) => {
    const m = /^(\d+)s (\d+)d$/.exec(String(v));
    if (!m) return String(v);
    const sem = Number(m[1]); const d = Number(m[2]);
    return `${sem} ${sem === 1 ? 'semana' : 'semanas'}${d ? ` e ${d} ${d === 1 ? 'dia' : 'dias'}` : ''}`;
};

/** Frase corrida da datação (órgão com `fraseModelo: 'datacao'`): DUM e/ou primeiro ultrassom, DPP e IG na data do exame. Só usa o que foi preenchido e calculado. */
export function fraseDatacao(orgao, e, ctx = {}) {
    const v = {};
    for (const l of medidasPreenchidas(orgao, e, ctx)) v[l.id] = l.valor;
    const fora = (x) => x && /^fora do intervalo/.test(x);
    const igEntrada = () => {
        const sem = numero(e.medidas?.us1_sem); const dias = numero(e.medidas?.us1_dias);
        if (sem === null) return '';
        return igPorExtenso(`${sem}s ${dias ?? 0}d`);
    };
    const frases = [];
    if (v.dum) {
        let f = `Pela data da última menstruação (${v.dum}), `;
        const partes = [];
        if (v.ig_dum && !fora(v.ig_dum)) partes.push(`a idade gestacional na data do exame é de ${igPorExtenso(v.ig_dum)}`);
        if (v.dpp_dum) partes.push(`a data provável do parto é ${v.dpp_dum}`);
        frases.push(partes.length ? `${f}${partes.join(' e ')}.` : `Data da última menstruação: ${v.dum}.`);
    }
    if (v.us1_data) {
        const ig = igEntrada();
        let f = `Primeiro ultrassom realizado em ${v.us1_data}${ig ? `, com idade gestacional de ${ig}` : ''}.`;
        const partes = [];
        if (v.dpp_us1 && !fora(v.dpp_us1)) partes.push(`a data provável do parto é ${v.dpp_us1}`);
        if (v.ig_us1 && !fora(v.ig_us1)) partes.push(`a idade gestacional na data deste exame é de ${igPorExtenso(v.ig_us1)}`);
        if (partes.length) f += ` Por ele, ${partes.join(' e ')}.`;
        frases.push(f);
    }
    if (v.dpp_crl) frases.push(`Pelo comprimento cabeça-nádegas, a data provável do parto é ${v.dpp_crl}.`);
    return frases.join(' ');
}

/** Lista em português: "a, b e c". */
const listaE = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`);

const PARAMS_BIO = ['bpd', 'hc', 'ac', 'fl'];
const igTxt = (v) => (/^\d+s \d+d$/.test(v) ? igPorExtenso(v) : v);

/** Dados da biometria por parâmetro: [{ nome, medida, ig, centil }], mais IG pelos 4 parâmetros, peso e IG de referência dos centis. */
function dadosBiometria(orgao, e, ctx = {}) {
    const lin = medidasPreenchidas(orgao, e, ctx);
    const get = (id) => lin.find((l) => l.id === id);
    const linhas = [];
    for (const id of PARAMS_BIO) {
        const m = get(id);
        if (!m) continue;
        const ig = get(`ig_${id}`);
        const c = get(`centil_${id}`);
        const mc = c ? /^(.*) \(INTERGROWTH-21st, IG (\d+s \d+d)\)$/.exec(c.valor) : null;
        linhas.push({ nome: m.rotulo, medida: `${m.valor}${m.unid ? ' ' + m.unid : ''}`, ig: ig ? igTxt(ig.valor) : '', centil: c ? (mc ? mc[1] : c.valor) : '', igRef: mc ? igTxt(mc[2]) : '' });
    }
    const g4 = get('ig_4p'); const peso = get('peso');
    return {
        linhas, ig4: g4 ? igTxt(g4.valor) : '', peso: peso ? `${peso.valor}${peso.unid ? ' ' + peso.unid : ''}` : '',
        igRef: linhas.find((l) => l.igRef)?.igRef || '',
    };
}

/** Frase corrida da biometria fetal (órgão com `fraseModelo: 'biometria'`): cada parâmetro com sua idade gestacional e posição nos centis entre parênteses. Só usa o que foi preenchido. */
export function fraseBiometria(orgao, e, ctx = {}) {
    const d = dadosBiometria(orgao, e, ctx);
    const frases = [];
    if (d.linhas.length) {
        const itens = d.linhas.map((l) => {
            const extra = [l.ig ? `compatível com ${l.ig}` : '', l.centil ? `posição ${l.centil}` : ''].filter(Boolean);
            return `${l.nome.toLowerCase()} de ${l.medida}${extra.length ? ` (${extra.join('; ')})` : ''}`;
        });
        frases.push(`${listaE(itens)}.`.replace(/^./, (c) => c.toUpperCase()));
    }
    if (d.ig4) frases.push(`A idade gestacional estimada pela biometria (quatro parâmetros) é de ${d.ig4}.`);
    if (d.peso) frases.push(`Peso fetal estimado: ${d.peso}.`);
    if (d.linhas.some((l) => l.centil)) frases.push(`Posição nos centis conforme o INTERGROWTH-21st${d.igRef ? `, para a idade gestacional de referência de ${d.igRef}` : ''}.`);
    return frases.join(' ');
}

/** A estrutura tem medidas que podem virar tabela? (mostra o interruptor na tela) */
export const podeTabela = (orgao) => (orgao.fraseModelo !== 'datacao') && (orgao.medidas || []).some((m) => !m.data && !m.semTexto);

/** Tabela das medidas de um órgão: { cab: [...], linhas: [[...]], extras: [texto] } ou null. Biometria: parâmetro, medida, idade gestacional e centil; os demais: medida e valor. */
export function tabelaOrgao(orgao, e, ctx = {}) {
    if (orgao.fraseModelo === 'biometria') {
        const d = dadosBiometria(orgao, e, ctx);
        if (!d.linhas.length) return null;
        const cab = ['Parâmetro', 'Medida'];
        if (d.linhas.some((l) => l.ig)) cab.push('Idade gestacional');
        if (d.linhas.some((l) => l.centil)) cab.push('Posição nos centis');
        const linhas = d.linhas.map((l) => [l.nome, l.medida, ...(cab.includes('Idade gestacional') ? [l.ig || '—'] : []), ...(cab.includes('Posição nos centis') ? [l.centil || '—'] : [])]);
        const extras = [];
        if (d.ig4) extras.push(`Idade gestacional pela biometria (quatro parâmetros): ${d.ig4}.`);
        if (d.peso) extras.push(`Peso fetal estimado: ${d.peso}.`);
        if (d.igRef) extras.push(`Centis do INTERGROWTH-21st para a idade gestacional de referência de ${d.igRef}.`);
        return { cab, linhas, extras };
    }
    const lin = medidasPreenchidas(orgao, e, ctx);
    if (!lin.length) return null;
    return { cab: ['Medida', 'Valor'], linhas: lin.map((l) => [l.rotulo, `${l.valor}${l.unid ? ' ' + l.unid : ''}`]), extras: [] };
}

const tabelaEmTexto = (t) => [t.cab.join(' | '), ...t.linhas.map((r) => r.join(' | ')), ...t.extras].join('\n');

/** Partes de um órgão: frase (descrição), lesões (uma por item) e medidas (rótulo, valor, calculado). */
export function partesOrgao(orgao, e, ctx = {}) {
    if (e.estado === 'nao') return { naoAvaliado: true, frase: 'Não avaliado.', lesoes: [], medidas: [] };
    if (e.textoEditado && e.texto) return { naoAvaliado: false, editado: true, frase: e.texto, lesoes: [], medidas: [] };   // o médico reescreveu: vale o texto dele
    const frases = [];
    if (e.estado === 'normal') frases.push(limparFrase(orgao.normal));
    else {
        for (const id of e.opcoes) { const op = (orgao.opcoes || []).find((x) => x.id === id); if (op) frases.push(limparFrase(op.achado)); }
        if (e.livre) frases.push(e.livre.replace(/\s*\n\s*/g, ' '));
    }
    const lesoes = [];
    if (e.estado === 'alterado') {
        (e.lesoes || []).forEach((l, i) => {
            if (!l || lesaoVazia(l)) return;
            const dims = ['comp', 'larg', 'ap'].map((k) => numero(l[k])).filter((n) => n !== null);
            lesoes.push({ n: i + 1, partes: [l.local, dims.length ? `${dims.map(fmt).join(' x ')} mm` : '', caracLesao(l)].filter(Boolean) });
        });
    }
    if (!ctx.soProsa && (e.tabela ?? ctx.tabela)) {
        const t = tabelaOrgao(orgao, e, ctx);
        if (t) return { naoAvaliado: false, frase: frases.join(' '), lesoes, medidas: [], tabela: t };
    }
    if (orgao.fraseModelo === 'datacao') {
        const f = fraseDatacao(orgao, e, ctx);
        if (f) return { naoAvaliado: false, frase: [e.estado === 'normal' ? '' : frases.join(' '), f].filter(Boolean).join(' '), lesoes, medidas: [] };
    }
    if (orgao.fraseModelo === 'biometria') {
        const f = fraseBiometria(orgao, e, ctx);
        if (f) return { naoAvaliado: false, frase: [e.estado === 'normal' ? '' : frases.join(' '), f].filter(Boolean).join(' '), lesoes, medidas: [] };
    }
    return { naoAvaliado: false, frase: frases.join(' '), lesoes, medidas: medidasPreenchidas(orgao, e, ctx) };
}

const medidasEmTexto = (med) => med.map((m) => `${m.rotulo.toLowerCase()} ${m.valor}${m.unid ? ' ' + m.unid : ''}${m.calculado ? ' (calculado)' : ''}`).join('; ');

/** Texto de um órgão conforme o estado. */
export function textoOrgao(orgao, e, ctx = {}) {
    const x = partesOrgao(orgao, e, ctx);
    if (x.naoAvaliado || x.editado) return x.frase;
    const partes = [];
    if (x.frase) partes.push(x.frase);
    const les = textoLesoes(e.lesoes);
    if (x.lesoes.length && les) partes.push(les);
    if (x.medidas.length) partes.push(`Medidas: ${medidasEmTexto(x.medidas)}.`);
    if (x.tabela) return [partes.join(' '), tabelaEmTexto(x.tabela)].filter(Boolean).join('\n');
    return partes.join(' ');
}

/** Achados do laudo: [{ orgao, texto }] na ordem do modelo. */
export function montarAchados(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    return modelo.orgaos.map((o) => ({ orgao: o.nome, texto: textoOrgao(o, est.orgaos[o.id], { dataExame: est.dataExame, tabela: est.tabela }) }));
}

export const FRASE_SEM_ALTERACOES = 'Exame ultrassonográfico sem alterações significativas nas estruturas avaliadas.';

/** Frases de impressão sugeridas a partir das opções marcadas (o médico edita). */
export function sugerirImpressao(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const frases = [];
    for (const o of modelo.orgaos) {
        const e = est.orgaos[o.id];
        if (e.estado !== 'alterado') continue;
        for (const id of e.opcoes) { const op = (o.opcoes || []).find((x) => x.id === id); if (op?.impressao && !frases.includes(op.impressao)) frases.push(op.impressao); }
    }
    return frases.length ? frases : [acharModalidade(modalidadeDe(modelo)).semAlteracoes || 'Exame sem alterações significativas nas estruturas avaliadas.'];
}

/** Erros que impedem emitir. */
export function validarLaudo(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const erros = [];
    for (const o of modelo.orgaos) {
        const e = est.orgaos[o.id];
        if (e.estado === 'alterado' && !e.opcoes.length && !e.livre) erros.push(`${o.nome}: marcado como alterado; escolha uma opção ou descreva.`);
        for (const m of o.medidas || []) { const v = e.medidas[m.id]; if (v && !m.data && numero(v) === null) erros.push(`${o.nome}: "${m.rotulo}" precisa ser um número.`); }
        if (e.estado === 'alterado') for (const l of e.lesoes || []) for (const k of ['comp', 'larg', 'ap']) if (l[k] && numero(l[k]) === null) erros.push(`${o.nome}: as medidas das lesões precisam ser números.`);
    }
    if (!est.impressao) erros.push('Escreva a impressão diagnóstica (o botão "Sugerir" ajuda).');
    return erros;
}

const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

const linhasImpressao = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean);

/** Modelos cujo título leva a lateralidade (direito, esquerdo ou bilateral): exames segmentares e radiografias com estruturas por lado. */
const SEM_LATERALIDADE_NO_TITULO = ['transfontanela'];
export const temLateralidade = (modelo) => (['segmentar', 'radiografia'].includes(modelo?.grupo) || modelo?.id === 'doppler-renal')
    && !SEM_LATERALIDADE_NO_TITULO.includes(modelo?.id)
    && (modelo.orgaos || []).some((o) => /_direito$/.test(o.id)) && (modelo.orgaos || []).some((o) => /_esquerdo$/.test(o.id));

/** Lados em avaliação: { direito, esquerdo } (uma estrutura do lado que não esteja "Não avaliado"). */
export function ladosAvaliados(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const lado = (suf) => (modelo.orgaos || []).some((o) => o.id.endsWith(`_${suf}`) && est.orgaos[o.id].estado !== 'nao');
    return { direito: lado('direito'), esquerdo: lado('esquerdo') };
}

/** "direito", "esquerdo" ou "bilateral" (vazio se nenhum lado foi avaliado ou o modelo não tem lateralidade). */
export function lateralidadeDoLaudo(modelo, estado) {
    if (!temLateralidade(modelo)) return '';
    const l = ladosAvaliados(modelo, estado);
    return l.direito && l.esquerdo ? 'bilateral' : l.direito ? 'direito' : l.esquerdo ? 'esquerdo' : '';
}

/** Marca como "Não avaliado" as estruturas do lado que não foi escolhido (ou volta para "Normal" as que estavam assim no lado escolhido). Devolve o estado novo. */
export function aplicarLateralidade(modelo, estado, escolha) {
    const est = normalizarEstado(modelo, estado);
    for (const o of modelo.orgaos || []) {
        const suf = /_direito$/.test(o.id) ? 'direito' : /_esquerdo$/.test(o.id) ? 'esquerdo' : '';
        if (!suf) continue;
        const entra = escolha === 'bilateral' || escolha === suf;
        if (!entra) est.orgaos[o.id].estado = 'nao';
        else if (est.orgaos[o.id].estado === 'nao') est.orgaos[o.id].estado = 'normal';
    }
    return est;
}

/** Título do exame conforme a área estudada: abdome total vira "abdome superior" ou "vias urinárias" quando só essa parte foi avaliada; exames com lado levam direito, esquerdo ou bilateral. */
export function tituloLaudo(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    if (modelo.id === 'abdome-total') {
        const nao = (ids) => ids.every((id) => est.orgaos[id].estado === 'nao');
        const urinario = ['rim_direito', 'rim_esquerdo', 'bexiga'];
        const superior = ['figado', 'vias_biliares', 'vesicula', 'pancreas', 'baco'];
        if (nao(urinario) && !nao(superior)) return 'Ultrassonografia de abdome superior';
        if (nao(superior) && !nao(urinario)) return 'Ultrassonografia de vias urinárias';
    }
    const lat = lateralidadeDoLaudo(modelo, est);
    return lat ? `${modelo.titulo} (${lat})` : modelo.titulo;
}

/** Texto simples (Copiar texto e histórico). `paciente`: { nome, idade }. */
export function textoLaudo(modelo, estado, paciente = {}) {
    const est = normalizarEstado(modelo, estado);
    const L = [tituloLaudo(modelo, est).toUpperCase(), `Paciente: ${paciente.nome || '____________'}${paciente.idade ? ` (${paciente.idade})` : ''}`];
    if (est.dataExame) L.push(`Data do exame: ${dataBR(est.dataExame)}`);
    if (est.indicacao) L.push(`Indicação clínica: ${est.indicacao}`);
    L.push('', 'ACHADOS');
    for (const a of montarAchados(modelo, est)) L.push(`${a.orgao}: ${a.texto}`);
    if (est.comentarios) L.push('', `Comentários: ${est.comentarios.replace(/\s*\n\s*/g, ' ')}`);
    const cls = linhasClassificacoes(modelo, est.classificacoes);
    if (cls.length) L.push('', 'CLASSIFICAÇÃO', ...cls);
    L.push('', 'IMPRESSÃO DIAGNÓSTICA', ...linhasImpressao(est.impressao).map((l) => `- ${l}`));
    return L.join('\n');
}

/** Dados de identificação para o quadro do cabeçalho da folha (sem repetir o nome, que o cabeçalho já traz). HTML escapado. */
export function identificacaoLaudo(modelo, estado, paciente = {}) {
    const est = normalizarEstado(modelo, estado);
    const itens = [];
    if (paciente.idade) itens.push(`<b>Idade:</b> ${esc(paciente.idade)}`);
    if (est.dataExame) itens.push(`<b>Data do exame:</b> ${esc(dataBR(est.dataExame))}`);
    return { extra: itens.join(' &nbsp;|&nbsp; '), linha2: est.indicacao ? `<b>Indicação clínica:</b> ${esc(est.indicacao)}` : '' };
}

/** Corpo HTML do laudo para a janela de impressão (o cabeçalho e o carimbo vêm de quem imprime). Texto corrido: frase, lesões em lista, medidas na frase.
 *  Com `paciente.semIdent` a identificação não é repetida no corpo (ela já está no quadro do cabeçalho: ver `identificacaoLaudo`). */
export function htmlLaudo(modelo, estado, paciente = {}) {
    const est = normalizarEstado(modelo, estado);
    const p = 'margin:0 0 5px;font-size:10.5pt;line-height:1.4';
    const h = 'margin:12px 0 5px;font-size:11pt;border-bottom:1px solid #000;break-after:avoid';
    const td = 'padding:3px 6px;border-bottom:1px solid #ccc;font-size:10pt;text-align:left';
    let ident = '';
    if (!paciente.semIdent) {
        const celulas = [`<td style="${td}"><b>Paciente:</b> ${esc(paciente.nome || '__________________________')}</td>`];
        if (paciente.idade) celulas.push(`<td style="${td}"><b>Idade:</b> ${esc(paciente.idade)}</td>`);
        if (est.dataExame) celulas.push(`<td style="${td}"><b>Data do exame:</b> ${esc(dataBR(est.dataExame))}</td>`);
        ident = `<table style="width:100%;border-collapse:collapse;margin-bottom:4px"><tr>${celulas.join('')}</tr>`
            + (est.indicacao ? `<tr><td colspan="${celulas.length}" style="${td}"><b>Indicação clínica:</b> ${esc(est.indicacao)}</td></tr>` : '') + '</table>';
    }
    const achados = modelo.orgaos.map((o) => {
        const x = partesOrgao(o, est.orgaos[o.id], { dataExame: est.dataExame, tabela: est.tabela });
        let t = `<div style="break-inside:avoid;margin:0 0 6px"><p style="${p}"><b>${esc(o.nome)}:</b> ${esc(x.frase).replace(/\n/g, '<br/>')}`;
        if (x.medidas.length) t += ` Medidas: ${esc(medidasEmTexto(x.medidas))}.`;
        t += '</p>';
        if (x.tabela) {
            const tc = 'padding:2px 6px;border:1px solid #999;font-size:10pt;text-align:left';
            t += `<table style="border-collapse:collapse;margin:0 0 5px;break-inside:avoid"><tr>${x.tabela.cab.map((c) => `<th style="${tc};background:#eee">${esc(c)}</th>`).join('')}</tr>${x.tabela.linhas.map((r) => `<tr>${r.map((c) => `<td style="${tc}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`
                + x.tabela.extras.map((z) => `<p style="${p}">${esc(z)}</p>`).join('');
        }
        if (x.lesoes.length) t += `<ul style="margin:0 0 5px 18px;padding:0;font-size:10.5pt;line-height:1.4">${x.lesoes.map((l) => `<li>${esc(l.n)}) ${esc(l.partes.join(', '))}</li>`).join('')}</ul>`;
        return t + '</div>';
    }).join('');
    return ident
        + `<h3 style="${h}">ACHADOS</h3>${achados}`
        + (est.comentarios ? `<p style="${p}"><b>Comentários:</b> ${esc(est.comentarios).replace(/\n/g, '<br/>')}</p>` : '')
        + (linhasClassificacoes(modelo, est.classificacoes).length ? `<h3 style="${h}">CLASSIFICAÇÃO</h3>${linhasClassificacoes(modelo, est.classificacoes).map((l) => `<p style="${p}">${esc(l)}</p>`).join('')}` : '')
        + `<h3 style="${h}">IMPRESSÃO DIAGNÓSTICA</h3>${linhasImpressao(est.impressao).map((l, i, arr) => `<p style="${p}">${arr.length > 1 ? `${i + 1}. ` : ''}${esc(l)}</p>`).join('')}`;
}

/** Linha do histórico (`user_profiles/{uid}/laudos_us`): guarda o estado, para reabrir e reimprimir. */
export function registroLaudo({ modelo, estado, paciente = {}, local = null, agora = Date.now() }) {
    const t = (x) => String(x ?? '').trim();
    const est = normalizarEstado(modelo, estado);
    return {
        modeloId: modelo.id,
        modalidade: modalidadeDe(modelo),
        titulo: tituloLaudo(modelo, est),
        pacienteId: t(paciente.id),
        pacienteNome: t(paciente.name || paciente.nome),
        estado: semLesoesVazias(est),
        texto: textoLaudo(modelo, est, { nome: t(paciente.name || paciente.nome) }),
        localNome: t(local?.nome),
        modeloImpressao: impressaoModeloLaudo(modelo),   // versão do modelo usada (liga o laudo à revisão do Super Admin)
        emitida_em_ms: agora,
        ...(modelo.status === 'proprio' ? { modelo: JSON.parse(JSON.stringify(modelo)) } : {}),   // modelo pessoal: guarda a cópia, para reimprimir igual
    };
}

/** Confere a estrutura de um modelo (usado no teste): ids únicos, cálculos apontando para medidas existentes. */
export function validarModelo(m) {
    const erros = [];
    if (!['a_conferir', 'revisado', 'proprio'].includes(m.status)) erros.push(`${m.id}: status inválido`);
    const ids = new Set();
    for (const o of m.orgaos || []) {
        if (ids.has(o.id)) erros.push(`${m.id}: órgão repetido ${o.id}`); ids.add(o.id);
        if (!o.normal) erros.push(`${o.id}: falta a frase normal`);
        const ops = new Set();
        for (const op of o.opcoes || []) { if (ops.has(op.id)) erros.push(`${o.id}: opção repetida ${op.id}`); ops.add(op.id); if (!op.achado) erros.push(`${o.id}/${op.id}: falta o achado`); }
        const ms = new Set((o.medidas || []).map((x) => x.id));
        for (const c of o.calculos || []) if (!CALCULOS[c.tipo] && !CALCULOS_BRUTOS[c.tipo]) erros.push(`${o.id}: cálculo ${c.id} com tipo desconhecido ${c.tipo}`);
        for (const c of o.calculos || []) if (c.tipo === 'centil' && !CENTIS[c.param]) erros.push(`${o.id}: cálculo ${c.id} com parâmetro de centil desconhecido`);
        for (const c of o.calculos || []) for (const d of c.de) if (!ms.has(d)) erros.push(`${o.id}: cálculo ${c.id} usa medida inexistente ${d}`);
    }
    return erros;
}
