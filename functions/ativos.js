'use strict';
/**
 * Ativos de uma medicação ("Cloridrato de Metformina – Glibenclamida" → Metformina (cloridrato) + Glibenclamida).
 * Só DERIVA a partir do nome do sistema (regexmed.name); não altera nome nenhum.
 * Parte das regras do PR #107 (simulação do ativo principal) e acrescenta o SAL guardado ao lado do ativo e, para
 * eletrólitos, íon + valência + massa molar (para converter gramas em mEq).
 * As tabelas abaixo são a lista editável: prefixos de sal, contra-íons, adjetivos e eletrólitos.
 */

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const palavras = (t) => String(t ?? '').trim().split(/\s+/).filter(Boolean);

/** Separador de associações no nome do sistema ("A – B"); aceita também "+" e ";" por segurança. */
const SEPARADOR_ASSOCIACAO = /\s+[–—-]\s+|\s*\+\s*|\s*;\s*/;

/** Ânions e ésteres na frente: "Cloridrato de X", "Valerato de X" (chaves sem acento). */
const PREFIXOS_SAL = new Set([
    'cloridrato', 'dicloridrato', 'tricloridrato', 'hidrocloreto', 'bromidrato', 'iodidrato',
    'sulfato', 'bissulfato', 'hemissulfato', 'fosfato', 'difosfato', 'cloreto', 'brometo', 'iodeto', 'fluoreto',
    'citrato', 'maleato', 'mesilato', 'metanossulfonato', 'besilato', 'tosilato', 'esilato', 'tartarato', 'bitartarato',
    'hemitartarato', 'succinato', 'fumarato', 'hemifumarato', 'nitrato', 'lactato', 'gluconato', 'gliconato', 'glicerofosfato',
    'carbonato', 'bicarbonato', 'oxalato', 'benzoato', 'salicilato', 'acetato', 'diacetato', 'trifluoroacetato',
    'propionato', 'dipropionato', 'butirato', 'valerato', 'enantato', 'cipionato', 'decanoato', 'undecilato',
    'palmitato', 'estearato', 'furoato', 'pamoato', 'aspartato', 'glutamato', 'hidrogenossulfato', 'xinafoato',
    'napsilato', 'edisilato', 'estolato', 'etilsuccinato', 'laurilsulfato', 'oleato', 'hidroxido', 'oxido', 'peroxido',
    'nicotinato', 'ascorbato', 'adipato', 'malato', 'formiato', 'caprilato', 'hexanoato', 'acexamato', 'embonato',
    'mandelato', 'metilsulfato', 'sulfonato', 'pantotenato', 'butilbrometo', 'metilbrometo', 'mononitrato',
    'picossulfato', 'glicinato', 'lisinato', 'mucato', 'hidrobrometo', 'etexilato', 'sacarato', 'monofosfato', 'butilbrometo',
]);

/** Contra-íons: "Alendronato de Sódio" (a base vem antes do "de" e o contra-íon sai). */
const CONTRAIONS = new Set([
    'sodio', 'potassio', 'calcio', 'magnesio', 'zinco', 'litio', 'amonio', 'meglumina', 'trometamol', 'etanolamina',
    'dietilamina', 'lisina', 'arginina', 'bario', 'aluminio', 'ferro', 'cobre', 'prata', 'bismuto', 'estroncio',
]);

/** Adjetivos de sal no fim: "Losartana Potássica", "Diclofenaco Sódico". */
const ADJETIVOS_SAL = new Set([
    'sodico', 'sodica', 'potassico', 'potassica', 'calcico', 'calcica', 'magnesico', 'magnesica', 'ferroso', 'ferrico',
    'zincico', 'litico', 'amonico', 'meglumina', 'dissodico', 'dissodica', 'dipotassico', 'dipotassica', 'dicalcico', 'dicalcica',
]);

/** Ânions que, com um íon metálico, formam um eletrólito/mineral ("Cloreto de Sódio"); os demais ("Picossulfato de Sódio") são fármaco + contra-íon. */
const ANIONS_MINERAIS = new Set([
    'cloreto', 'bicarbonato', 'carbonato', 'sulfato', 'fosfato', 'acetato', 'lactato', 'gluconato', 'gliconato', 'citrato',
    'brometo', 'iodeto', 'fluoreto', 'nitrato', 'glicerofosfato', 'hidroxido', 'oxido', 'peroxido',
]);

