// Campo de CID-10 dos pedidos de exame: texto livre com busca no catálogo oficial.
// Aceita vários CIDs separados por vírgula; a busca usa só o trecho depois da última vírgula.

/** Trecho que está sendo digitado (depois da última vírgula ou ponto e vírgula). */
export function termoAtual(valor = '') {
    return String(valor).split(/[,;]/).pop().trim();
}

/** Nome do CID em caixa de frase: se vier todo em MAIÚSCULAS, passa para minúsculas (primeira letra maiúscula). */
export function nomeCidSuave(nome = '') {
    const n = String(nome || '').trim();
    const letras = n.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (!letras) return n;
    const maiusc = letras.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length;
    if (maiusc / letras.length < 0.7) return n;
    const baixo = n.toLowerCase();
    return baixo.charAt(0).toUpperCase() + baixo.slice(1);
}

/** Coloca o CID escolhido no lugar do trecho digitado, mantendo os CIDs anteriores. */
export function aplicarCid(valor = '', cid = {}) {
    const texto = [cid.code, nomeCidSuave(cid.name)].filter(Boolean).join(' - ');
    const partes = String(valor).split(/[,;]/).map(s => s.trim());
    partes.pop();
    return [...partes.filter(Boolean), texto].join(', ');
}

/** Justificativa sugerida a partir do nome do CID (o médico edita). */
export function sugerirJustificativa(cid = {}) {
    const nome = nomeCidSuave(cid.name);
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
    return `${atual.replace(/[\s/;,]+$/, '')} / CID-10 ${code}${cid.name ? ' - ' + nomeCidSuave(cid.name) : ''}`;
}
