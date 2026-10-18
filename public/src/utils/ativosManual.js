// Regras da edição manual de ativos (regexmed.ativos). Sem DOM nem Firebase, para poder testar.
// O formato é o mesmo que o Sync grava (functions/ativos.js): { nome, sal, forma_salina, hidratacao, tipo, ion?, valencia?, massa_molar? }.

export const TIPOS_ATIVO = ['ativo', 'eletrolito', 'biologico'];
export const IONS_ELETROLITO = ['Na', 'K', 'Ca', 'Mg'];

/** mEq por grama do composto (valência × 1000 / massa molar); null se faltar dado. Mesma conta de functions/ativos.js. */
export function mEqPorGrama(item) {
    return item && item.massa_molar && item.valencia ? Math.round((item.valencia * 1000 / item.massa_molar) * 100) / 100 : null;
}

export function linhaVazia() {
    return { nome: '', sal: '', hidratacao: '', tipo: 'ativo', ion: '', valencia: '', massa_molar: '' };
}

/** Linhas do formulário a partir do que está gravado no perfil (null vira texto vazio). */
export function linhasDoPerfil(ativos) {
    return (Array.isArray(ativos) ? ativos : []).map((a) => ({
        nome: a.nome ?? '', sal: a.sal ?? '', hidratacao: a.hidratacao ?? '', tipo: a.tipo || 'ativo',
        ion: a.ion ?? '', valencia: a.valencia ?? '', massa_molar: a.massa_molar ?? '',
    }));
}

const num = (v) => {
    const n = Number(String(v ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
};

/**
 * Valida as linhas e monta a lista a gravar.
 * @returns {{ok:boolean, erros:string[], ativos:object[]}}
 */
export function montarAtivos(linhas) {
    const erros = [];
    const ativos = [];
    (linhas || []).forEach((l, i) => {
        const nome = String(l.nome ?? '').trim();
        const sal = String(l.sal ?? '').trim();
        const hidratacao = String(l.hidratacao ?? '').trim();
        const tipo = TIPOS_ATIVO.includes(l.tipo) ? l.tipo : 'ativo';
        const tudoVazio = !nome && !sal && !hidratacao && !String(l.ion ?? '').trim() && !String(l.massa_molar ?? '').trim();
        if (tudoVazio) return; // linha em branco é ignorada
        const rotulo = `Linha ${i + 1}`;
        if (!nome) { erros.push(`${rotulo}: falta o nome do ativo.`); return; }
        const item = { nome, sal: sal || null, forma_salina: [nome, sal].filter(Boolean).join(' '), hidratacao: hidratacao || null, tipo };
        if (tipo === 'eletrolito') {
            const ion = String(l.ion ?? '').trim();
            const valencia = num(l.valencia);
            const massa = num(l.massa_molar);
            if (!IONS_ELETROLITO.includes(ion)) erros.push(`${rotulo}: escolha o íon (Na, K, Ca ou Mg).`);
            else if (!(Number.isInteger(valencia) && valencia >= 1 && valencia <= 4)) erros.push(`${rotulo}: a valência deve ser um número de 1 a 4.`);
            else if (!(massa > 0)) erros.push(`${rotulo}: informe a massa molar (g/mol), maior que zero.`);
            else {
                Object.assign(item, { ion, valencia, massa_molar: massa });
                const ions = ionsDoEletrolito(item);
                if (ions) item.ions = ions;
            }
        }
        ativos.push(item);
    });
    if (!ativos.length && !erros.length) erros.push('Informe pelo menos um ativo.');
    return { ok: erros.length === 0, erros, ativos };
}

const ANIONS = {
    cloreto: 'Cl', bicarbonato: 'HCO3', acetato: 'acetato', lactato: 'lactato', gluconato: 'gluconato', gliconato: 'gluconato',
    sulfato: 'SO4', carbonato: 'CO3', citrato: 'citrato', iodeto: 'I',
    hidroxido: 'OH', oxido: 'O', glicerofosfato: 'glicerofosfato',
};

/** Ânion de um eletrólito, lido da 1ª palavra do composto ("Cloreto de Sódio" → "Cl"); null se não houver. */
export function anionDoComposto(nome) {
    const k = String(nome ?? '').trim().split(/\s+/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return ANIONS[k] || null;
}

/** Cátion e ânion separados, como o Sync grava (functions/ativos.js); null se faltar dado. */
export function ionsDoEletrolito(item) {
    const mEq = mEqPorGrama(item);
    const anion = anionDoComposto(item.nome);
    if (mEq === null || !anion) return null;
    return [{ simbolo: item.ion, carga: item.valencia, mEq_por_g: mEq }, { simbolo: anion, carga: -item.valencia, mEq_por_g: mEq }];
}
