// Z-score e percentil pelas curvas de crescimento da OMS (método LMS). Funções puras; os dados (curvasOms.js) vêm das tabelas oficiais da OMS.
//   z = ((x / M)^L - 1) / (L * S)   (ou ln(x / M) / S quando L = 0)
// 0 a 5 anos: tabela do DIA de vida (sem interpolação de idade). 5 a 19 anos: tabela do MÊS; entre dois meses interpola L, M e S de forma linear.
// Peso para comprimento/estatura: passos de 0,5 cm, interpolação linear entre eles (erro < 0,01 de z).
// Fora de ±3 em peso/idade, IMC/idade e peso/estatura a OMS recomenda o z "ajustado" (não extrapola a cauda); estatura/idade e perímetro cefálico não são ajustados.
// Documentação: docs/crescimento-oms.md. Conteúdo clínico a conferir.

export const DIAS_MES = 30.4375;
export const LIMITE_0_5_DIAS = 1856;   // última linha da tabela diária (61 meses completos)

/** Indicadores: faixa de idade em meses em que a OMS publica a curva e se o z é ajustado acima de ±3. */
export const INDICADORES = {
    pi:  { nome: 'Peso para a idade', unidade: 'kg', maxMeses: 120, ajustar: true },
    ei:  { nome: 'Estatura (comprimento) para a idade', unidade: 'cm', maxMeses: 228, ajustar: false },
    imc: { nome: 'IMC para a idade', unidade: 'kg/m²', maxMeses: 228, ajustar: true },
    pc:  { nome: 'Perímetro cefálico para a idade', unidade: 'cm', maxMeses: 60, ajustar: false },
    pe:  { nome: 'Peso para o comprimento ou estatura', unidade: 'kg', maxMeses: 60, ajustar: true },
    // 3 meses a 5 anos (a OMS não publica antes do dia 91); sem z ajustado e sem classificação oficial da OMS
    pb:  { nome: 'Perímetro do braço para a idade', unidade: 'cm', maxMeses: 60, minDias: 91, ajustar: false },
    pt:  { nome: 'Prega cutânea tricipital para a idade', unidade: 'mm', maxMeses: 60, minDias: 91, ajustar: false },
    ps:  { nome: 'Prega cutânea subescapular para a idade', unidade: 'mm', maxMeses: 60, minDias: 91, ajustar: false },
};
/** Velocidades de crescimento (incrementos) da OMS: intervalos entre duas medidas, em meses, e idade máxima do fim do intervalo (24 meses; 12 nas tabelas de perímetro cefálico de 2 e 3 meses). */
export const VELOCIDADES = {
    vp: { nome: 'Velocidade de ganho de peso', unidade: 'g', intervalos: [1, 2, 3, 4, 6] },
    vc: { nome: 'Velocidade de crescimento em comprimento', unidade: 'cm', intervalos: [2, 3, 4, 6] },
    vh: { nome: 'Velocidade de crescimento do perímetro cefálico', unidade: 'cm', intervalos: [2, 3, 4, 6] },
};
const TOLERANCIA_INTERVALO = 0.3;   // meses (cerca de 9 dias) de diferença aceita entre o intervalo medido e o da tabela
// Valores que a OMS sinaliza como biologicamente improváveis (z fora destes limites)
const IMPROVAVEL = { pi: [-6, 5], ei: [-6, 6], imc: [-5, 5], pc: [-5, 5], pe: [-5, 5], pb: [-5, 5], pt: [-5, 5], ps: [-5, 5] };

/** Idade em dias entre duas datas AAAA-MM-DD (null se alguma for inválida ou a medida for anterior ao nascimento). */
export function idadeEmDias(nascimento, medida) {
    const t = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? Date.parse(s + 'T00:00:00Z') : NaN);
    const a = t(nascimento), b = t(medida);
    if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
    return Math.round((b - a) / 86400000);
}

