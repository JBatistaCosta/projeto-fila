// Ativo principal de uma substância do catálogo ("Cloridrato de Metformina" → "Metformina").
// SOMENTE leitura/derivação: não altera o nome. A lista de prefixos de sal abaixo deve ser revisada por quem
// responde pelo catálogo (ver docs/ativo-principal.md). Funções puras, sem dependências.

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Separador de associações no nome do sistema ("A – B"); aceita também "+" e ";" por segurança.
const SEPARADOR_ASSOCIACAO = /\s+[–—-]\s+|\s*\+\s*|\s*;\s*/;

// Ânions e ésteres que aparecem na frente: "Cloridrato de X", "Valerato de X" (chaves sem acento).
export const PREFIXOS_SAL = new Set([
    'cloridrato', 'dicloridrato', 'tricloridrato', 'hidrocloreto', 'bromidrato', 'iodidrato',
    'sulfato', 'bissulfato', 'hemissulfato', 'fosfato', 'difosfato', 'cloreto', 'brometo', 'iodeto', 'fluoreto',
    'citrato', 'maleato', 'mesilato', 'metanossulfonato', 'besilato', 'tosilato', 'esilato', 'tartarato', 'bitartarato',
    'succinato', 'fumarato', 'hemifumarato', 'nitrato', 'lactato', 'gluconato', 'glicerofosfato', 'carbonato', 'bicarbonato',
    'oxalato', 'benzoato', 'salicilato', 'acetato', 'diacetato', 'trifluoroacetato', 'propionato', 'dipropionato', 'butirato',
    'valerato', 'enantato', 'cipionato', 'decanoato', 'undecilato', 'palmitato', 'estearato', 'furoato', 'pamoato',
    'aspartato', 'glutamato', 'hidrogenossulfato', 'xinafoato', 'napsilato', 'edisilato', 'estolato', 'etilsuccinato',
    'laurilsulfato', 'oleato', 'hidroxido', 'oxido', 'peroxido', 'nicotinato', 'ascorbato', 'adipato', 'malato',
    'formiato', 'caprilato', 'hexanoato', 'acexamato', 'embonato', 'mandelato', 'metilsulfato', 'sulfonato',
]);

// Contra-íons: "Alendronato de Sódio" (a base vem antes do "de" e o contra-íon sai).
export const CONTRAIONS = new Set([
    'sodio', 'potassio', 'calcio', 'magnesio', 'zinco', 'litio', 'amonio', 'meglumina', 'trometamol', 'etanolamina',
    'dietilamina', 'lisina', 'arginina', 'bario', 'aluminio', 'ferro', 'cobre', 'prata', 'bismuto', 'estroncio',
]);

// Adjetivos de sal no fim: "Losartana Potássica", "Diclofenaco Sódico".
const ADJETIVOS_SAL = new Set([
    'sodico', 'sodica', 'potassico', 'potassica', 'calcico', 'calcica', 'magnesico', 'magnesica', 'ferroso', 'ferrico',
    'zincico', 'litico', 'amonico', 'meglumina',
]);

// Termos de hidratação/forma física que não fazem parte do ativo.
const HIDRATACAO = /^(?:(?:mono|di|tri|tetra|penta|hexa|hepta|hemi|sesqui)-?)?h?idratad[oa]s?$|^anidr[oa]s?$/;

// Sem ativo químico simples: vacinas, extratos, hemoderivados, óleos etc. (chaves sem acento).
const BIOLOGICO = /\b(vacina|virus|vírus|polissacarideo|polissacarídeo|antigeno|antígeno|toxina|toxoide|extrato|imunoglobulina|soro|antiveneno|fator|plasma|albumina|hemoderivado|bacteria|bactéria|cepa|alergeno|alérgeno|polen|ácaro|acaro|pele|tecido|celulas|células|lisado|oleo|óleo|essencia|essência|tintura|cultura|lactobacilo|bacillus|saccharomyces|enzima)\b/i;

const RESSALVA_SO = new Set(['de', 'da', 'do', 'das', 'dos']);

function palavras(t) { return String(t ?? '').trim().split(/\s+/).filter(Boolean); }

/**
 * Resolve UMA parte (sem associação).
 * @returns {{ativo:string|null, regra:string, confianca:'alta'|'media'|'revisar'|'sem_ativo'}}
 */
