'use strict';
// Cliente da API Certillion (agregador ICP-Brasil: VIDaaS, SafeID, RemoteID, NeoID…), escrito a partir do kit oficial
// (docs/certillion/: skill R1–R16 e certillion-openapi.yaml, fonte canônica). `fetch` injetável nos testes.
// Ainda NÃO foi exercitado contra o serviço real: depende da chave de teste (https://certillion.com/fale-conosco-certillion/).
// R2: cada passo é um método separado (upload / assinar / baixar) para retentar só o que falhou (evita cobrança dupla).
// R13: o JSON de erro original é preservado em `error.certillion`; a mensagem ao usuário vem do status.code real.

const BASE_URL = 'https://cloud.certillion.com/css/restful/application';
const STATUS_ASSINATURA_VALIDA = 140;

// R1 do kit: a chave de TESTE tem restrições e precisa ser avisada; só 'production' (exato) tira o aviso (falha segura: na dúvida, é teste).
const AVISO_CHAVE_TESTE = 'Chave de TESTE da Certillion ativa. Restrições: validade de 90 dias (prorrogável), arquivos de até 100 KB, até 200 assinaturas por mês. '
    + 'As assinaturas de teste são ICP-Brasil reais e contam na cota. Troque para produção (ambiente = "production") antes de usar em atendimento.';
function ambienteDe(valor) { return String(valor || '').trim().toLowerCase() === 'production' ? 'production' : 'test'; }

// Mensagens específicas (R13) por status.code; código não mapeado => mensagem neutra (e o detalhe fica em error.certillion)
const MENSAGENS = {
    218: 'Não há créditos disponíveis no seu provedor de certificado. Verifique sua conta no provedor.',
    212: 'Não há créditos disponíveis no seu provedor de certificado. Verifique sua conta no provedor.',
    249: 'Sua sessão de assinatura expirou. Autentique-se novamente.',
    250: 'Sua sessão de assinatura expirou. Autentique-se novamente.',
    301: 'O provedor de certificado demorou a responder. Tente novamente em instantes.',
    620: 'Nenhum certificado válido foi encontrado para assinar.',
    400: 'A assinatura foi cancelada.',
};
const POR_HTTP = {
    401: 'Credenciais da assinatura inválidas ou expiradas. Avise o administrador.',
    404: 'Solicitação de assinatura inválida. Tente novamente.',
    406: 'Não foi possível baixar o documento assinado agora. Tente novamente.',
    413: 'O documento é maior que o limite permitido pela chave de assinatura.',
    429: 'Muitas tentativas de assinatura. Aguarde um minuto e tente de novo.',
    504: 'O provedor de certificado demorou a responder. Tente novamente em instantes.',
};

class CertillionError extends Error {
    constructor(message, { http, certillion, passo } = {}) {
        super(message);
        this.name = 'CertillionError';
        this.http = http;
        this.certillion = certillion || null; // { code, name, detail, http } — JSON original resumido (R13 camada 1)
        this.passo = passo;
    }
}

/** Extrai o status do JSON de erro (status.code/name/detail ou error/error_description). */
function parseErro(json, http) {
    const st = json && (json.status || (json.signatures && json.signatures[0] && json.signatures[0].status));
    if (st && (st.code != null || st.name)) return { code: st.code, name: st.name, detail: st.detail, http };
    if (json && (json.error || json.error_description)) return { code: json.error, name: json.error, detail: json.error_description, http };
    return { http };
}

function mensagemPara(c, passo) {
    if (c.code != null && MENSAGENS[c.code]) return MENSAGENS[c.code];
    if (c.http && POR_HTTP[c.http]) return POR_HTTP[c.http];
    return `O serviço de assinatura recusou a solicitação (${passo}). Toque em "ver detalhes" ou avise o administrador.`;
}

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

class CertillionClient {
    constructor({ clientId, clientSecret, baseUrl = BASE_URL, fetchImpl = globalThis.fetch, ambiente } = {}) {
        if (!clientId || !clientSecret) throw new CertillionError('Assinatura Certillion não configurada (credenciais ausentes).', { passo: 'config' });
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.baseUrl = String(baseUrl).replace(/\/+$/, '');
        this.fetch = fetchImpl;
        this.ambiente = ambienteDe(ambiente);
        this.ambienteTeste = this.ambiente === 'test';
    }