/** Íons que contam como eletrólito para mEq (lítio, bário, alumínio, zinco etc. são fármacos/minerais, não eletrólitos de reposição). */
const IONS_ELETROLITO = new Set(['sodio', 'potassio', 'calcio', 'magnesio']);

/** Hidratação: mono=1 … hemi=0,5 moléculas de água (para a massa molar). */
const AGUA = { mono: 1, di: 2, tri: 3, tetra: 4, penta: 5, hexa: 6, hepta: 7, octa: 8, hemi: 0.5, sesqui: 1.5 };
const HIDRATACAO = /^(?:(mono|di|tri|tetra|penta|hexa|hepta|octa|hemi|sesqui)-?)?h?idratad[oa]s?$|^anidr[oa]s?$/;
const MASSA_AGUA = 18.015;
/** Água como veículo ("Água para Injeção Qsp"): não é ativo. */
const AGUA_VEICULO = /^agua (?:esteril |purificada |destilada |bidestilada )?(?:para|p\/|esteril|purificada)/;
/** Forma farmacotécnica que não faz parte do nome do ativo: "Salbutamol Micronizado". */
const FORMA_FISICA = /^(?:micronizad|dessecad)[oa]s?$/;
/** O catálogo escreve "Gliconato" em vez de "Gluconato": a tabela de eletrólitos usa a grafia correta. */
const chaveEletrolito = (composto) => semAcento(composto).replace(/^gliconato/, 'gluconato');

/** Sem ativo químico simples: vacinas, extratos, hemoderivados, óleos etc. */
const BIOLOGICO = /\b(vacina|virus|vírus|polissacarideo|polissacarídeo|antigeno|antígeno|toxina|toxoide|extrato|imunoglobulina|soro|antiveneno|fator|plasma|albumina|hemoderivado|bacteria|bactéria|cepa|alergeno|alérgeno|polen|ácaro|acaro|pele|tecido|celulas|células|lisado|oleo|óleo|essencia|essência|tintura|cultura|lactobacilo|bacillus|saccharomyces|enzima)\b/i;

/**
 * Eletrólitos: composto inteiro (sem hidratação, sem acento, minúsculas) → íon, valência e massa molar ANIDRA (g/mol).
 * `hidratado_padrao`: nº de águas assumido quando o nome não diz nada (só quando a forma comercial é inequívoca);
 * sem ele e sem hidratação no nome, a massa molar fica em branco e o item vai para revisão (evita mEq errado).
 * Massas molares conferidas por soma de massas atômicas; revisar antes de usar em cálculo.
 */
const ELETROLITOS = {
    'cloreto de sodio':     { ion: 'Na', valencia: 1, massa_molar: 58.44, hidratado_padrao: 0 },
    'carbonato de sodio':   { ion: 'Na', valencia: 2, massa_molar: 105.99, hidratado_padrao: 0 },
    'iodeto de potassio':   { ion: 'K',  valencia: 1, massa_molar: 166.0, hidratado_padrao: 0 },
    'cloreto de potassio':  { ion: 'K',  valencia: 1, massa_molar: 74.55, hidratado_padrao: 0 },
    'bicarbonato de sodio': { ion: 'Na', valencia: 1, massa_molar: 84.01, hidratado_padrao: 0 },
    'acetato de sodio':     { ion: 'Na', valencia: 1, massa_molar: 82.03, hidratado_padrao: 0 },   // rótulo 2 mEq/mL = 164 mg/mL anidro
    'acetato de potassio':  { ion: 'K',  valencia: 1, massa_molar: 98.14, hidratado_padrao: 0 },
    'lactato de sodio':     { ion: 'Na', valencia: 1, massa_molar: 112.06, hidratado_padrao: 0 },
    'carbonato de calcio':  { ion: 'Ca', valencia: 2, massa_molar: 100.09, hidratado_padrao: 0 },
    'cloreto de calcio':    { ion: 'Ca', valencia: 2, massa_molar: 110.98, hidratado_padrao: 2 },  // ampola 10% = dihidratado
    'gluconato de calcio':  { ion: 'Ca', valencia: 2, massa_molar: 430.37, hidratado_padrao: 0 },  // rótulo 100 mg/mL = 0,465 mEq/mL (base anidra)
    'sulfato de magnesio':  { ion: 'Mg', valencia: 2, massa_molar: 120.37, hidratado_padrao: 7 },  // ampola 50% = heptaidratado
    'cloreto de magnesio':  { ion: 'Mg', valencia: 2, massa_molar: 95.21, hidratado_padrao: 6 },
    'citrato de sodio':     { ion: 'Na', valencia: 3, massa_molar: 258.07, hidratado_padrao: 2 },
    'citrato de potassio':  { ion: 'K',  valencia: 3, massa_molar: 306.39, hidratado_padrao: 1 },
    'hidroxido de sodio':   { ion: 'Na', valencia: 1, massa_molar: 40.0, hidratado_padrao: 0 },
    'hidroxido de potassio': { ion: 'K', valencia: 1, massa_molar: 56.11, hidratado_padrao: 0 },
    'hidroxido de magnesio': { ion: 'Mg', valencia: 2, massa_molar: 58.32, hidratado_padrao: 0 },
    'oxido de magnesio':    { ion: 'Mg', valencia: 2, massa_molar: 40.3, hidratado_padrao: 0 },
    'gluconato de sodio':   { ion: 'Na', valencia: 1, massa_molar: 218.14, hidratado_padrao: 0 },
    // sem hidratado_padrao: a forma comercial varia; só calcula mEq se o nome disser a hidratação
    'acetato de magnesio':  { ion: 'Mg', valencia: 2, massa_molar: 142.39 },
    'glicerofosfato de sodio': { ion: 'Na', valencia: 2, massa_molar: 216.04 },
};