export function ativoDaParte(parte, { conhecidos = null } = {}) {
    const original = String(parte ?? '').trim();
    if (!original) return { ativo: null, regra: 'vazio', confianca: 'revisar' };
    if (BIOLOGICO.test(original) || BIOLOGICO.test(semAcento(original))) {
        return { ativo: null, regra: 'biologico_ou_extrato', confianca: 'sem_ativo' };
    }
    if (/[()\d/]/.test(original)) return { ativo: original, regra: 'tem_numero_ou_simbolo', confianca: 'revisar' };

    let ws = palavras(original);
    const regras = [];

    // 1) hidratação (qualquer posição)
    const semHidr = ws.filter((w) => !HIDRATACAO.test(semAcento(w)));
    if (semHidr.length !== ws.length) { ws = semHidr; regras.push('hidratacao'); }

    // 2) sal na frente: "Prefixo de Base"
    const k0 = semAcento(ws[0]);
    if (ws.length >= 3 && PREFIXOS_SAL.has(k0) && RESSALVA_SO.has(semAcento(ws[1]))) {
        const resto = ws.slice(2);
        if (resto.length === 1 && CONTRAIONS.has(semAcento(resto[0]))) {
            // "Cloreto de Sódio", "Bicarbonato de Sódio": o composto inteiro é o ativo (eletrólito/mineral)
            return fecha(ws.join(' '), [...regras, 'composto_mineral'], conhecidos, true);
        }
        ws = resto; regras.push('sal_na_frente');
    } else if (ws.length >= 2 && PREFIXOS_SAL.has(k0) && !RESSALVA_SO.has(semAcento(ws[1]))) {
        // "Sulfato Ferroso" e afins: prefixo sem "de"
        return { ativo: ws.join(' '), regra: [...regras, 'prefixo_sem_de'].join('+'), confianca: 'revisar' };
    }

    // 3) base seguida de contra-íon: "Alendronato de Sódio"
    if (ws.length >= 3 && RESSALVA_SO.has(semAcento(ws[ws.length - 2])) && CONTRAIONS.has(semAcento(ws[ws.length - 1]))) {
        ws = ws.slice(0, -2); regras.push('base_de_contraion');
    }

    // 4) adjetivo/ânion no fim: "Losartana Potássica", "Clorpromazina Cloridrato"
    if (ws.length >= 2) {
        const kf = semAcento(ws[ws.length - 1]);
        if (ADJETIVOS_SAL.has(kf) || PREFIXOS_SAL.has(kf)) { ws = ws.slice(0, -1); regras.push('adjetivo_no_fim'); }
    }

    if (!ws.length) return { ativo: original, regra: 'ficou_vazio', confianca: 'revisar' };
    return fecha(ws.join(' '), regras, conhecidos, false);
}

function fecha(ativo, regras, conhecidos, mineral) {
    const regra = regras.length ? regras.join('+') : 'ja_e_o_ativo';
    const palavrasAtivo = palavras(ativo).length;
    const conhecido = conhecidos ? conhecidos.has(semAcento(ativo)) : null;
    let confianca;
    if (conhecido === true) confianca = 'alta';
    else if (!regras.length && palavrasAtivo <= 3) confianca = 'alta';        // nome puro: nada foi mexido
    else if (palavrasAtivo <= 2) confianca = conhecido === false ? 'media' : 'alta';
    else confianca = 'revisar';
    if (mineral && confianca === 'alta' && conhecido !== true) confianca = 'media';
    return { ativo, regra, confianca };
}

/**
 * Resolve um nome inteiro (pode ser associação "A – B").
 * @returns {{ativos:string[], regra:string, confianca:string, partes:object[]}}
 *   confianca: 'alta' | 'media' | 'revisar' | 'sem_ativo' (a pior das partes; sem_ativo se nenhuma tem ativo)
 */
export function ativoPrincipal(nome, opts = {}) {
    const partes = String(nome ?? '').split(SEPARADOR_ASSOCIACAO).map((p) => p.trim()).filter(Boolean).map((p) => ativoDaParte(p, opts));
    if (!partes.length) return { ativos: [], regra: 'vazio', confianca: 'revisar', partes };
    const ativos = partes.map((p) => p.ativo).filter(Boolean);
    const ordem = ['alta', 'media', 'revisar'];
    let confianca;
    if (!ativos.length) confianca = 'sem_ativo';
    else {
        confianca = 'alta';
        for (const p of partes) {
            const c = p.confianca === 'sem_ativo' ? 'revisar' : p.confianca;
            if (ordem.indexOf(c) > ordem.indexOf(confianca)) confianca = c;
        }
    }
    const regra = [...new Set(partes.map((p) => p.regra))].join(' | ');
    return { ativos, regra: partes.length > 1 ? `associacao: ${regra}` : regra, confianca, partes };
}
