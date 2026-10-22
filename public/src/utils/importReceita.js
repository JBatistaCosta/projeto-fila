// Importação de receitas coladas de outros sistemas (PEC, Memed...).
// Cada formato tem um interpretador (`FORMATOS`): `detectar(texto)` dá uma nota de 0 a 1 e `interpretar(texto)`
// devolve as receitas. Nada aqui grava ou importa sozinho: o resultado vai para uma pré-visualização editável.
//
// Saída de `interpretarReceitas`: { formato, formatoNome, receitas: [{ titulo, itens: [...] }], avisos: [...] }
// Cada item: { nomeOriginal, nome, concentracao, uso_continuo, tipoDeclarado, dose, frequencia, via, forma,
//              inicio, fim, recomendacao, usage, total, totalMemoria, avisos: [...] }
import { listaDaSubstancia } from './controlledSubstances.js';

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const semAcento = (s) => limpa(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const capitaliza = (s) => { const t = limpa(s); return t ? t[0].toUpperCase() + t.slice(1) : t; };
const comPonto = (s) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);

// "Propranolol, Cloridrato" → "Cloridrato de Propranolol" (forma da DCB)
const SAL = /^(cloridrato|sulfato|maleato|succinato|fumarato|tartarato|besilato|acetato|fosfato|brometo|nitrato|citrato|mesilato|bromidrato|valerato|propionato|decanoato|pamoato|sodico|sodica|potassico|potassica|calcico|calcica|magnesico|magnesica)$/;
const SAL_SUFIXO_DE = /^(cloridrato|sulfato|maleato|succinato|fumarato|tartarato|besilato|acetato|fosfato|brometo|nitrato|citrato|mesilato|bromidrato|valerato|propionato|decanoato|pamoato)$/;

/** Ajusta a ordem do sal: "Propranolol, Cloridrato" vira "Cloridrato de Propranolol". "Dipirona Sódica" não muda. */
export function nomeNaOrdemDCB(base) {
    const m = limpa(base).match(/^(.+?),\s*([^,]+)$/);
    if (!m) return limpa(base);
    const sal = limpa(m[2]);
    if (SAL_SUFIXO_DE.test(semAcento(sal))) return `${capitaliza(sal)} de ${limpa(m[1])}`;
    if (SAL.test(semAcento(sal))) return `${limpa(m[1])} ${capitaliza(sal)}`;
    return limpa(base);
}

/** Separa "Nome 300 mg" em { base, concentracao } (a concentração começa no primeiro número). */
export function separarConcentracao(texto) {
    const t = limpa(texto);
    const m = t.match(/^(.*?)\s+(\d[\d.,]*\s*(?:[+/]\s*\d[\d.,]*\s*)*[^\d\s].*)$/);
    if (!m || !m[1]) return { base: t, concentracao: '' };
    return { base: m[1], concentracao: limpa(m[2]) };
}

function dataBR(s) {
    const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
}
const diasEntre = (a, b) => Math.round((b - a) / 86400000) + 1;   // início e fim contam

/** Quantidade total quando dá para calcular com segurança (comprimido/cápsula/drágea, dose e duração conhecidas). */
export function calcularTotal({ dose, frequencia, inicio, fim }) {
    const d = limpa(dose).match(/^(\d+(?:[.,]\d+)?)\s+(comprimidos?|c[áa]psulas?|dr[áa]geas?)\b/i);
    if (!d || !inicio || !fim) return null;
    const f = semAcento(frequencia);
    let porDia = null;
    let m;
    if ((m = f.match(/^(\d+)\s+vez(?:es)?\s+ao\s+dia/))) porDia = +m[1];
    else if ((m = f.match(/^a\s+cada\s+(\d+)\s+horas?$/)) && +m[1] > 0 && 24 % +m[1] === 0) porDia = 24 / +m[1];
    else if (/^(pela|de|a|ao)\s+(manha|noite|tarde)\b/.test(f) || /^pela\s+(manha|noite|tarde)$/.test(f)) porDia = 1;
    if (!porDia) return null;
    const dias = diasEntre(inicio, fim);
    if (dias < 1) return null;
    const qtdDose = parseFloat(d[1].replace(',', '.'));
    const total = qtdDose * porDia * dias;
    if (!Number.isFinite(total) || total <= 0) return null;
    const n = Math.ceil(total);
    const unidade = semAcento(d[2]).startsWith('comp') ? 'comprimido' : /^caps/.test(semAcento(d[2])) ? 'cápsula' : 'drágea';
    return {
        qty: n, unit: unidade, texto: `${n} ${unidade}${n > 1 ? 's' : ''}`,
        memoria: `${d[1]} por dose × ${porDia} por dia × ${dias} dias`,
    };
}