/** mEq por grama do composto (valência × 1000 / massa molar); null se faltar dado. */
function mEqPorGrama(item) {
    return item && item.massa_molar && item.valencia ? Math.round((item.valencia * 1000 / item.massa_molar) * 100) / 100 : null;
}

/** Ânion do eletrólito pela 1ª palavra do composto (já sem acento); a carga do ânion é a valência total do composto. */
const ANIONS = {
    cloreto: 'Cl', bicarbonato: 'HCO3', acetato: 'acetato', lactato: 'lactato', gluconato: 'gluconato',
    sulfato: 'SO4', carbonato: 'CO3', citrato: 'citrato', iodeto: 'I',
    hidroxido: 'OH', oxido: 'O', glicerofosfato: 'glicerofosfato',
};

/** Cátion e ânion separados, cada um com seus mEq por grama do composto (cargas se equilibram, então os dois valem o mesmo). */
function ionsDoEletrolito(composto, item) {
    const mEq = mEqPorGrama(item);
    const anion = ANIONS[chaveEletrolito(composto).split(' ')[0]];
    if (mEq === null || !anion) return null;
    return [{ simbolo: item.ion, carga: item.valencia, mEq_por_g: mEq }, { simbolo: anion, carga: -item.valencia, mEq_por_g: mEq }];
}

function fecha(nome, regras, conhecidos) {
    const regra = regras.length ? regras.join('+') : 'ja_e_o_ativo';
    const n = palavras(nome).length;
    const conhecido = conhecidos ? conhecidos.has(semAcento(nome)) : null;
    let confianca;
    if (conhecido === true) confianca = 'alta';
    else if (!regras.length && n <= 3) confianca = 'alta';
    else if (n <= 2) confianca = conhecido === false ? 'media' : 'alta';
    else confianca = 'revisar';
    return { regra, confianca };
}

/**
 * Resolve UMA parte (sem associação).
 * @returns {{nome:string|null, sal:string|null, forma_salina:string, hidratacao:string|null, tipo:string,
 *   ion?:string, valencia?:number, massa_molar?:number|null, regra:string, confianca:string}}
 */
