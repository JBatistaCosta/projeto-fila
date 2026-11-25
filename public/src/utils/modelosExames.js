// Modelos pessoais de pedido de exames do médico sem unidade (laboratório e imagem): o que vai em cada modelo e como se aplica.
// Sem Firebase aqui, para ter teste (modelosExames.test.mjs). Mesmo desenho dos modelos de receita e de atestado.

export const TIPOS_MODELO_EXAME = { lab: 'Laboratório', imagem: 'Imagem' };
const MAX_ITENS = 100;
const MAX_NOME = 80;
const MAX_TEXTO = 2000;

/** Coleção dos modelos pessoais de pedido de exames: pertence ao usuário (não à unidade). Cada modelo tem `tipo` ('lab' | 'imagem'). */
export const caminhoModelosExames = (uid) => `user_profiles/${uid}/modelos_exames`;

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Chave para saber se dois itens são o mesmo exame: o código TUSS; sem código, nome/modalidade/região/lado. */
export function chaveItem(it = {}) {
    if (it.tuss) return 't:' + String(it.tuss).trim() + (it.bodyPart ? '|' + semAcento(it.bodyPart) : '');   // exames de imagem com o mesmo código e nomes diferentes são itens distintos
    return 'n:' + [it.name, it.modality, it.bodyPart, it.side].map(semAcento).join('|');
}

/** Copia só campos simples (texto, número, sim/não) de um item, com limite de tamanho: nada de objetos aninhados nem funções. */
export function limparItem(it = {}) {
    const o = {};
    for (const [k, v] of Object.entries(it || {})) {
        if (k.length > 30) continue;
        if (typeof v === 'string') o[k] = v.slice(0, 300);
        else if (typeof v === 'number' || typeof v === 'boolean') o[k] = v;
    }
    return o;
}

/** Monta o modelo a gravar a partir do que está na tela. Devolve `{ modelo }` ou `{ erro }`. */
export function montarModelo(tipo, { name = '', itens = [], cid = '', justification = '', obs = '' } = {}) {
    if (!TIPOS_MODELO_EXAME[tipo]) return { erro: 'Tipo de modelo inválido.' };
    const nome = String(name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME);
    if (!nome) return { erro: 'Dê um nome ao modelo.' };
    const lista = [];
    const vistos = new Set();
    for (const it of (Array.isArray(itens) ? itens : []).slice(0, MAX_ITENS)) {
        const limpo = limparItem(it);
        if (!limpo.name && !limpo.tuss && !limpo.bodyPart) continue;
        const k = chaveItem(limpo);
        if (vistos.has(k)) continue;
        vistos.add(k); lista.push(limpo);
    }
    if (!lista.length) return { erro: 'Selecione pelo menos um exame antes de salvar o modelo.' };
    return {
        modelo: {
            tipo, name: nome, itens: lista,
            cid: String(cid || '').slice(0, 200), justification: String(justification || '').slice(0, MAX_TEXTO), obs: String(obs || '').slice(0, MAX_TEXTO),
        },
    };
}

/** Soma os itens do modelo aos que já estão no pedido, sem repetir. Devolve `{ lista, adicionados, repetidos }`. */
export function juntarItens(existentes = [], novos = []) {
    const lista = [...existentes];
    const vistos = new Set(existentes.map(chaveItem));
    let adicionados = 0, repetidos = 0;
    for (const it of novos) {
        const k = chaveItem(it);
        if (vistos.has(k)) { repetidos++; continue; }
        vistos.add(k); lista.push({ ...it }); adicionados++;
    }
    return { lista, adicionados, repetidos };
}

/** Modelos do tipo pedido, filtrados por trecho do nome ou de um exame, em ordem alfabética. */
export function filtrarModelos(lista = [], tipo, busca = '') {
    const q = semAcento(busca).trim();
    return lista
        .filter((m) => m && m.tipo === tipo)
        .filter((m) => !q || semAcento(m.name).includes(q) || (m.itens || []).some((i) => semAcento(i.name || i.bodyPart).includes(q)))
        .sort((a, b) => semAcento(a.name).localeCompare(semAcento(b.name)));
}

/** Resumo curto para a lista: "3 exames: Hemograma, Glicose, TSH…". */
export function resumoModelo(m = {}) {
    const itens = m.itens || [];
    const nomes = itens.slice(0, 3).map((i) => i.name || [i.modality, i.bodyPart].filter(Boolean).join(' ')).filter(Boolean);
    return `${itens.length} exame${itens.length === 1 ? '' : 's'}${nomes.length ? ': ' + nomes.join(', ') + (itens.length > 3 ? '…' : '') : ''}`;
}
