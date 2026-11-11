// Modelos de atestado pessoais do médico sem unidade: onde ficam e exportação/importação em arquivo.
// Sem Firebase aqui, para ter teste (modelosAtestado.test.mjs). Mesmo desenho dos modelos de receita (modelosReceita.js).

export const FORMATO_MODELOS_ATESTADO = 'regexmed-modelos-atestado';
export const VERSAO_MODELOS_ATESTADO = 1;
const MAX_MODELOS = 500;
const MAX_TEXTO = 50000;

/** Coleção dos modelos pessoais de atestado: pertence ao usuário (não à unidade). */
export const caminhoModelosAtestado = (uid) => `user_profiles/${uid}/modelos_atestado`;

const limpa = (v, max) => String(v ?? '').slice(0, max);

/** Modelos pessoais prontos para gravar em arquivo (só nome, título, texto e HTML). */
export function montarExportacaoAtestado(modelos = [], agora = new Date()) {
    return {
        formato: FORMATO_MODELOS_ATESTADO,
        versao: VERSAO_MODELOS_ATESTADO,
        exportado_em: agora.toISOString(),
        modelos: modelos
            .filter((m) => m && (m.scope === 'Pessoal' || m.scope === 'Meu'))
            .map((m) => ({
                name: limpa(m.name, 120).trim(),
                title: limpa(m.title, 120),
                text: limpa(m.text, MAX_TEXTO),
                html: limpa(m.html, MAX_TEXTO),
            })),
    };
}

/** Lê o texto de um arquivo exportado. Devolve `{ modelos, avisos }` ou `{ erro }`. */
export function lerImportacaoAtestado(texto) {
    let dados;
    try { dados = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch { return { erro: 'O arquivo não é um JSON válido.' }; }
    if (!dados || dados.formato !== FORMATO_MODELOS_ATESTADO) return { erro: 'Este arquivo não é uma exportação de modelos de atestado do RegexMed.' };
    if (Number(dados.versao) > VERSAO_MODELOS_ATESTADO) return { erro: 'Arquivo de uma versão mais nova do sistema. Atualize a página e tente de novo.' };
    if (!Array.isArray(dados.modelos)) return { erro: 'O arquivo não tem modelos.' };

    const avisos = [];
    const modelos = [];
    dados.modelos.slice(0, MAX_MODELOS).forEach((m, i) => {
        const name = limpa(m?.name, 120).trim();
        const text = limpa(m?.text, MAX_TEXTO);
        const html = limpa(m?.html, MAX_TEXTO);
        if (!name) return avisos.push(`Modelo ${i + 1}: sem nome, ignorado.`);
        if (!text.trim() && !html.trim()) return avisos.push(`"${name}": sem texto, ignorado.`);
        modelos.push({ name, title: limpa(m?.title, 120), text, html });
    });
    if (dados.modelos.length > MAX_MODELOS) avisos.push(`Só os primeiros ${MAX_MODELOS} modelos foram lidos.`);
    return { modelos, avisos };
}

/** Junta o código escolhido aos que já estão no campo ("J03.9 / R50.9"), sem repetir. */
export function juntarCid(atual, codigo) {
    const lista = String(atual || '').split('/').map((s) => s.trim()).filter(Boolean);
    const novo = String(codigo || '').trim().toUpperCase();
    if (novo && !lista.some((c) => c.toUpperCase() === novo)) lista.push(novo);
    return lista.join(' / ');
}
