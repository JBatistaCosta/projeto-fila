// Dados clínicos do paciente: alergias e comorbidades, cada uma com data e situação (ativa, latente ou resolvida).
// Ficam numa lista (`dadosClinicos`) no cadastro. O texto de alergias (`allergies`, usado no alerta vermelho e no aviso ao prescrever)
// é DERIVADO da lista: alergias ativas e latentes; as resolvidas saem do alerta, mas continuam no histórico.
const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const chave = (s) => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const MAX_DADOS = 200;
export const TIPOS_DADO = { alergia: 'Alergia', comorbidade: 'Comorbidade' };
export const SITUACOES = { ativa: 'Ativa', latente: 'Latente', resolvida: 'Resolvida' };
const ORDEM_SIT = { ativa: 0, latente: 1, resolvida: 2 };

/** Registro limpo ou null (sem nome). `data` = início/diagnóstico; `fim` = quando foi resolvida. */
export function normalizarDado(d = {}) {
    const nome = txt(d.nome).slice(0, 120);
    if (!nome) return null;
    const situacao = SITUACOES[d.situacao] ? d.situacao : 'ativa';
    return {
        tipo: TIPOS_DADO[d.tipo] ? d.tipo : 'alergia', nome,
        data: ISO.test(txt(d.data)) ? txt(d.data) : '', situacao,
        fim: situacao === 'resolvida' && ISO.test(txt(d.fim)) ? txt(d.fim) : '',
        obs: txt(d.obs).slice(0, 200),
    };
}

/** Lista limpa, sem repetir tipo+nome, ordenada: alergias antes das comorbidades, ativas antes das latentes e resolvidas. */
export function normalizarDados(lista) {
    if (!Array.isArray(lista)) return [];
    const vistos = new Set(); const out = [];
    for (const d of lista.map(normalizarDado)) {
        if (!d) continue;
        const k = d.tipo + '|' + chave(d.nome);
        if (vistos.has(k)) continue;
        vistos.add(k); out.push(d);
    }
    return out.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'alergia' ? -1 : 1) || ORDEM_SIT[a.situacao] - ORDEM_SIT[b.situacao] || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, MAX_DADOS);
}

/** Texto das alergias que valem para o alerta: ativas e latentes, separadas por vírgula. */
export const alergiasEmTexto = (dados = []) => dados.filter((d) => d.tipo === 'alergia' && d.situacao !== 'resolvida').map((d) => d.nome).join(', ');
const nomesDoTexto = (t) => String(t ?? '').split(/[,;\n]+/).map(txt).filter(Boolean);

/**
 * Faz a lista e o texto de alergias concordarem (o texto é editável na ficha e na receita):
 * nome novo no texto vira alergia ativa; nome que sumiu do texto vira "resolvida" (não se perde nada); nome de uma resolvida digitado de novo volta a ativa.
 * Primeira vez (cadastro antigo, só texto): as alergias do texto entram sem data.
 */
export function sincronizarDadosClinicos(p = {}, hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })) {
    let dados = normalizarDados(p.dadosClinicos);
    const estruturado = dados.length > 0;
    const texto = nomesDoTexto(p.allergies);
    const noTexto = new Set(texto.map(chave));
    const ehAlergia = (d) => d.tipo === 'alergia';
    for (const nome of texto) {
        const i = dados.findIndex((d) => ehAlergia(d) && chave(d.nome) === chave(nome));
        if (i < 0) dados.push({ tipo: 'alergia', nome: nome.slice(0, 120), data: estruturado ? hoje : '', situacao: 'ativa', fim: '', obs: '' });
        else if (dados[i].situacao === 'resolvida') dados[i] = { ...dados[i], situacao: 'ativa', fim: '' };
    }
    if (estruturado) dados = dados.map((d) => (ehAlergia(d) && d.situacao !== 'resolvida' && !noTexto.has(chave(d.nome)) ? { ...d, situacao: 'resolvida', fim: hoje } : d));
    dados = normalizarDados(dados);
    return { dadosClinicos: dados, allergies: alergiasEmTexto(dados) };
}

/** Acrescenta (ou atualiza, se tipo+nome já existem) um registro. */
export function registrarDado(lista = [], novo = {}) {
    const n = normalizarDado(novo);
    if (!n) return normalizarDados(lista);
    const base = normalizarDados(lista);
    const i = base.findIndex((d) => d.tipo === n.tipo && chave(d.nome) === chave(n.nome));
    if (i >= 0) base[i] = n; else base.push(n);
    return normalizarDados(base);
}

/** Muda a situação de um registro; ao resolver, guarda a data (hoje ou a informada); ao reativar, limpa. */
export function mudarSituacao(lista = [], indice, situacao, hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })) {
    const base = normalizarDados(lista);
    if (!base[indice] || !SITUACOES[situacao]) return base;
    base[indice] = { ...base[indice], situacao, fim: situacao === 'resolvida' ? hoje : '' };
    return normalizarDados(base);
}

export const removerDado = (lista = [], indice) => normalizarDados(normalizarDados(lista).filter((_, i) => i !== indice));
