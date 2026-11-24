// Chamadas ao servidor do envio por link seguro (functions/envioLinks.js, criarLinkDocumento / revogarLinkDocumento).
// Ver docs/envio-digital-documentos.md.

async function chamar(nome, payload, timeout) {
    const [{ functions }, { httpsCallable }] = await Promise.all([
        import('../config/firebase.js'),
        import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js'),
    ]);
    return (await httpsCallable(functions, nome, { timeout })(payload)).data;
}

export function blobParaBase64(blob) {
    return new Promise((ok, erro) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.onerror = () => erro(new Error('Não foi possível ler o PDF.'));
        r.readAsDataURL(blob);
    });
}

const traduz = (e) => (e?.message || 'Falha na comunicação com o servidor.').replace(/^.*?:\s*/, '');

/** Envia o PDF ao servidor e recebe o link. Nunca lança: `{ ok:true, id, link, expiraEm_ms, email }` ou `{ ok:false, error }`. */
export async function criarLinkDocumento({ pdfBlob, tipo, dias = 7, email = '', pacienteId = '', pacienteNome = '', medicoNome = '', resumo = null }) {
    try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'Sem internet.' };
        const pdfBase64 = await blobParaBase64(pdfBlob);
        const d = await chamar('criarLinkDocumento', { pdfBase64, tipo, dias, email, pacienteId, pacienteNome, medicoNome, ...(resumo ? { resumo } : {}) }, 60000);
        if (!d?.link) return { ok: false, error: 'Resposta inválida do servidor.' };
        return { ok: true, ...d };
    } catch (e) { return { ok: false, error: traduz(e) }; }
}

export async function revogarLinkDocumento(id) {
    try { await chamar('revogarLinkDocumento', { id }, 20000); return { ok: true }; }
    catch (e) { return { ok: false, error: traduz(e) }; }
}

/** Situação dos links (ids = linkId dos registros): `{ ok:true, status:{ [id]:{ situacao, acessos, tentativasErradas, ultimoAcesso_ms } } }`. Nunca lança. */
export async function statusLinksDocumento(ids = []) {
    try { const d = await chamar('statusLinksDocumento', { ids }, 20000); return { ok: true, status: d?.status || {} }; }
    catch (e) { return { ok: false, error: traduz(e), status: {} }; }
}

/** Reenvio: cria um link novo a partir do PDF já guardado no servidor (só vale para link ativo). Nunca lança: `{ ok:true, id, link, senha, expiraEm_ms, email, tipo }` ou `{ ok:false, error }`. */
export async function reenviarLinkDocumento({ id, dias = 7, email = '', pacienteNome = '', medicoNome = '', cancelarAntigo = true }) {
    try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'Sem internet.' };
        const d = await chamar('reenviarLinkDocumento', { id, dias, email, pacienteNome, medicoNome, cancelarAntigo }, 60000);
        if (!d?.link) return { ok: false, error: 'Resposta inválida do servidor.' };
        return { ok: true, ...d };
    } catch (e) { return { ok: false, error: traduz(e) }; }
}