function ativoDaParte(parte, { conhecidos = null } = {}) {
    // "(port. 344/98 Lista C 1)" é aviso regulatório, não faz parte do nome do ativo; as demais grafias abaixo só padronizam o texto
    const original = String(parte ?? '').replace(/\s*\(port\.[^)]*\)/gi, '')
        .replace(/^Butil\s+Brometo\b/i, 'Butilbrometo')
        .replace(/\s+2\s*h2o\b/i, ' Dihidratado')
        .replace(/Flavon[óo]ides Expressos em Hesperidina/i, 'Hesperidina')
        .trim();
    const base = { nome: null, sal: null, forma_salina: original, hidratacao: null, tipo: 'ativo' };
    if (!original) return { ...base, regra: 'vazio', confianca: 'revisar' };
    if (BIOLOGICO.test(original) || BIOLOGICO.test(semAcento(original))) {
        return { ...base, tipo: 'biologico', regra: 'biologico_ou_extrato', confianca: 'sem_ativo' };
    }
    if (AGUA_VEICULO.test(semAcento(original).replace(/\s+/g, ' '))) {
        return { ...base, tipo: 'veiculo', regra: 'veiculo_agua', confianca: 'sem_ativo' };
    }
    if (/[()\d/]/.test(original)) return { ...base, nome: original, regra: 'tem_numero_ou_simbolo', confianca: 'revisar' };

    let ws = palavras(original);
    const regras = [];
    let sal = null;
    let hidratacao = null;

    // 1) hidratação (qualquer posição)
    const semHidr = ws.filter((w) => !HIDRATACAO.test(semAcento(w)));
    if (semHidr.length !== ws.length) {
        hidratacao = ws.find((w) => HIDRATACAO.test(semAcento(w)));
        ws = semHidr;
        regras.push('hidratacao');
    }

    const semForma = ws.filter((w) => !FORMA_FISICA.test(semAcento(w)));
    if (semForma.length !== ws.length) {
        ws = semForma;
        regras.push('forma_fisica');
    }

    // 1c) ferro: "Sulfato Ferroso", "Glicinato Férrico", "Sacarato de Hidróxido Férrico" → Ferro [Sulfato]
    if (ws.length >= 2 && PREFIXOS_SAL.has(semAcento(ws[0])) && ['ferroso', 'ferrico'].includes(semAcento(ws[ws.length - 1]))) {
        return { ...base, nome: 'Ferro', sal: ws.slice(0, -1).join(' '), hidratacao, regra: [...regras, 'sal_de_ferro'].join('+'), confianca: 'media' };
    }

    // 1d) sal com adjetivo na frente: "Fosfato Dissódico de Dexametasona", "Maleato Ácido de Timolol" → Dexametasona [Fosfato Dissódico]
    if (ws.length >= 4 && PREFIXOS_SAL.has(semAcento(ws[0])) && (ADJETIVOS_SAL.has(semAcento(ws[1])) || ['acido', 'acida'].includes(semAcento(ws[1])))
        && ['de', 'da', 'do'].includes(semAcento(ws[2]))) {
        sal = `${ws[0]} ${ws[1]}`;
        ws = ws.slice(3);
        regras.push('sal_composto_na_frente');
        const nomeComposto = ws.join(' ');
        const { regra, confianca } = fecha(nomeComposto, regras, conhecidos);
        return { ...base, nome: nomeComposto, sal, hidratacao, regra, confianca };
    }

    // 2) sal na frente: "Prefixo de Base"
    const k0 = semAcento(ws[0]);
    if (ws.length >= 3 && PREFIXOS_SAL.has(k0) && ['de', 'da', 'do'].includes(semAcento(ws[1]))) {
        const resto = ws.slice(2);
        const composto = semAcento(ws.join(' '));
        const soContraion = resto.length === 1 && CONTRAIONS.has(semAcento(resto[0]));
        const ehEletrolito = soContraion && IONS_ELETROLITO.has(semAcento(resto[0]));
        if (ELETROLITOS[chaveEletrolito(composto)] || (ehEletrolito && ANIONS_MINERAIS.has(k0))) {
            return eletrolito(original, ws.join(' '), hidratacao, [...regras, 'composto_mineral'], conhecidos);
        }
        if (soContraion && ANIONS_MINERAIS.has(k0)) {
            // "Carbonato de Lítio", "Sulfato de Bário", "Hidróxido de Alumínio": o composto inteiro é o ativo, sem mEq
            return { ...base, nome: ws.join(' '), hidratacao, regra: [...regras, 'composto_inorganico'].join('+'), confianca: 'media' };
        }
        if (soContraion) {
            // "Picossulfato de Sódio": o fármaco é a palavra da frente e o contra-íon é o sal
            return { ...base, nome: ws[0], sal: resto[0], hidratacao, regra: [...regras, 'base_de_contraion'].join('+'), confianca: 'media' };
        }
        sal = ws[0];
        ws = resto;
        // "Mesilato de Etexilato de Dabigatrana": dois sais/ésteres em sequência
        if (ws.length >= 3 && PREFIXOS_SAL.has(semAcento(ws[0])) && ['de', 'da', 'do'].includes(semAcento(ws[1]))) {
            sal = `${sal} de ${ws[0]}`;
            ws = ws.slice(2);
        }
        regras.push('sal_na_frente');
    } else if (ws.length >= 2 && PREFIXOS_SAL.has(k0) && !['de', 'da', 'do'].includes(semAcento(ws[1]))) {
        // "Sulfato Ferroso" e afins: prefixo sem "de"
        return { ...base, nome: ws.join(' '), hidratacao, regra: [...regras, 'prefixo_sem_de'].join('+'), confianca: 'revisar' };
    }

    // 3) base seguida de contra-íon: "Alendronato de Sódio"
    if (ws.length >= 3 && ['de', 'da', 'do'].includes(semAcento(ws[ws.length - 2])) && CONTRAIONS.has(semAcento(ws[ws.length - 1]))) {
        sal = ws[ws.length - 1];
        ws = ws.slice(0, -2);
        regras.push('base_de_contraion');
    }

    // 4) adjetivo/ânion no fim: "Losartana Potássica", "Clorpromazina Cloridrato"
    if (ws.length >= 2) {
        const kf = semAcento(ws[ws.length - 1]);
        if (ADJETIVOS_SAL.has(kf) || PREFIXOS_SAL.has(kf)) {
            sal = sal && regras.includes('sal_na_frente') && !regras.includes('base_de_contraion') ? `${sal} ${ws[ws.length - 1]}` : ws[ws.length - 1];
            ws = ws.slice(0, -1);
            regras.push('adjetivo_no_fim');
        }
    }

    if (!ws.length) return { ...base, nome: original, regra: 'ficou_vazio', confianca: 'revisar' };
    const nome = ws.join(' ');
    const { regra, confianca } = fecha(nome, regras, conhecidos);
    return { ...base, nome, sal, hidratacao, regra, confianca };
}

