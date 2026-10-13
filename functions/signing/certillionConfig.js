'use strict';
// Credenciais da Certillion. O client_secret vem SÓ do Secret Manager (segredo CERTILLION_CLIENT_SECRET, vinculado às funções).
// O client_id e o ambiente não são segredos: variável de ambiente ou documento config_servidor/certillion.
// Um clientSecret que ainda esteja no Firestore é IGNORADO (e avisado), para não ficar uma cópia em texto valendo.

/** @returns {{ credentials: object|null, avisos: string[] }} */
function resolveCredentials({ secret, env = {}, doc = {} } = {}) {
    const avisos = [];
    if (doc && doc.clientSecret) avisos.push('config_servidor/certillion.clientSecret ignorado: mova o segredo para o Secret Manager (CERTILLION_CLIENT_SECRET) e apague o campo.');
    const clientSecret = typeof secret === 'string' ? secret.trim() : '';
    const clientId = String(env.CERTILLION_CLIENT_ID || (doc && doc.clientId) || '').trim();
    if (!clientId || !clientSecret) return { credentials: null, avisos };
    return {
        credentials: { clientId, clientSecret, baseUrl: (doc && doc.baseUrl) || undefined, ambiente: env.CERTILLION_ENV || (doc && doc.ambiente) },
        avisos,
    };
}

module.exports = { resolveCredentials };