/** Valor de x no escore z dado (inverso da fórmula LMS): é o ponto da curva que a OMS chama de SD. */
export function valorNoZ(L, M, S, z) {
    return L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);
}
export function zLms(x, L, M, S) {
    return L === 0 ? Math.log(x / M) / S : (Math.pow(x / M, L) - 1) / (L * S);
}
/** z "ajustado" da OMS para a cauda (|z| > 3): continua linear a partir de SD2 e SD3, sem extrapolar a curva. */
export function zAjustado(x, L, M, S) {
    const z = zLms(x, L, M, S);
    if (z > 3) { const sd3 = valorNoZ(L, M, S, 3), sd2 = valorNoZ(L, M, S, 2); return 3 + (x - sd3) / (sd3 - sd2); }
    if (z < -3) { const sd3 = valorNoZ(L, M, S, -3), sd2 = valorNoZ(L, M, S, -2); return -3 + (x - sd3) / (sd2 - sd3); }
    return z;
}

/** Função de distribuição normal padrão (Abramowitz e Stegun 26.2.17; erro < 1e-7). Devolve a fração (0 a 1) abaixo de z. */
export function normalCdf(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989422804014327 * Math.exp(-z * z / 2);
    const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - p : p;
}

const interpolar = (a, b, f) => [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];

/** L, M e S de uma tabela por idade em dias; para mais de 1856 dias, usa a tabela mensal (5 a 19 anos). Devolve null se a idade está fora da curva. */
export function lmsPorIdade(curvas, sexo, chave, idadeDias) {
    const s = curvas[sexo === 'F' ? 'f' : 'm'];
    if (idadeDias <= LIMITE_0_5_DIAS) {
        const t = s[chave + '0'];
        if (!t) return null;
        return Array.isArray(t) ? t[Math.round(idadeDias)] || null : t.dados[Math.round(idadeDias) - t.ini] || null;   // tabelas que começam depois do dia 0 (braço e pregas) trazem `ini`
    }
    const t = s[chave + '5'];
    if (!t) return null;
    const meses = idadeDias / DIAS_MES;
    const i = Math.floor(meses) - t.ini, d = t.dados;
    if (i < 0) return d[0];
    if (i >= d.length) return null;
    return i === d.length - 1 ? d[i] : interpolar(d[i], d[i + 1], meses - Math.floor(meses));
}

/** L, M e S de peso para comprimento (menos de 24 meses) ou estatura (24 meses ou mais), por medida em cm. null se fora de 45 a 110 cm (comprimento) ou 65 a 120 cm (estatura). */
export function lmsPesoEstatura(curvas, sexo, idadeDias, cm) {
    const t = curvas[sexo === 'F' ? 'f' : 'm'][idadeDias < 730 ? 'pec0' : 'peh0'];
    const ult = t.ini + (t.dados.length - 1) * t.passo;
    if (cm < t.ini || cm > ult) return null;
    const pos = (cm - t.ini) / t.passo, i = Math.floor(pos);
    return i >= t.dados.length - 1 ? t.dados[t.dados.length - 1] : interpolar(t.dados[i], t.dados[i + 1], pos - i);
}

/** Classificação (cortes da OMS, a conferir). `idadeDias` decide os rótulos de IMC/peso para estatura (0 a 5 anos x 5 a 19 anos). */
export function classificar(ind, z, idadeDias) {
    const crianca = idadeDias <= LIMITE_0_5_DIAS;
    if (ind === 'pi') return z < -3 ? 'muito baixo peso para a idade' : z < -2 ? 'baixo peso para a idade' : z > 2 ? 'peso elevado para a idade' : 'peso adequado para a idade';
    if (ind === 'ei') return z < -3 ? 'muito baixa estatura para a idade' : z < -2 ? 'baixa estatura para a idade' : z > 3 ? 'estatura muito alta para a idade' : 'estatura adequada para a idade';
    if (ind === 'pb') return z < -3 ? 'perímetro do braço muito pequeno para a idade (abaixo de -3)' : z < -2 ? 'perímetro do braço pequeno para a idade (abaixo de -2)' : z > 2 ? 'perímetro do braço grande para a idade (acima de +2)' : 'perímetro do braço dentro de ±2 para a idade';
    if (ind === 'pt' || ind === 'ps') return z < -2 ? 'prega abaixo de -2 para a idade' : z > 2 ? 'prega acima de +2 para a idade' : 'prega dentro de ±2 para a idade';
    if (ind === 'pc') return z < -2 ? 'perímetro cefálico pequeno para a idade (abaixo de -2)' : z > 2 ? 'perímetro cefálico grande para a idade (acima de +2)' : 'perímetro cefálico adequado para a idade';
    // IMC/idade e peso para estatura
    if (z < -3) return 'magreza acentuada';
    if (z < -2) return 'magreza';
    if (crianca) return z > 3 ? 'obesidade' : z > 2 ? 'sobrepeso' : z > 1 ? 'risco de sobrepeso' : 'eutrofia';
    return z > 3 ? 'obesidade grave' : z > 2 ? 'obesidade' : z > 1 ? 'sobrepeso' : 'eutrofia';
}