/** Dias de fornecimento do uso contínuo (mensal). */
export const DIAS_USO_CONTINUO = 30;

// ── PEC ───────────────────────────────────────────────────────────────────────
const PEC_FLAG = /^(uso cont[ií]nuo|especial.*|controle especial.*|antimicrobiano.*)$/i;
const PEC_POS = /^(.+?)\s*\|\s*([^|]+?)\s*\|\s*(.+)$/;
const PEC_RECEITA = /^Receita\s+(\d+)\s*$/i;
const PEC_SEM_REC = /^n[ãa]o h[áa] recomenda[çc][õo]es/i;

function verboDaVia(via) {
    const v = semAcento(via);
    if (/oral|sublingual|bucal/.test(v)) return 'Tomar';
    if (/retal|vaginal/.test(v)) return 'Inserir';
    return 'Aplicar';
}

function textoRecomendacao(linhas) {
    const t = limpa(linhas.join(' '));
    if (!t || PEC_SEM_REC.test(t)) return '';
    // "SE DOR" (tudo maiúsculo) vira "Se dor"
    return t === t.toUpperCase() ? capitaliza(t.toLowerCase()) : capitaliza(t);
}

/** Monta o item da receita do app a partir do que foi lido (texto de posologia, quantidade e avisos). */
export function montarItem(b) {
    const avisos = [...(b.avisos || [])];
    const { base, concentracao } = separarConcentracao(b.nomeOriginal);
    const nome = nomeNaOrdemDCB(base);

    const partes = [];
    const posologia = limpa(`${b.dose}${b.frequencia ? `, ${b.frequencia}` : ''}`);
    if (posologia) partes.push(`${verboDaVia(b.via)} ${posologia}${b.via ? `, via ${b.via.toLowerCase()}` : ''}.`);
    else avisos.push('Posologia não reconhecida: escreva a posologia.');
    if (b.recomendacao) partes.push(comPonto(b.recomendacao));
    if (b.fim) {
        const dias = diasEntre(b.inicio, b.fim);
        if (dias > 0) partes.push(`Usar por ${dias} ${dias === 1 ? 'dia' : 'dias'}.`);
    } else if (b.uso_continuo || b.indeterminado) {
        partes.push('Uso contínuo.');
    }

    // Uso contínuo (sem data final): total do fornecimento mensal (DIAS_USO_CONTINUO dias a partir do início)
    const continuo = !b.fim && !!b.inicio && !!(b.uso_continuo || b.indeterminado);
    const fimCalculo = b.fim || (continuo ? new Date(b.inicio.getTime() + (DIAS_USO_CONTINUO - 1) * 86400000) : null);
    const t = fimCalculo ? calcularTotal({ dose: b.dose, frequencia: b.frequencia, inicio: b.inicio, fim: fimCalculo }) : null;
    if (t && continuo) {
        t.memoria += ' (uso contínuo: fornecimento de 1 mês)';
        avisos.push(`Uso contínuo: total calculado para ${DIAS_USO_CONTINUO} dias; ajuste se for outro período.`);
    } else if (!t) avisos.push(b.fim || continuo
        ? 'Quantidade total não calculada (forma ou frequência fora do padrão): informe o total.'
        : 'Sem data final: informe a quantidade total.');

    const lista = listaDaSubstancia(base);
    if (lista) avisos.push(`Substância controlada (lista ${lista} da Portaria 344/98): vincule ao catálogo para a receita sair no tipo certo.`);
    if (b.tipoDeclarado && !lista) avisos.push(`O sistema de origem marcou "${b.tipoDeclarado}", mas a substância não consta nas listas da Portaria 344/98 que o app conhece: confira.`);

    return {
        nomeOriginal: limpa(b.nomeOriginal), nome, concentracao,
        uso_continuo: !!b.uso_continuo, tipoDeclarado: b.tipoDeclarado || '',
        dose: b.dose, frequencia: b.frequencia, via: b.via, forma: b.forma,
        inicio: b.inicio, fim: b.fim, recomendacao: b.recomendacao,
        usage: partes.join(' '),
        total: t ? t.texto : '', totalMemoria: t ? t.memoria : '',
        avisos,
    };
}