/** Eletrólito: o composto inteiro é o ativo; guarda íon, valência e massa molar (com a água, se o nome disser). */
function eletrolito(original, composto, hidratacao, regras, conhecidos) {
    const t = ELETROLITOS[chaveEletrolito(composto)];
    const item = { nome: composto, sal: null, forma_salina: original, hidratacao: hidratacao || null, tipo: 'eletrolito' };
    if (!t) {
        // composto mineral conhecido, mas sem massa molar na tabela: o ativo está certo, só não calcula mEq
        return { ...item, regra: regras.join('+'), confianca: 'media' };
    }
    let aguas = null;
    if (hidratacao) {
        const m = HIDRATACAO.exec(semAcento(hidratacao));
        aguas = /anidr/.test(semAcento(hidratacao)) ? 0 : m && m[1] ? AGUA[m[1]] : null;
    } else if (t.hidratado_padrao !== undefined) {
        aguas = t.hidratado_padrao;
    }
    const massa = aguas === null ? null : Math.round((t.massa_molar + aguas * MASSA_AGUA) * 100) / 100;
    const completo = { ...item, ion: t.ion, valencia: t.valencia, massa_molar: massa };
    const ions = ionsDoEletrolito(composto, completo);
    return {
        ...completo, ...(ions ? { ions } : {}),
        regra: regras.join('+'), confianca: massa === null ? 'media' : 'alta',
    };
}

/**
 * Resolve um nome inteiro (pode ser associação "A – B").
 * @returns {{ativos:object[], regra:string, confianca:string}}  confiança = a pior das partes
 */
function ativosDoNome(nome, opts = {}) {
    const partes = String(nome ?? '').split(SEPARADOR_ASSOCIACAO).map((p) => p.trim()).filter(Boolean).map((p) => ativoDaParte(p, opts));
    if (!partes.length) return { ativos: [], regra: 'vazio', confianca: 'revisar' };
    const ativos = partes.filter((p) => p.nome);
    const ordem = ['alta', 'media', 'revisar'];
    let confianca = 'alta';
    if (!ativos.length) confianca = 'sem_ativo';
    else {
        for (const p of partes) {
            if (p.tipo === 'veiculo') continue;
            const c = p.confianca === 'sem_ativo' ? 'revisar' : p.confianca;
            if (ordem.indexOf(c) > ordem.indexOf(confianca)) confianca = c;
        }
    }
    const regra = [...new Set(partes.map((p) => p.regra))].join(' | ');
    return { ativos, regra: partes.length > 1 ? `associacao: ${regra}` : regra, confianca };
}

module.exports = { ativoDaParte, ativosDoNome, mEqPorGrama, PREFIXOS_SAL, CONTRAIONS, ELETROLITOS };
