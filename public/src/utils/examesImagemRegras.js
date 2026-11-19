// Regras do pedido de exame de imagem do médico (só avisam ou ajustam o que o médico acabou de marcar; nunca bloqueiam).
import { listaAlergias } from './alergias.js';
import { normalizeText } from './medFuzzy.js';

const RE_GRUPO = /^(.+?)\s*-\s*(\d+)\s+incid[eê]ncias?$/i;

/** Catálogo → grupos de RX que existem por número de incidências: "tórax" → [{ n:1, entrada }, { n:2, entrada }...]. */
export function gruposDeIncidencias(catalogo = []) {
    const grupos = new Map();
    for (const e of catalogo) {
        const m = String(e[1] || '').replace(/^RX\s*-\s*/i, '').match(RE_GRUPO);
        if (!m || e[4] !== 'RX') continue;
        const chave = normalizeText(m[1]);
        if (!grupos.has(chave)) grupos.set(chave, []);
        grupos.get(chave).push({ n: Number(m[2]), entrada: e });
    }
    for (const lista of grupos.values()) lista.sort((a, b) => a.n - b.n);
    return grupos;
}

/**
 * O código TUSS de RX depende do número de incidências (ex.: tórax 1, 2, 3 ou 4). Se o exame é de um desses grupos e o médico marcou
 * incidências, o código passa a ser o do mesmo número, quando existe. Sem código para esse número: mantém o atual e devolve um aviso.
 * Devolve { exame, trocou, aviso }; `exame` é uma cópia (o original não muda).
 */
export function ajustarCodigoPorIncidencias(exame, grupos) {
    const ex = { ...exame };
    const marcadas = (ex.incidences || []).length;
    const m = String(ex.bodyPart || '').match(RE_GRUPO);
    if (ex.modality !== 'RX' || !ex.tuss || !m || !marcadas) return { exame: ex, trocou: false, aviso: '' };
    const lista = grupos.get(normalizeText(m[1])) || [];
    if (!lista.length) return { exame: ex, trocou: false, aviso: '' };
    const atual = Number(m[2]);
    const alvo = lista.find(x => x.n === marcadas);
    if (!alvo) {
        return { exame: ex, trocou: false, aviso: `Não há código para ${marcadas} incidências nesta região (existem: ${lista.map(x => x.n).join(', ')}). Mantido o de ${atual}.` };
    }
    if (alvo.n === atual) return { exame: ex, trocou: false, aviso: '' };
    const [tuss, nome, sus, susNome] = alvo.entrada;
    ex.tuss = tuss; ex.sus = sus; ex.susNome = susNome;
    ex.bodyPart = String(nome).replace(/^(RX|US|TC|RM)\s*-\s*/, '');
    return { exame: ex, trocou: true, aviso: '' };
}

/**
 * Aviso quando o exame tem contraste e o paciente tem alergia a contraste/iodo/gadolínio no cadastro. Só avisa; texto vazio = sem aviso.
 * Frutos do mar NÃO contam (não aumentam o risco de reação ao contraste iodado).
 */
export function alertaContraste(textoAlergias, exame = {}) {
    if (!exame.contrast || exame.contrast === 'sem') return '';
    const alergias = listaAlergias(textoAlergias).map(normalizeText);
    if (!alergias.length) return '';
    const tipo = normalizeText(exame.contrastType || '');
    const tipoIodado = tipo.includes('iodado'), tipoGado = tipo.includes('gadolinio');
    for (const a of alergias) {
        const iodo = /iod/.test(a), gado = /gadolin/.test(a), generico = /contraste/.test(a) && !iodo && !gado;
        if (!iodo && !gado && !generico) continue;
        const nome = iodo ? 'iodo/contraste iodado' : gado ? 'gadolínio' : 'contraste';
        if (generico) return `⚠ Alergia a contraste no cadastro: confira antes de pedir contraste.`;
        if ((iodo && (tipoIodado || !tipo)) || (gado && (tipoGado || !tipo))) return `⚠ Alergia a ${nome} no cadastro${tipo ? '' : ' e o tipo de contraste não foi escolhido'}: confira antes de pedir contraste.`;
    }
    return '';
}

/** Linhas extras do pedido de imagem para histórico e "Copiar texto". */
export function extrasDoPedido(pedido = {}) {
    const linhas = [];
    if (pedido.urgencia === 'urgente') linhas.push('URGENTE');
    if (pedido.observacaoGeral) linhas.push(`Observação: ${pedido.observacaoGeral}`);
    return linhas;
}