function interpretarPEC(texto) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpa).filter(Boolean);
    const avisos = [];
    // Divide em receitas ("Receita 1", "Receita 2"...); sem título, é uma receita só
    const blocos = [];
    for (const l of linhas) {
        const m = l.match(PEC_RECEITA);
        if (m) blocos.push({ titulo: `Receita ${m[1]}`, linhas: [] });
        else {
            if (!blocos.length) blocos.push({ titulo: 'Receita', linhas: [] });
            blocos[blocos.length - 1].linhas.push(l);
        }
    }

    const receitas = blocos.map((bl) => {
        const L = bl.linhas;
        const posIdx = L.map((l, i) => (PEC_POS.test(l) && !/^per[ií]odo:/i.test(l) ? i : -1)).filter((i) => i >= 0);
        const itens = [];
        const usadas = new Set();
        posIdx.forEach((pi, k) => {
            // sobe pelas marcas (Uso contínuo, Especial...) até o nome
            let j = pi - 1;
            const flags = [];
            while (j >= 0 && PEC_FLAG.test(L[j])) { flags.unshift(L[j]); j--; }
            if (j < 0) { avisos.push(`${bl.titulo}: posologia sem nome de medicação ("${L[pi]}"); linha ignorada.`); return; }
            const [, dose, via, forma] = L[pi].match(PEC_POS);
            // dose e frequência: "3 comprimidos, 1 vez ao dia"
            const virg = dose.indexOf(',');
            const doseTxt = virg >= 0 ? dose.slice(0, virg) : dose;
            const freq = virg >= 0 ? dose.slice(virg + 1) : '';
            const fimBloco = k + 1 < posIdx.length ? posIdx[k + 1] : L.length;
            // linhas entre a posologia e o próximo nome
            let proximoNome = fimBloco;
            if (k + 1 < posIdx.length) {
                let q = fimBloco - 1;
                while (q > pi && PEC_FLAG.test(L[q])) q--;
                proximoNome = q;
            }
            const meio = L.slice(pi + 1, proximoNome);
            let inicio = null, fim = null, indeterminado = false;
            const recLinhas = [];
            let lendoRec = false;
            for (const l of meio) {
                const p = l.match(/^per[ií]odo:\s*(\S+)\s*-\s*(\S+)/i);
                if (p) {
                    inicio = dataBR(p[1]); fim = dataBR(p[2]);
                    indeterminado = /indeterminad/i.test(p[2]);
                    continue;
                }
                if (/^recomenda[çc][õo]es$/i.test(l)) { lendoRec = true; continue; }
                if (lendoRec) recLinhas.push(l);
            }
            for (let q = j; q <= pi; q++) usadas.add(q);
            const iAv = [];
            if (!inicio) iAv.push('Período não encontrado.');
            if (recLinhas.length > 1) iAv.push('A recomendação tem mais de uma linha: confira se alguma não é o nome da próxima medicação.');
            const tipo = flags.find((f) => /^(especial|controle especial)/i.test(f)) || '';
            itens.push(montarItem({
                nomeOriginal: L[j], uso_continuo: flags.some((f) => /^uso cont/i.test(f)),
                tipoDeclarado: tipo.replace(/^especial\s*-?\s*/i, 'Especial ').trim(),
                dose: limpa(doseTxt), frequencia: limpa(freq), via: limpa(via), forma: limpa(forma),
                inicio, fim: indeterminado ? null : fim, indeterminado,
                recomendacao: textoRecomendacao(recLinhas), avisos: iAv,
            }));
        });
        // linhas que não entraram em nenhum item (e não são marcas/cabeçalhos conhecidos)
        const sobras = L.filter((l, i) => !usadas.has(i) && !PEC_FLAG.test(l)
            && !/^per[ií]odo:/i.test(l) && !/^recomenda[çc][õo]es$/i.test(l) && !PEC_SEM_REC.test(l));
        const consumidas = new Set(itens.flatMap((it) => (it.recomendacao ? [it.recomendacao] : [])));
        const naoLidas = sobras.filter((l) => ![...consumidas].some((c) => semAcento(c).includes(semAcento(l).replace(/\.$/, ''))) && !itens.some((it) => semAcento(it.nomeOriginal) === semAcento(l)));
        if (naoLidas.length) avisos.push(`${bl.titulo}: linhas não reconhecidas (não importadas): ${naoLidas.slice(0, 5).join(' / ')}`);
        if (!itens.length) avisos.push(`${bl.titulo}: nenhuma medicação reconhecida.`);
        return { titulo: bl.titulo, itens };
    });
    return { receitas, avisos };
}

