// Consulta de CEP na BrasilAPI (https://brasilapi.com.br/api/cep/v2/{cep}): API pública e aberta, que consulta várias bases
// (Correios, ViaCEP, WideNet). Só os 8 números do CEP saem do sistema; nenhum dado do paciente ou do médico vai junto.
// Falhou, demorou ou não achou: devolve null e o cadastro segue à mão (nunca trava o preenchimento).
export const URL_CEP = 'https://brasilapi.com.br/api/cep/v2/';

const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** @returns {Promise<{logradouro:string,bairro:string,cidade:string,uf:string}|null>} */
export async function buscarCep(cep, { fetchFn = globalThis.fetch, tempoMs = 5000 } = {}) {
    const d = String(cep ?? '').replace(/\D/g, '');
    if (d.length !== 8 || typeof fetchFn !== 'function') return null;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), tempoMs) : null;
    try {
        const r = await fetchFn(URL_CEP + d, { signal: ctl?.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) return null;
        const j = await r.json();
        const uf = txt(j.state).toUpperCase();
        if (!/^[A-Z]{2}$/.test(uf) && !txt(j.city)) return null;
        return { logradouro: txt(j.street), bairro: txt(j.neighborhood), cidade: txt(j.city), uf: /^[A-Z]{2}$/.test(uf) ? uf : '' };
    } catch { return null; } finally { if (timer) clearTimeout(timer); }
}