    async req(passo, method, path, { query, form, json, bearer, accept, multipart, binary } = {}) {
        const url = new URL(`${this.baseUrl}${path}`);
        for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
        const headers = { Accept: accept || 'application/json' };
        let body;
        if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
        else if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
        else if (multipart) body = multipart; // FormData define o próprio Content-Type
        if (bearer) headers.Authorization = `Bearer ${bearer}`;
        let res;
        try { res = await this.fetch(url.toString(), { method, headers, body }); } catch (e) {
            throw new CertillionError('Não foi possível falar com o serviço de assinatura. Tente novamente.', { passo });
        }
        if (binary && res.ok) return Buffer.from(await res.arrayBuffer());
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok) {
            const c = parseErro(data, res.status);
            throw new CertillionError(mensagemPara(c, passo), { http: res.status, certillion: c, passo });
        }
        return data;
    }

    /** Passo 1: token do sistema (server-to-server); usado em upload, download e descoberta. */
    async clientToken() {
        const d = await this.req('client_token', 'POST', '/oauth/client_token', {
            form: { client_id: this.clientId, client_secret: this.clientSecret, grant_type: 'client_credentials', lifetime: 300 },
        });
        if (!d || !d.access_token) throw new CertillionError('O serviço de assinatura não devolveu o token do sistema.', { passo: 'client_token', certillion: parseErro(d, 200) });
        return d.access_token;
    }

    /** Provedores em que o CPF tem certificado em nuvem (status "S"). */
    async findPscAccounts(cpf) {
        const d = await this.req('find-psc-accounts', 'POST', '/oauth/find-psc-accounts', {
            json: { client_id: this.clientId, client_secret: this.clientSecret, user_cpf_cnpj: 'CPF', val_cpf_cnpj: String(cpf).replace(/\D/g, '') },
        });
        return ((d && d.pscs) || []).filter((p) => p && p.status === 'S' && p.psc).map((p) => String(p.psc));
    }

    /** Igual a findPscAccounts, mas com os certificados (slots) de cada provedor: [{ psc, status, slots }] só com status S. */
    async findPscAccountsDetailed(cpf) {
        const d = await this.req('find-psc-accounts', 'POST', '/oauth/find-psc-accounts', {
            json: { client_id: this.clientId, client_secret: this.clientSecret, user_cpf_cnpj: 'CPF', val_cpf_cnpj: String(cpf).replace(/\D/g, '') },
        });
        return ((d && d.pscs) || []).filter((p) => p && p.status === 'S' && p.psc);
    }

    /** URL de autorização (abrir no NAVEGADOR do médico). `scope` single_signature: 1 assinatura. */
    authorizeUrl({ challenge, psc, redirectUri, state, cpf, lifetime = 900, scope = 'single_signature' }) {
        const u = new URL(`${this.baseUrl}/oauth/authorize`);
        const q = {
            response_type: 'code', manager_id: this.clientId, code_challenge: challenge, code_challenge_method: 'S256',
            psc, scope, lifetime, redirect_uri: redirectUri, state, login_hint: cpf ? String(cpf).replace(/\D/g, '') : undefined,
        };
        for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
        return u.toString();
    }

    /** Passo 4: troca o code pelo token de assinatura. `cpf` = authorized_identification (CPF de quem autorizou). */
    async token({ code, verifier, psc, redirectUri }) {
        const d = await this.req('token', 'POST', '/oauth/token', {
            query: { psc },
            form: { grant_type: 'authorization_code', code, code_verifier: verifier, manager_id: this.clientId, manager_secret: this.clientSecret, redirect_uri: redirectUri },
        });
        if (!d || !d.access_token) throw new CertillionError('O provedor não autorizou a assinatura.', { passo: 'token', certillion: parseErro(d, 200) });
        return { accessToken: d.access_token, expiresIn: d.expires_in, cpf: d.authorized_identification || null };
    }

    /** Passo 2: upload do PDF (R2: persistir o document_hash devolvido). */
    async upload(pdf, clientToken, nome = 'documento.pdf') {
        const form = new FormData();
        form.append('file', new Blob([pdf], { type: 'application/pdf' }), nome);
        const d = await this.req('upload', 'POST', '/oauth/document', { multipart: form, bearer: clientToken });
        if (!d || !d.document_hash) throw new CertillionError('O serviço de assinatura não aceitou o documento.', { passo: 'upload', certillion: parseErro(d, 200) });
        return d.document_hash;
    }

    /** Passo 5: assina (cobrado por chamada bem-sucedida: NUNCA repetir sem necessidade). Verifica status 140 (R4). */
    async sign({ documentHash, signingToken, standard = 'PADES', policy = 'AD_RB', certificateAlias }) {
        const d = await this.req('signature', 'POST', '/oauth/signature', {
            bearer: signingToken,
            json: { signature_standard: standard, signature_policy: policy, pki_name: 'ICP_BR', detached: false, hashes: [{ id: '1', alias: 'documento', hash: documentHash }], ...(certificateAlias ? { certificate_alias: certificateAlias } : {}) },
        });
        const sig = d && d.signatures && d.signatures[0];
        if (!sig || !sig.status || sig.status.code !== STATUS_ASSINATURA_VALIDA || sig.transaction == null) {
            const c = parseErro(d, 200);
            throw new CertillionError(mensagemPara(c, 'signature'), { http: 200, certillion: c, passo: 'signature' });
        }
        return { transaction: String(sig.transaction), signerCpf: d.signer_identifier || null };
    }

    /** Passo 6: baixa o PDF assinado (R2: se falhar, repetir só este). */
    async download(transaction, clientToken) {
        return this.req('download', 'GET', `/oauth/document/${encodeURIComponent(transaction)}`, { bearer: clientToken, accept: 'application/octet-stream', binary: true });
    }
}

module.exports = { AVISO_CHAVE_TESTE, ambienteDe, CertillionClient, CertillionError, BASE_URL, STATUS_ASSINATURA_VALIDA, b64url, parseErro };
