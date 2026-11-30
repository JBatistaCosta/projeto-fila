// Lê, SEM login e SEM o SDK do Firebase, o documento clinical_settings/publico (códigos das calculadoras ocultas ao público).
// Usa a API REST do Firestore (GET) com a chave pública do app; a regra do banco libera a leitura só desse documento.
// Qualquer falha (rede, tempo, documento ausente) devolve [] = todas visíveis. Ver docs/calculadoras-clinicas-plano.md, seção 32.
import { ocultasDoDocumento } from '../utils/configClinica.js';

const PROJETO = 'fila-atendimento-472912';
const CHAVE = 'AIzaSyB7vn_hqxOIbdi3NjF54_l_wUdHR166wxY';   // a mesma chave pública do app (config/firebase.js); não dá acesso além das regras do banco
export const URL_PUBLICO = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents/clinical_settings/publico?key=${CHAVE}`;

/** Resposta REST do Firestore → documento simples ({ ocultas: [...] }). */
export function documentoDaResposta(json) {
    const valores = json?.fields?.ocultas?.arrayValue?.values || [];
    return { ocultas: valores.map((v) => v?.stringValue).filter(Boolean) };
}

export async function carregarOcultasPublicas({ fetchFn = (typeof fetch === 'function' ? fetch : null), tempoMs = 2500, validos = null } = {}) {
    if (!fetchFn) return [];
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), tempoMs) : null;
    try {
        const r = await fetchFn(URL_PUBLICO, ctl ? { signal: ctl.signal } : undefined);
        if (!r.ok) return [];
        return ocultasDoDocumento(documentoDaResposta(await r.json()), validos);
    } catch { return []; }
    finally { if (t) clearTimeout(t); }
}
