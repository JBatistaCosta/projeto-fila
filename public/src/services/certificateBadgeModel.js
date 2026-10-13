// src/services/certificateBadgeModel.js
// Lógica pura do indicador "certificado digital ativo/inativo" do cabeçalho (testável sem DOM).

const NOMES_PSC = { VIDAAS: 'VIDaaS', SAFEID: 'SafeID', REMOTEID: 'RemoteID', NEOID: 'NeoID', BIRDID: 'BirdID', SERPROID: 'SerproID', GOLDID: 'GoldID', DSCLOUD: 'DSCloud', SYN: 'Syngular', CERTILLION_SIGNER: 'Certificado local' };
export const nomeProvedor = (psc) => NOMES_PSC[String(psc || '').toUpperCase()] || String(psc || 'Provedor');

/** "3 h 20 min", "45 min", "menos de 1 min". */
export function formatRestante(segundos) {
    const s = Math.max(0, Math.floor(Number(segundos) || 0));
    if (s < 60) return 'menos de 1 min';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

const horaLocal = (iso) => {
    try { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch { return ''; }
};

/**
 * Estado do selo a partir da resposta de `statusAssinatura`.
 * @returns {{estado:'oculto'|'indisponivel'|'inativo'|'ativo', texto:string, titulo:string, provedor?:string, certificado?:string|null}}
 */
export function badgeModel(status, now = new Date()) {
    if (!status || status.habilitada !== true) return { estado: 'oculto', texto: '', titulo: '' };
    if (status.nuvem !== true) {
        return { estado: 'indisponivel', texto: 'Certificado digital', titulo: 'Assinatura em nuvem ainda não configurada nesta instalação. Você pode assinar enviando o PDF assinado.' };
    }
    const c = status.certificado || {};
    const teste = status.ambienteTeste === true;
    const avisoTeste = teste ? (status.avisoTeste || 'Chave de TESTE da Certillion ativa: as assinaturas são reais e contam na cota.') : '';
    if (c.ativo === true && c.expiraEm) {
        const restante = (new Date(c.expiraEm).getTime() - now.getTime()) / 1000;
        if (restante > 0) {
            return {
                estado: 'ativo', provedor: nomeProvedor(c.provedor), certificado: c.certificado || null, teste, avisoTeste,
                texto: `Certificado ativo · ${nomeProvedor(c.provedor)}`,
                titulo: `Certificado digital ativo (${nomeProvedor(c.provedor)}${c.certificado ? `, ${c.certificado}` : ''}) até ${horaLocal(c.expiraEm)} — restam ${formatRestante(restante)}.${teste ? ` ${avisoTeste}` : ''}`,
            };
        }
    }
    return { estado: 'inativo', teste, avisoTeste, texto: 'Certificado inativo', titulo: `Nenhum certificado digital ativo. Clique para ativar e assinar receitas sem pedir autorização a cada uma.${teste ? ` ${avisoTeste}` : ''}` };
}

/** Lista plana de opções de ativação: um item por provedor, ou por certificado quando o provedor tem mais de um. */
export function opcoesAtivacao(provedores = []) {
    const out = [];
    for (const p of provedores) {
        const certs = Array.isArray(p.certificados) ? p.certificados : [];
        if (certs.length > 1) for (const c of certs) out.push({ psc: p.psc, alias: c.alias, rotulo: `${nomeProvedor(p.psc)} — ${c.rotulo}`, endpoint: p.endpoint });
        else out.push({ psc: p.psc, alias: certs[0] ? certs[0].alias : null, rotulo: nomeProvedor(p.psc), endpoint: p.endpoint });
    }
    return out;
}