function detectarPEC(texto) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpa).filter(Boolean);
    if (!linhas.length) return 0;
    const pos = linhas.filter((l) => PEC_POS.test(l) && !/^per[ií]odo:/i.test(l)).length;
    const per = linhas.filter((l) => /^per[ií]odo:\s*\d{2}\/\d{2}\/\d{4}/i.test(l)).length;
    const rec = linhas.filter((l) => /^recomenda[çc][õo]es$/i.test(l)).length;
    if (!pos || !per) return 0;
    return Math.min(1, 0.5 + 0.1 * Math.min(rec, 3) + 0.1 * Math.min(linhas.filter((l) => PEC_RECEITA.test(l)).length, 2));
}

// ── Memed ("Copiar para prontuário") ──────────────────────────────────────────
const MEMED_ITEM = /^(\d+)\s*[-–]\s*(.+?)\s+[-–]\s+(\d+)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ-]*)\s*$/i;

function interpretarMemed(texto) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpa).filter(Boolean);
    const avisos = [];
    let paciente = '';
    const itens = [];
    let atual = null;
    for (const l of linhas) {
        const pac = l.match(/^(?:nome|paciente)\s*:\s*(.+)$/i);
        if (pac && !itens.length) { paciente = limpa(pac[1]); continue; }
        const m = l.match(MEMED_ITEM);
        if (m) {
            if (atual) itens.push(atual);
            atual = { produto: m[2], qtd: +m[3], unidade: m[4], posologia: [] };
        } else if (atual) atual.posologia.push(l);
        else avisos.push(`Linha não reconhecida (não importada): ${l}`);
    }
    if (atual) itens.push(atual);

    const lista = itens.map((b) => {
        // "Donaren 50mg, Comprimido revestido (60un)": marca (e concentração), forma e embalagem
        const v = b.produto.indexOf(',');
        const nomeTxt = v >= 0 ? b.produto.slice(0, v) : b.produto;
        const resto = v >= 0 ? limpa(b.produto.slice(v + 1)) : '';
        const emb = resto.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        const { base, concentracao } = separarConcentracao(nomeTxt);
        const uso = limpa(b.posologia.join(' '));
        const iAv = ['O Memed não informa o princípio ativo no texto: vincule ao catálogo para a receita sair no tipo certo e para conferir controlado.'];
        if (!uso) iAv.push('Posologia não encontrada: escreva a posologia.');
        return {
            nomeOriginal: limpa(b.produto), nome: limpa(base), concentracao,
            uso_continuo: false, tipoDeclarado: '',
            dose: '', frequencia: '', via: '', forma: emb ? limpa(emb[1]) : resto, embalagem: emb ? limpa(emb[2]) : '',
            inicio: null, fim: null, recomendacao: '',
            usage: uso, total: `${b.qtd} ${b.unidade.toLowerCase()}`, totalMemoria: 'quantidade do Memed',
            avisos: iAv,
        };
    });
    if (!lista.length) avisos.push('Nenhuma medicação reconhecida.');
    return { paciente, receitas: [{ titulo: 'Receita', itens: lista }], avisos };
}

function detectarMemed(texto) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpa).filter(Boolean);
    const itens = linhas.filter((l) => MEMED_ITEM.test(l)).length;
    if (!itens) return 0;
    return /^(nome|paciente)\s*:/i.test(linhas[0] || '') ? 0.95 : 0.7;
}

// ── Texto do próprio sistema ("Copiar texto", receitaTexto.js) ────────────────
//   1. Nome concentração ........ 30 comprimidos
//      Posologia.
const RT_ITEM = /^(\d+)\.\s+(\S.*)$/;

