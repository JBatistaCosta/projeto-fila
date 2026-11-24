// Campo de CID-10 dos pedidos de exame: texto livre com busca no catálogo oficial.
// Aceita vários CIDs separados por vírgula; a busca usa só o trecho depois da última vírgula.

/** Trecho que está sendo digitado (depois da última vírgula ou ponto e vírgula). */
export function termoAtual(valor = '') {
    return String(valor).split(/[,;]/).pop().trim();
}

/** Coloca o CID escolhido no lugar do trecho digitado, mantendo os CIDs anteriores. */
export function aplicarCid(valor = '', cid = {}) {
    const texto = [cid.code, cid.name].filter(Boolean).join(' - ');
    const partes = String(valor).split(/[,;]/).map(s => s.trim());
    partes.pop();
    return [...partes.filter(Boolean), texto].join(', ');
}

/** Justificativa sugerida a partir do nome do CID (o médico edita). */
export function sugerirJustificativa(cid = {}) {
    const nome = String(cid.name || '').trim();
    if (!nome) return '';
    return `Investigação de ${nome.charAt(0).toLowerCase()}${nome.slice(1)}`;
}

/** Pedido de laboratório (justificativa e CID no mesmo campo): vazio → sugestão com o CID; senão acrescenta "CID-10 código - nome" sem repetir. */
export function inserirCidNaJustificativa(valor = '', cid = {}) {
    const atual = String(valor).trim();
    const code = String(cid.code || '').trim();
    if (!code) return atual;
    if (atual.toUpperCase().includes(code.toUpperCase())) return atual;
    if (!atual) return `${sugerirJustificativa(cid) || 'Investigação diagnóstica'} (CID-10 ${code})`;
    return `${atual.replace(/[\s/;,]+$/, '')} / CID-10 ${code}${cid.name ? ' - ' + cid.name : ''}`;
}
