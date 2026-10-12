// src/services/receitaAssinaturaService.js
// Assinatura digital ICP-Brasil das receitas: chamadas às Cloud Functions + funções puras (testáveis).
// A chave do médico nunca passa por aqui: o PDF é assinado fora (outro programa) ou no provedor em nuvem.

const FN_VERSION_URL = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js';
export const PENDING_KEY = 'receitaAssinaturaPendente';

/** Chama uma função do servidor; nunca lança: `{ ok:true, data }` ou `{ ok:false, message, code }`. */
export async function callSigning(name, payload, { timeoutMs = 60000 } = {}, deps = {}) {
    try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true, message: 'Sem conexão com a internet.' };
        const call = deps.call || (async (n, p) => {
            const [{ functions }, { httpsCallable }] = await Promise.all([import('../config/firebase.js'), import(FN_VERSION_URL)]);
            return (await httpsCallable(functions, n, { timeout: timeoutMs })(p)).data;
        });
        return { ok: true, data: await call(name, payload) };
    } catch (error) {
        return { ok: false, code: String(error?.code || ''), message: friendlyError(error) };
    }
}

/** Mensagem em português para o médico (o servidor já escreve mensagens claras nos erros esperados). */
export function friendlyError(error) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '');
    if (code.includes('failed-precondition') || code.includes('permission-denied') || code.includes('invalid-argument')
        || code.includes('not-found') || code.includes('unavailable') || code.includes('deadline-exceeded')) {
        return msg.replace(/^.*?:\s*(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/, '') || 'Não foi possível concluir a assinatura.';
    }
    return 'Não foi possível concluir a assinatura agora. Tente novamente.';
}

/** Lê o arquivo escolhido (File/Blob) como Base64 (sem o prefixo data:). */
export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
        r.readAsDataURL(file);
    });
}

/** Salva um PDF recebido em Base64 no computador do médico. */
export function downloadBase64Pdf(base64, nome) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = nome || 'receita.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** CPF do médico guardado em "Dados do profissional" (somente dígitos). */
export function prescriberCpf(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try { return String(JSON.parse(storage?.getItem('doctorSettings') || '{}').cpf || '').replace(/\D/g, ''); } catch { return ''; }
}

/** Retorno do provedor em nuvem: `?sessao=…&code=<credentialId>` → { sessao, credentialId } ou null. */
export function parseCloudReturn(search) {
    const p = new URLSearchParams(search || '');
    const sessao = p.get('sessao');
    const credentialId = p.get('code');
    return sessao && credentialId ? { sessao, credentialId } : null;
}

/** Endereço para onde o provedor devolve o médico (precisa ser uma origem permitida no servidor). */
export function callbackUriFor(origin) {
    return `${String(origin).replace(/\/+$/, '')}/`;
}

/** Marca nos documentos da receita (cópia local) os que já foram assinados. */
export function markSigned(documentos = [], docId) {
    return (documentos || []).map((d) => (d.doc_id === docId ? { ...d, assinado: true } : d));
}

export const baixarPdf = (institutionId, docId) => callSigning('baixarPdfReceita', { institutionId, docId });
export const enviarPdfAssinado = (institutionId, docId, pdfBase64, cpfMedico) => callSigning('enviarPdfAssinadoReceita', { institutionId, docId, pdfBase64, cpfMedico });
export const baixarAssinado = (institutionId, docId) => callSigning('baixarReceitaAssinada', { institutionId, docId });
export const iniciarNuvem = (institutionId, docId, cpfMedico, callbackUri) => callSigning('iniciarAssinaturaNuvem', { institutionId, docId, cpfMedico, callbackUri });
export const concluirNuvem = (institutionId, docId, sessao, credentialId) => callSigning('concluirAssinaturaNuvem', { institutionId, docId, sessao, credentialId });