function interpretarTextoProprio(texto) {
    const brutas = String(texto || '').split(/\r?\n/).filter((l) => l.trim());
    const avisos = [];
    const itens = [];
    let atual = null;
    for (const bruta of brutas) {
        const recuada = /^\s/.test(bruta);
        const l = limpa(bruta);
        const m = !recuada && l.match(RT_ITEM);
        if (m) {
            if (atual) itens.push(atual);
            const partes = m[2].split(/\s+\.{3,}\s*/);
            atual = { nomeTxt: limpa(partes[0]), qtd: limpa(partes.slice(1).join(' ')), posologia: [] };
        } else if (atual && recuada) atual.posologia.push(l);
        else avisos.push(`Linha não importada (observação ou texto fora dos itens): ${l}`);
    }
    if (atual) itens.push(atual);

    const lista = itens.map((b) => {
        const { base, concentracao } = separarConcentracao(b.nomeTxt);
        const uso = limpa(b.posologia.join(' '));
        const iAv = [];
        if (!uso) iAv.push('Posologia não encontrada: escreva a posologia.');
        if (!b.qtd) iAv.push('Sem quantidade total no texto: informe o total.');
        const lista344 = listaDaSubstancia(base);
        if (lista344) iAv.push(`Substância controlada (lista ${lista344} da Portaria 344/98): vincule ao catálogo para a receita sair no tipo certo.`);
        const un = semAcento(b.qtd).match(/^\d+\s+(comprimidos?|capsulas?)/);
        return {
            nomeOriginal: b.nomeTxt, nome: nomeNaOrdemDCB(base), concentracao,
            uso_continuo: /uso cont[ií]nuo/i.test(uso), tipoDeclarado: '',
            dose: '', frequencia: '', via: '', forma: un ? (un[1].startsWith('comp') ? 'Comprimido' : 'Cápsula') : '', embalagem: '',
            inicio: null, fim: null, recomendacao: '',
            usage: uso, total: b.qtd, totalMemoria: b.qtd ? 'quantidade do texto importado' : '',
            avisos: iAv,
        };
    });
    if (!lista.length) avisos.push('Nenhuma medicação reconhecida.');
    return { paciente: '', receitas: [{ titulo: 'Receita', itens: lista }], avisos };
}

function detectarTextoProprio(texto) {
    const linhas = String(texto || '').split(/\r?\n/).filter((l) => l.trim());
    let itens = 0;
    linhas.forEach((l, i) => {
        if (/^\d+\.\s+\S/.test(l) && /^\s+\S/.test(linhas[i + 1] || '')) itens++;
    });
    return itens >= 2 ? 0.9 : itens === 1 ? 0.6 : 0;
}

/** Formatos conhecidos. Para um novo formato (Memed...), acrescente um registro aqui e testes com exemplo real. */
export const FORMATOS = [
    { id: 'pec', nome: 'PEC (e-SUS)', detectar: detectarPEC, interpretar: interpretarPEC },
    { id: 'proprio', nome: 'Copiar texto deste sistema', detectar: detectarTextoProprio, interpretar: interpretarTextoProprio },
    { id: 'memed', nome: 'Memed (copiar para prontuário)', detectar: detectarMemed, interpretar: interpretarMemed },
];

/** Descobre o formato pelo texto: o de maior nota (mínimo 0,5). */
export function detectarFormato(texto) {
    let melhor = null;
    for (const f of FORMATOS) {
        const nota = f.detectar(texto);
        if (nota >= 0.5 && (!melhor || nota > melhor.nota)) melhor = { formato: f, nota };
    }
    return melhor ? melhor.formato : null;
}

/** Interpreta o texto colado. Se o formato não for reconhecido, devolve `formato: null` e um aviso (nunca adivinha). */
export function interpretarReceitas(texto, formatoId = '') {
    if (!limpa(texto)) return { formato: null, formatoNome: '', receitas: [], avisos: ['Cole o texto da receita.'] };
    const f = formatoId ? FORMATOS.find((x) => x.id === formatoId) : detectarFormato(texto);
    if (!f) {
        return {
            formato: null, formatoNome: '', receitas: [],
            avisos: ['Formato não reconhecido. Hoje o app entende o texto do PEC, o "copiar para prontuário" do Memed e o "Copiar texto" deste sistema; envie um exemplo do outro sistema para incluir.'],
        };
    }
    const r = f.interpretar(texto);
    return { formato: f.id, formatoNome: f.nome, ...r };
}

/** Item no formato da receita do app. `vinculo` (opcional) traz { name, display, catalog } escolhidos no catálogo. */
export function itemParaApp(it, vinculo = null) {
    const nomeLivre = limpa(`${it.nome} ${it.concentracao}`);
    return {
        name: vinculo?.name || nomeLivre,
        display: vinculo?.display ?? null,
        usage: it.usage,
        originalUsage: it.usage,
        total: it.total,
        originalTotal: it.total,
        is_special_request: !vinculo,
        posology: null,
        cases: null,
        case_result: null,
        cid: '',
        cid_name: '',
        catalog: vinculo?.catalog ?? null,
        isObs: false,
        importado: { formato: 'texto colado', nomeOriginal: it.nomeOriginal },
    };
}
