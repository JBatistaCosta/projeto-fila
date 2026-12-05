// Histórico de medidas do paciente (sinais vitais e antropometria): uma lista de registros com data, guardada no cadastro (`medidas`).
// Peso e altura "atuais" (`weight`/`height`, usados em receitas, calculadoras e atestados) são SEMPRE a medida mais recente do histórico.
// Cadastro antigo (só `weight`/`height` e as datas) vira o primeiro registro do histórico, sem perder nada.
const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_MEDIDAS = 300;
/** Campos de cada registro (além da data). `rotulo` e `unidade` só para a tela. */
export const CAMPOS_MEDIDA = [
    { k: 'peso', rotulo: 'Peso', unidade: 'kg' }, { k: 'altura', rotulo: 'Altura', unidade: 'cm' },
    { k: 'pc', rotulo: 'Perímetro cefálico', unidade: 'cm' },
    { k: 'pa', rotulo: 'PA', unidade: 'mmHg' }, { k: 'fc', rotulo: 'FC', unidade: 'bpm' }, { k: 'fr', rotulo: 'FR', unidade: 'irpm' },
    { k: 'temp', rotulo: 'Temperatura', unidade: '°C' }, { k: 'sat', rotulo: 'SatO₂', unidade: '%' }, { k: 'glicemia', rotulo: 'Glicemia', unidade: 'mg/dL' },
];
const NUMERICOS = new Set(CAMPOS_MEDIDA.map((c) => c.k));

/** Registro limpo: data ISO (vazia se não houver), só os campos conhecidos, observação curta. Vazio total (sem nenhum valor) devolve null. */
export function normalizarMedida(m = {}) {
    const out = { data: ISO.test(txt(m.data)) ? txt(m.data) : '' };
    let algum = false;
    for (const k of NUMERICOS) { out[k] = txt(m[k]).slice(0, 12); if (out[k]) algum = true; }
    out.obs = txt(m.obs).slice(0, 200);
    return algum || out.obs ? out : null;
}

const ordenar = (lista) => lista.sort((a, b) => (b.data || '').localeCompare(a.data || ''));   // mais recente primeiro; sem data por último

/** Lista limpa, mais recente primeiro, no máximo MAX_MEDIDAS. */
export function normalizarMedidas(lista) {
    if (!Array.isArray(lista)) return [];
    return ordenar(lista.map(normalizarMedida).filter(Boolean)).slice(0, MAX_MEDIDAS);
}

/** Acrescenta (ou, no mesmo dia, completa) um registro. Valores novos preenchidos vencem os antigos do mesmo dia. */
export function registrarMedida(lista = [], nova = {}) {
    const n = normalizarMedida(nova);
    if (!n) return normalizarMedidas(lista);
    const base = normalizarMedidas(lista);
    const i = base.findIndex((m) => m.data === n.data);
    if (i < 0) return normalizarMedidas([n, ...base]);
    const junto = { ...base[i] };
    for (const k of [...NUMERICOS, 'obs']) if (n[k]) junto[k] = n[k];
    base[i] = junto;
    return normalizarMedidas(base);
}

export const removerMedida = (lista = [], indice) => normalizarMedidas(lista.filter((_, i) => i !== indice));

/** Valor mais recente de um campo (peso, altura...) com a data dele: { valor, data } ou { valor: '', data: '' }. */
export function ultimaMedida(lista = [], campo = 'peso') {
    const m = normalizarMedidas(lista).find((x) => x[campo]);
    return m ? { valor: m[campo], data: m.data } : { valor: '', data: '' };
}

/**
 * Faz o histórico concordar com o peso e a altura informados (campos `weight`/`height` do cadastro):
 * se diferem da medida mais recente (ou o histórico está vazio), entram como registro novo (data = `pesoData`/`alturaData`; sem data, o registro fica sem data).
 * Devolve o histórico e os valores atuais derivados dele. Peso/altura apagados no campo não apagam o histórico (apague o registro).
 */
export function sincronizarMedidas(p = {}) {
    let medidas = normalizarMedidas(p.medidas);
    const w = txt(p.weight); const h = txt(p.height);
    const dataDe = (d) => (ISO.test(txt(d)) ? txt(d) : '');   // cadastro antigo sem data: fica sem data (a tela avisa), não finge ser de hoje
    // Registro sem data com o mesmo valor que acaba de ganhar data (ex.: o cadastro normalizado antes de a data ser definida): só recebe a data
    const datar = (campo, valor, data) => {
        if (!data || ultimaMedida(medidas, campo).valor !== valor) return;
        const i = medidas.findIndex((m) => !m.data && m[campo] === valor);
        if (i >= 0 && ultimaMedida(medidas, campo).data === '') { const m = medidas[i]; medidas = registrarMedida(medidas.filter((_, j) => j !== i), { ...m, data }); }
    };
    datar('peso', w, dataDe(p.pesoData)); datar('altura', h, dataDe(p.alturaData));
    if (w && ultimaMedida(medidas, 'peso').valor !== w) medidas = registrarMedida(medidas, { data: dataDe(p.pesoData), peso: w });
    if (h && ultimaMedida(medidas, 'altura').valor !== h) medidas = registrarMedida(medidas, { data: dataDe(p.alturaData), altura: h });
    const peso = ultimaMedida(medidas, 'peso'); const altura = ultimaMedida(medidas, 'altura');
    return { medidas, weight: peso.valor, pesoData: peso.data, height: altura.valor, alturaData: altura.data };
}

/** IMC (kg/m²) com uma casa, ou '' se faltar peso ou altura. Aceita vírgula decimal. */
export function imc(peso, alturaCm) {
    const w = parseFloat(String(peso).replace(',', '.')); const h = parseFloat(String(alturaCm).replace(',', '.'));
    if (!(w > 0) || !(h > 0)) return '';
    return (w / ((h / 100) ** 2)).toFixed(1).replace('.', ',');
}