/**
 * Calcula um indicador. `entrada`: { indicador, sexo ('M'|'F'), idadeDias, valor, estaturaCm (só 'pe') }.
 * Devolve { z, percentil (0-100), classificacao, improvavel, ajustado } ou { erro } quando a idade/medida está fora da curva.
 */
export function calcularIndicador(curvas, entrada) {
    const { indicador: ind, sexo, idadeDias, valor } = entrada;
    const info = INDICADORES[ind];
    if (!info) return { erro: 'Indicador desconhecido.' };
    if (!(valor > 0)) return { erro: 'Medida inválida.' };
    if (info.minDias && idadeDias < info.minDias) return { erro: `${info.nome}: a OMS só publica a partir de 3 meses de idade.` };
    if (idadeDias < 0 || idadeDias / DIAS_MES > info.maxMeses + 0.999) return { erro: `${info.nome}: a OMS não tem curva para essa idade (até ${info.maxMeses === 60 ? '5' : info.maxMeses / 12} anos).` };
    const lms = ind === 'pe' ? lmsPesoEstatura(curvas, sexo, idadeDias, entrada.estaturaCm) : lmsPorIdade(curvas, sexo, ind, idadeDias);
    if (!lms) return { erro: ind === 'pe' ? `${info.nome}: a estatura está fora da tabela da OMS (${idadeDias < 730 ? '45 a 110 cm' : '65 a 120 cm'}).` : `${info.nome}: idade fora da curva.` };
    const [L, M, S] = lms;
    const z = info.ajustar ? zAjustado(valor, L, M, S) : zLms(valor, L, M, S);
    const lim = IMPROVAVEL[ind];
    return { z, percentil: normalCdf(z) * 100, classificacao: classificar(ind, z, idadeDias), improvavel: z < lim[0] || z > lim[1], ajustado: info.ajustar && Math.abs(zLms(valor, L, M, S)) > 3 };
}

/**
 * Velocidade (incremento) entre duas medidas. `entrada`: { tipo ('vp' peso em g | 'vc' comprimento em cm | 'vh' perímetro cefálico em cm),
 * sexo, idade1Dias, idade2Dias, incremento (medida2 - medida1) }. A OMS publica tabelas por intervalo (1, 2, 3, 4 ou 6 meses) e por idade no início do
 * intervalo em meses completos; no peso o z usa (incremento + Delta), onde Delta é uma constante da tabela que deixa os valores positivos.
 * Devolve { z, percentil, classificacao, intervalo (meses da tabela) } ou { erro }.
 */
