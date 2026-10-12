'use strict';
// Cliente do IntegraICP v3 (Valid/VIDaaS e outros provedores em nuvem), conforme a documentação
// "api-reference/v3" (revisada em 2024-05-22) enviada pelo usuário. Ainda NÃO foi exercitado contra o
// serviço real: depende do "channel" contratado. Todas as chamadas usam `fetch` injetável (testes).
const DEFAULT_BASE = 'https://services.integraicp.com.br';

class IntegraIcpError extends Error {
    constructor(message, { status, code } = {}) {
        super(message);
        this.name = 'IntegraIcpError';
        this.status = status;
        this.code = code;
    }
}

const MENSAGENS = {
    400: 'Dados inválidos enviados ao provedor de assinatura.',
    403: 'Autorização expirada ou código de verificação inválido. Refaça a assinatura.',
    404: 'Credencial de assinatura não encontrada. Refaça a assinatura.',
};

class IntegraIcpClient {
    constructor({ channelId, baseUrl = DEFAULT_BASE, fetchImpl = globalThis.fetch } = {}) {
        if (!channelId) throw new IntegraIcpError('Assinatura em nuvem não configurada (channel ausente).');
        this.channelId = channelId;
        this.baseUrl = String(baseUrl).replace(/\/+$/, '');
        this.fetch = fetchImpl;
    }

    url(path, query) {
        const u = new URL(`${this.baseUrl}/c/${encodeURIComponent(this.channelId)}/icp/v3/${path}`);
        for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
        return u.toString();
    }

    async request(method, url, body) {
        let res;
        try {
            res = await this.fetch(url, {
                method,
                redirect: 'manual',
                headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
            });
        } catch (e) {
            throw new IntegraIcpError('Não foi possível falar com o provedor de assinatura. Tente novamente.');
        }
        let json = null;
        try { json = await res.json(); } catch (e) { json = null; }
        if (res.status >= 300 && res.status < 400) return { redirect: res.headers?.get?.('location') || null };
        if (!res.ok) {
            const code = json?.error?.code;
            throw new IntegraIcpError(MENSAGENS[res.status] || 'O provedor de assinatura recusou a solicitação.', { status: res.status, code });
        }
        return json?.data ?? json;
    }

    /** Lista os provedores (clearances) em que o médico tem certificado. `challenge` = PKCE S256. */
    async authentications({ cpf, challenge, callbackUri, credentialLifetime, clearanceLifetime }) {
        const data = await this.request('GET', this.url('authentications', {
            subject_key: cpf ? String(cpf).replace(/\D/g, '') : undefined,
            subject_type: cpf ? 'CPF' : undefined,
            secret_data: challenge,
            secret_type: 'code_challenge',
            callback_uri: callbackUri,
            credential_lifetime: credentialLifetime,
            clearance_lifetime: clearanceLifetime,
        }));
        const status = data?.executionStatus?.currentStatus;
        return {
            requestId: data?.requestId,
            status,
            unavailable: status === 'UNAVAILABLE_CLEARANCES' || !(data?.clearances || []).length,
            clearances: (data?.clearances || []).map((c) => ({
                clearanceId: c.clearanceId, produto: c.productName, provedor: c.providerName, endpoint: c.clearanceEndpoint,
            })),
        };
    }

    /** Dados do certificado escolhido (depois que o médico autorizou). */
    async credential({ credentialId, verifier }) {
        const data = await this.request('GET', this.url(`credentials/${encodeURIComponent(credentialId)}`, {
            secret_data: verifier, secret_type: 'code_verifier',
        }));
        const c = data?.certificateInformation || {};
        return {
            credentialId: data?.credentialId, status: data?.executionStatus?.currentStatus,
            cpf: data?.subjectIdentification?.identificationType === 'CPF' ? data.subjectIdentification.identificationKey : null,
            certificatePem: c.encodedX509 || null, serial: c.serialNumber, emissor: c.issuerName, nome: c.subjectName,
        };
    }

    /** Assina um SHA-256 (Base64 comum). `policy`: 'CMS' (binário RFC 5652) ou 'RAW'. */
    async sign({ credentialId, verifier, digestBase64, contentId = 'doc', description = 'Receita', policy = 'CMS' }) {
        const data = await this.request('POST', this.url('signatures'), {
            credentialId, secretType: 'code_verifier', secretData: verifier,
            requests: [{ contentId, contentDigest: digestBase64, contentDescription: description, signaturePolicy: policy }],
        });
        const sig = (data?.signatures || [])[0];
        if (!sig?.signedContent) throw new IntegraIcpError('O provedor não devolveu a assinatura.');
        return { signedContent: Buffer.from(sig.signedContent, 'base64'), certificatePem: data?.certificateInformation?.encodedX509 || null, policy };
    }
}

module.exports = { IntegraIcpClient, IntegraIcpError, DEFAULT_BASE };
