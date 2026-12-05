// Consulta de CEP: 1º memória guardada no navegador (cache), 2º BrasilAPI (https://brasilapi.com.br/api/cep/v2/{cep}),
// 3º ViaCEP de reserva (https://viacep.com.br/ws/{cep}/json/), usado se a BrasilAPI falhar ou não achar e também para trazer o código IBGE
// do município (a BrasilAPI não informa; o ViaCEP sim). Mesma regra: só o CEP é enviado.
// Só os 8 números do CEP saem do sistema (sem cookies, sem referenciador); nenhum dado do paciente ou do médico vai junto.
// O cache guarda só CEP → rua/bairro/cidade/UF (dado público de endereçamento, nunca dado de paciente).
// Nada deu certo: devolve null e o cadastro segue à mão (nunca trava o preenchimento).
export const URL_CEP = 'https://brasilapi.com.br/api/cep/v2/';
export const URL_CEP_RESERVA = 'https://viacep.com.br/ws/';
const CHAVE_CACHE = 'cepCache:v2';   // v2: guarda também o código IBGE do município
const VALIDADE_MS = 30 * 24 * 3600 * 1000;   // endereços mudam raramente; 30 dias
const MAX_CACHE = 200;

const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const ufValida = (v) => /^[A-Z]{2}$/.test(v);
const ibgeValido = (v) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length === 7 ? d : ''; };
const resultado = (logradouro, bairro, cidade, uf, ibge = '') => {
    const u = txt(uf).toUpperCase();
    if (!ufValida(u) && !txt(cidade)) return null;
    return { logradouro: txt(logradouro), bairro: txt(bairro), cidade: txt(cidade), uf: ufValida(u) ? u : '', ibge: ibgeValido(ibge) };
};

/** Cada provedor: monta o endereço da consulta e traduz a resposta. */
export const PROVEDORES = [
    { nome: 'brasilapi', url: (d) => URL_CEP + d, ler: (j) => resultado(j.street, j.neighborhood, j.city, j.state) },
    { nome: 'viacep', url: (d) => `${URL_CEP_RESERVA}${d}/json/`, ler: (j) => (j.erro ? null : resultado(j.logradouro, j.bairro, j.localidade, j.uf, j.ibge)) },
];

function lerCache(armazenamento, d, agora) {
    try {
        const reg = JSON.parse(armazenamento.getItem(CHAVE_CACHE) || '{}')[d];
        return reg && agora - reg.t < VALIDADE_MS ? reg.r : null;
    } catch { return null; }
}
function gravarCache(armazenamento, d, r, agora) {
    try {
        const todos = JSON.parse(armazenamento.getItem(CHAVE_CACHE) || '{}');
        todos[d] = { r, t: agora };
        const chaves = Object.keys(todos);
        if (chaves.length > MAX_CACHE) chaves.sort((a, b) => todos[a].t - todos[b].t).slice(0, chaves.length - MAX_CACHE).forEach((k) => delete todos[k]);
        armazenamento.setItem(CHAVE_CACHE, JSON.stringify(todos));
    } catch { /* sem cache (modo privado, cheio): segue sem */ }
}

async function consultar(prov, d, fetchFn, tempoMs) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), tempoMs) : null;
    try {
        const r = await fetchFn(prov.url(d), { signal: ctl?.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) return null;
        return prov.ler(await r.json());
    } catch { return null; } finally { if (timer) clearTimeout(timer); }
}

/** @returns {Promise<{logradouro:string,bairro:string,cidade:string,uf:string}|null>} */
export async function buscarCep(cep, { fetchFn = globalThis.fetch, tempoMs = 5000, armazenamento = globalThis.localStorage, agora = Date.now() } = {}) {
    const d = String(cep ?? '').replace(/\D/g, '');
    if (d.length !== 8) return null;
    const guardado = armazenamento ? lerCache(armazenamento, d, agora) : null;
    if (guardado) return guardado;
    if (typeof fetchFn !== 'function') return null;
    for (const prov of PROVEDORES) {
        const r = await consultar(prov, d, fetchFn, tempoMs);
        if (!r) continue;
        // A BrasilAPI não informa o código IBGE do município (campo 15 da APAC): o ViaCEP informa; vale só se for a mesma cidade
        if (!r.ibge && prov !== PROVEDORES[PROVEDORES.length - 1]) {
            const v = await consultar(PROVEDORES[PROVEDORES.length - 1], d, fetchFn, tempoMs);
            if (v?.ibge && v.cidade.toLowerCase() === r.cidade.toLowerCase()) r.ibge = v.ibge;
        }
        if (armazenamento) gravarCache(armazenamento, d, r, agora);
        return r;
    }
    return null;
}