export function calcularVelocidade(curvas, entrada) {
    const { tipo, sexo, idade1Dias, idade2Dias, incremento } = entrada;
    const info = VELOCIDADES[tipo];
    if (!info) return { erro: 'Velocidade desconhecida.' };
    if (!Number.isFinite(incremento)) return { erro: 'Incremento inválido.' };
    const meses = (idade2Dias - idade1Dias) / DIAS_MES;
    if (!(meses > 0)) return { erro: `${info.nome}: a segunda medida precisa ser posterior à primeira.` };
    const k = info.intervalos.reduce((a, b) => (Math.abs(b - meses) < Math.abs(a - meses) ? b : a));
    const lista = info.intervalos.join(', ').replace(/, (\d+)$/, ' e $1');
    if (Math.abs(k - meses) > TOLERANCIA_INTERVALO) return { erro: `${info.nome}: o intervalo entre as medidas é de ${(Math.round(meses * 10) / 10).toString().replace('.', ',')} mês(es); a OMS só tem tabela para intervalos de ${lista} meses (com tolerância de cerca de 9 dias).` };
    const t = curvas[sexo === 'F' ? 'f' : 'm'][tipo][String(k)];
    const linha = Math.floor(idade1Dias / DIAS_MES + 1e-9);
    const lms = idade1Dias < 0 ? null : t.dados[linha];
    if (!lms) return { erro: `${info.nome}: a OMS só publica o intervalo de ${k} ${k === 1 ? 'mês' : 'meses'} para a medida inicial até ${t.dados.length - 1} ${t.dados.length - 1 === 1 ? 'mês' : 'meses'} de idade (fim do intervalo até ${t.dados.length - 1 + k} meses).` };
    const [L, M, S] = lms;
    const z = zLms(incremento + t.delta, L, M, S);
    const classificacao = z < -2 ? 'velocidade abaixo do esperado (abaixo de -2)' : z > 2 ? 'velocidade acima do esperado (acima de +2)' : 'velocidade dentro do esperado (entre -2 e +2)';
    return { z, percentil: normalCdf(z) * 100, classificacao, intervalo: k, improvavel: Math.abs(z) > 5 };
}

/**
 * Pontos das curvas da OMS para desenhar um gráfico (z = -3, -2, 0, +2, +3 e também -1 e +1).
 * Devolve { xs, series: [{ z, ys }], eixo: 'meses' | 'cm' } para a faixa de idade em que `idadeDias` está:
 * 0 a 60 meses (tabela diária), ou de 60 meses em diante (tabela mensal). Peso para o comprimento/estatura usa a medida em cm como eixo x.
 * Indicadores de 3 meses a 5 anos (braço e pregas) começam no dia 91.
 */
export const ZS_GRAFICO = [-3, -2, -1, 0, 1, 2, 3];
/** z dos percentis 3, 15, 50, 85 e 97 (distribuição normal) para o gráfico em percentis. */
export const ZS_PERCENTIS = [{ z: -1.8808, p: 3 }, { z: -1.0364, p: 15 }, { z: 0, p: 50 }, { z: 1.0364, p: 85 }, { z: 1.8808, p: 97 }];
export function curvaIndicador(curvas, sexo, ind, idadeDias, zs = ZS_GRAFICO) {
    const info = INDICADORES[ind];
    const series = zs.map((z) => ({ z, ys: [] }));
    const xs = [];
    const empurrar = (x, lms) => {
        const ys = series.map((s) => valorNoZ(lms[0], lms[1], lms[2], s.z));
        if (!ys.every(Number.isFinite)) return;
        xs.push(x); series.forEach((s, i) => s.ys.push(ys[i]));
    };
    if (ind === 'pe') {
        const t = curvas[sexo === 'F' ? 'f' : 'm'][idadeDias < 730 ? 'pec0' : 'peh0'];
        t.dados.forEach((lms, i) => { if (i % 2 === 0) empurrar(t.ini + i * t.passo, lms); });   // de 1 em 1 cm
        return { xs, series, eixo: 'cm' };
    }
    if (idadeDias <= LIMITE_0_5_DIAS) {
        const ini = info.minDias || 0;
        for (let d = ini; d <= LIMITE_0_5_DIAS; d += 8) { const l = lmsPorIdade(curvas, sexo, ind, d); if (l) empurrar(d / DIAS_MES, l); }
        const fim = lmsPorIdade(curvas, sexo, ind, LIMITE_0_5_DIAS); if (fim && xs[xs.length - 1] < LIMITE_0_5_DIAS / DIAS_MES) empurrar(LIMITE_0_5_DIAS / DIAS_MES, fim);
        return { xs, series, eixo: 'meses' };
    }
    const maximo = Math.min(info.maxMeses, 228);
    for (let m = 61; m <= maximo; m++) { const l = lmsPorIdade(curvas, sexo, ind, m * DIAS_MES + 0.5); if (l) empurrar(m, l); }
    return { xs, series, eixo: 'meses' };
}
