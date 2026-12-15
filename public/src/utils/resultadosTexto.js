// Leitor de texto corrido de prontuário ("HB 13,2 G/DL | HT 40% | TSH 2,1 ...") para a aba Resultados.
// Função pura: devolve coletas lidas + avisos + textos ignorados; NADA é gravado (tudo passa por prévia editável).
// Só reconhece siglas/nomes do catálogo (data/examesResultado.js); o que não reconhece vira "exame livre" com aviso, nunca chute.
// Comentários interpretativos ("SUGESTIVO DE SEPSE...") nunca viram resultado. Docs: docs/resultados-laboratoriais-plano.md.
import { EXAMES_RESULTADO, acharExame } from '../data/examesResultado.js';
import { normalizar, distancia } from './buscaExames.js';
import { SINONIMOS } from '../data/examesSinonimos.js';
import { lerNumero } from './resultadosLab.js';

const norm = (s) => normalizar(s).replace(/\s+/g, ' ').trim();

// Nomes que aparecem em prontuário e não estão no catálogo como sigla.
const ALIAS = { 'tipagem sanguinea': 'tipagem', 'tipagem sanguinea abo rh': 'tipagem', 'relacao pao2/fio2': 'pf', 'glicemia de jejum': 'glicemia', 'hemoglobina glicada': 'hba1c', 'hemacias': 'hm', 'leucocitos': 'leuco', 'plaquetas': 'plaq', 'hematocrito': 'ht', 'hemoglobina': 'hb', 'ferro serico': 'ferro', 'tsh ultrassensivel': 'tsh', 'cpk': 'ck', 'ck total': 'ck', 'potassio serico': 'k', 'sodio serico': 'na' };
// Em contexto de urina (EAS / sumário de urina) os mesmos nomes são do exame de urina.
const ALIAS_URINA = {
    'aspecto': 'urina-aspecto', 'cor': 'urina-cor', 'dens': 'urina-densidade', 'leuc': 'urina-leuco', 'hem': 'urina-hemacias', 'prot': 'urina-proteina', 'densidade': 'urina-densidade', 'ph': 'urina-ph', 'proteinas': 'urina-proteina', 'proteina': 'urina-proteina',
    'glicose': 'urina-glicose', 'cetonas': 'urina-cetonas', 'corpos cetonicos': 'urina-cetonas', 'bilirrubina': 'urina-bilirrubina', 'urobilinogenio': 'urina-urobilinogenio',
    'sangue': 'urina-sangue', 'hemoglobina': 'urina-sangue', 'nitrito': 'urina-nitrito', 'nitritos': 'urina-nitrito', 'leucocitos': 'urina-leuco', 'piocitos': 'urina-leuco', 'hemacias': 'urina-hemacias',
    'celulas epiteliais': 'urina-celulas', 'celulas': 'urina-celulas', 'cilindros': 'urina-cilindros', 'cristais': 'urina-cristais', 'bacterias': 'urina-bacterias', 'muco': 'urina-muco', 'filamentos de muco': 'urina-muco',
};
const SUB_ALIAS = { ttpa: { rel: 'ttpa-rel', relacao: 'ttpa-rel' } };
const SEM_MILHAR = new Set(['urina-densidade']);   // 1.025 é densidade, não mil e vinte e cinco
const QUAL = /^(nao reagente|reagente|positivo|positiva|negativo|negativa|nao detectavel|detectavel|ausente|presente|normal|inalterad[oa]|sem alteracoes|indeterminado)\b/;

const INDICE = new Map();
for (const e of EXAMES_RESULTADO) {
    INDICE.set(norm(e.nome), e.id);
    for (const sg of e.siglas) if (!INDICE.has(norm(sg))) INDICE.set(norm(sg), e.id);
}
// nome sem o parêntese ("proteina c reativa") e o conteúdo do parêntese ("pcr"), mais as variações de nome de data/examesSinonimos.js
for (const e of EXAMES_RESULTADO) {
    const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(e.nome);
    if (m) for (const k of [norm(m[1]), norm(m[2])]) if (k && !INDICE.has(k)) INDICE.set(k, e.id);
}
for (const [id, nomes] of Object.entries(SINONIMOS)) if (acharExame(id)) for (const n of nomes) { const k = norm(n); if (k && !INDICE.has(k)) INDICE.set(k, id); }
for (const [k, v] of Object.entries(ALIAS)) INDICE.set(k, v);
INDICE.set('bacteriuria', 'urina-bacterias');

const UNID = new Map();
const guardarUnidade = (u) => UNID.set(chaveUnidade(u), u);
function chaveUnidade(u) { return String(u).toLowerCase().replace(/\s+/g, '').replace(/³/g, '3').replace(/²/g, '2').replace(/µ/g, 'u').replace(/μ/g, 'u'); }
EXAMES_RESULTADO.forEach((e) => e.unidades.forEach(guardarUnidade));
['%', 'mmhg', 'mEq/L', 'g/dL', 'mg/dL', 'mg/L', 'U/L', 'mmol/L'].forEach(guardarUnidade);
Object.entries({ 'p/c': '/campo', 'pc': '/campo', 'mm3': '/mm³', '/mm3': '/mm³', 'mm³': '/mm³', 'seg': 'seg', 's': 'seg' }).forEach(([k, v]) => UNID.set(k, v));
UNID.set('mmhg', 'mmHg');
const canonUnidade = (u) => UNID.get(chaveUnidade(u)) || '';

/** Procura o maior prefixo de palavras que seja um exame; devolve { id, resto } ou null. */
function achar(texto, urina = false) {
    const palavras = texto.trim().split(/\s+/);
    for (let k = Math.min(palavras.length, 6); k >= 1; k--) {
        const chave = norm(palavras.slice(0, k).join(' ').replace(/[:=]+$/, ''));
        const id = (urina && ALIAS_URINA[chave]) || INDICE.get(chave);
        if (id) return { id, resto: palavras.slice(k).join(' ') };
    }
    // palavras de enfeite que laudos acrescentam ("DOSAGEM DE", "sérico", "quantitativo"…)
    const limpo = palavras.filter((w) => !/^(?:dosagem|de|do|da|dos|das|serico|serica|soro|quantitativ[ao]|no|sangue|plasma|plasmatic[ao]|exame|pesquisa)$/.test(norm(w)));
    if (limpo.length && limpo.length < palavras.length) {
        const r = achar(limpo.join(' '), urina);
        if (r) return r;
    }
    // erro de digitação de uma letra em nome longo ("Hemoblobina"): aceita com aviso
    const p0 = norm(palavras[0].replace(/[:=]+$/, ''));
    if (!urina && p0.length >= 7) {
        const cand = [...INDICE.keys()].filter((k) => !k.includes(' ') && Math.abs(k.length - p0.length) <= 1 && distancia(p0, k, 1) <= 1);
        const ids = [...new Set(cand.map((k) => INDICE.get(k)))];
        if (ids.length === 1) return { id: ids[0], resto: palavras.slice(1).join(' '), aprox: true };
    }
    return null;
}

/** Id do exame do catálogo para um NOME inteiro ("Hemoglobina glicada", "TGO"); '' se não reconhecer (sem aproximação por erro de digitação). */
export function reconhecerExame(nome) {
    const a = achar(String(nome || '').replace(/\s+/g, ' ').trim(), false);
    return a && !a.aprox && !a.resto ? a.id : '';
}

const maiusculaInicial = (t) => { const s = String(t).trim().toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
const limparFim = (t) => String(t).trim().replace(/[.;,\s]+$/, '');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

function dataISO(d, m, a, anoPadrao, avisos) {
    let ano = a ? Number(a) : anoPadrao;
    if (a && a.length === 2) ano = 2000 + Number(a);
    const dia = Number(d), mes = Number(m);
    const dt = new Date(Date.UTC(ano, mes - 1, dia));
    if (!(mes >= 1 && mes <= 12) || dt.getUTCDate() !== dia) { avisos.push(`Data inválida ignorada: ${d}/${m}${a ? '/' + a : ''}.`); return ''; }
    if (!a) avisos.push(`Data ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')} sem ano: assumi ${ano}. Confira.`);
    return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

const itemBase = (id, nomeLivre = '') => { const e = acharExame(id); return { exameId: e ? e.id : '', nome: e ? e.nome : nomeLivre, valor: null, sinal: '', texto: '', unidade: '', unidadeAssumida: false, tempoH: null, livre: !e, aviso: '' }; };

function aplicarUnidade(it, tipada) {
    const e = acharExame(it.exameId);
    const canon = tipada ? canonUnidade(tipada) : '';
    // palavra desconhecida só vale como unidade em exame livre e se parecer unidade (tem letra, não é número)
    const c = canon || (tipada && !e && /[A-Za-zµ%]/.test(tipada) && !/^[<>]?[+-]?\d[\d.,]*$/.test(tipada) ? tipada : '');
    if (c) { it.unidade = c; return true; }
    if (e?.unidades[0]) { it.unidade = e.unidades[0]; it.unidadeAssumida = true; }
    return false;
}

/** Lê "valor [unidade]" de `resto` para dentro do item. Devolve o que sobrou (texto ignorado). */
function lerValor(it, resto, avisos) {
    let r = limparFim(resto.replace(/^[:=\s]+/, ''));
    const e = acharExame(it.exameId);
    const tipo = e?.tipo || 'livre';
    if (!r) return null;
    if (tipo === 'qual' || tipo === 'texto') { it.texto = maiusculaInicial(r); return ''; }
    // "Inferior a 200" / "Superior a 10" / "menor que 5" / "maior que 90": vira o sinal < ou >
    r = r.replace(/^(?:inferior|menor)(?:\s+(?:a|que|do que))?\s*=?\s*(?=\d)/i, '< ').replace(/^(?:superior|maior)(?:\s+(?:a|que|do que))?\s*=?\s*(?=\d)/i, '> ');
    // palavra(s) entre o nome e o número ("LACTATO ARTERIAL 3,4"): qualificador do exame, não resultado
    const q = r.match(/^((?:[A-Za-zÀ-ú]+\s+){1,3})([<>]?=?\s*[+-]?\d[\d.,]*.*)$/);
    if (q && tipo === 'num' && !QUAL.test(norm(q[1]))) { r = q[2]; it.qualificador = q[1].trim(); }
    const m = r.match(/^([<>]=?)?\s*([+-]?\d[\d.,]*)/);
    if (!m) {
        if (QUAL.test(norm(r)) || tipo === 'livre' || e) { it.texto = maiusculaInicial(r); return ''; }
        return null;
    }
    let tok = limparFim(m[2]);
    let n;
    if (SEM_MILHAR.has(it.exameId) && /^\d\.\d{3}$/.test(tok)) n = { valor: Number(tok), sinal: '' };
    else n = lerNumero(tok);
    if (!n) { avisos.push(`${it.nome}: não entendi o número "${tok}".`); it.texto = r; return ''; }
    it.valor = n.valor; it.sinal = m[1] ? (m[1][0]) : n.sinal;
    const depois = r.slice(m[0].length).trim();
    const [un, ...sobra] = depois.split(/\s+/);
    const usou = aplicarUnidade(it, un || '');
    return (usou ? sobra : (un ? [un, ...sobra] : sobra)).join(' ');
}

/** Itens de uma anotação entre parênteses depois do valor: subexames ("BAST 0% / SEG 79% [7.639]") ou comentário (ignorado). */
function lerParenteses(conteudo, pai, ctx, saida, ignorados, avisos) {
    const antes = saida.length, sobras = [];
    const partesComentario = conteudo.split(/\s[—–]\s/);
    if (partesComentario.length > 1) sobras.push(partesComentario.slice(1).join(' — ').trim());
    for (const parte of partesComentario[0].split('/')) {
        const p = limparFim(parte);
        if (!p) continue;
        const ab = p.match(/\[\s*([\d.,]+)\s*\]/);
        const semAbs = p.replace(/\[[^\]]*\]/, '').trim();
        const a = achar(semAbs, ctx.urina);
        const alias = a ? null : (SUB_ALIAS[pai] || {})[norm(semAbs.split(/\s+/)[0])];
        const id = a ? a.id : alias;
        const resto = a ? a.resto : semAbs.split(/\s+/).slice(1).join(' ');
        if (!id || !/\d/.test(resto)) { sobras.push(p); continue; }
        const it = itemBase(id);
        const sobra = lerValor(it, resto, avisos);
        if (it.valor == null && !it.texto) { sobras.push(p); continue; }
        if (sobra) sobras.push(sobra);
        saida.push(it);
        if (ab && acharExame(id)?.unidades.includes('/mm³')) { const abs = itemBase(id); const n = lerNumero(ab[1]); if (n) { abs.valor = n.valor; abs.unidade = '/mm³'; saida.push(abs); } }
    }
    // nada foi lido: o parêntese inteiro é comentário (uma só linha na lista de ignorados)
    if (saida.length === antes) ignorados.push(conteudo.trim());
    else ignorados.push(...sobras);
}

/** Referência do laboratório escrita como "‹ref= 13,5 a 18,0›" (o importador de PDF acrescenta): "a a b" → mín/máx; "< x" → máx; "> x" → mín. */
function lerRef(txt) {
    const t = String(txt || '').trim();
    let m = /^([\d.,]+)\s+a\s+([\d.,]+)$/.exec(t);
    if (m) { const a = lerNumero(m[1]), b = lerNumero(m[2]); if (a && b && a.valor <= b.valor) return { refMin: a.valor, refMax: b.valor, refTexto: t }; }
    m = /^<\s*([\d.,]+)$/.exec(t); if (m && lerNumero(m[1])) return { refMax: lerNumero(m[1]).valor, refTexto: t };
    m = /^>\s*([\d.,]+)$/.exec(t); if (m && lerNumero(m[1])) return { refMin: lerNumero(m[1]).valor, refTexto: t };
    return null;
}

/** Um trecho "NOME valor unidade (…)" → itens. */
function lerSegmento(seg, ctx, saida, ignorados, avisos) {
    const mref = /\s*‹ref=\s*([^›]*)›/.exec(seg);
    if (mref) { const antesRef = saida.length; lerSegmento(seg.replace(mref[0], ''), ctx, saida, ignorados, avisos); const r = lerRef(mref[1]); if (r && saida[antesRef]) Object.assign(saida[antesRef], r); return; }
    let t = limparFim(seg.replace(/\s+/g, ' ')).replace(/^[-*•\s]+/, '');
    if (!t) return;
    // Toxoplasmose IgG REAGENTE / IgM NÃO REAGENTE → dois exames
    const dupla = t.match(/^(.+?)\s+IG[GM]\s+(.+?)\s*\/\s*IG[GM]\s+(.+)$/i);
    if (dupla) {
        const ordem = [...t.matchAll(/IG([GM])/gi)].map((x) => x[1].toUpperCase());
        lerSegmento(`${dupla[1]} IG${ordem[0]} ${dupla[2]}`, ctx, saida, ignorados, avisos);
        lerSegmento(`${dupla[1]} IG${ordem[1]} ${dupla[3]}`, ctx, saida, ignorados, avisos);
        return;
    }
    // "em 05/12/2026" no fim do trecho: data só deste resultado
    let dataItem = '';
    const em = t.match(/\s+em\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*$/i);
    if (em) { dataItem = dataISO(em[1], em[2], em[3], ctx.ano, avisos); t = t.slice(0, em.index).trim(); }
    const antes = saida.length;
    // série no tempo: NOME (0H) 48 -> (3H) 612
    const horas = [...t.matchAll(/\(\s*(\d+(?:[.,]\d+)?)\s*h\s*\)\s*([<>]?[+-]?\d[\d.,]*)/gi)];
    if (horas.length) {
        const nome = t.slice(0, horas[0].index).trim();
        const a = achar(nome, ctx.urina);
        if (!a) { ignorados.push(t); return; }
        const ultimo = horas[horas.length - 1];
        const un = t.slice(ultimo.index + ultimo[0].length).trim().split(/\s+/)[0] || '';
        for (const h of horas) {
            const it = itemBase(a.id); it.tempoH = Number(h[1].replace(',', '.'));
            const n = lerNumero(h[2]);
            if (!n) continue;
            it.valor = n.valor; it.sinal = n.sinal; aplicarUnidade(it, un);
            saida.push(it);
        }
    } else {
        // parênteses ANTES do valor são qualificadores ("LDL (CALCULADO) 136")
        for (;;) {
            const p = t.match(/\(([^()]*)\)/);
            if (!p) break;
            const cabeca = t.slice(0, p.index);
            const a = achar(cabeca, ctx.urina);
            const antesDoValor = !/\d/.test(a ? a.resto : cabeca.replace(/^\S+\s*/, '')) && /\d/.test(t.slice(p.index + p[0].length));
            if (!antesDoValor) break;
            ignorados.push(p[1].trim());
            t = (cabeca + t.slice(p.index + p[0].length)).replace(/\s+/g, ' ').trim();
        }
        const grupos = [...t.matchAll(/\(([^()]*)\)/g)].map((x) => x[1]);
        const colchetes = t.match(/\[\s*([\d.,]+)\s*\]/);
        const principal = t.replace(/\([^()]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
        const a = achar(principal, ctx.urina);
        let it;
        let resto;
        if (a) { it = itemBase(a.id); resto = a.resto; if (a.aprox) it.aviso = `Nome parecido: li como "${it.nome}". Confira.`; }
        else {
            const ps = principal.split(/\s+/);
            const iNum = ps.findIndex((w) => /^[<>]?[+-]?\d/.test(w));
            if (iNum > 0) { it = itemBase('', ps.slice(0, iNum).join(' ')); resto = ps.slice(iNum).join(' '); }
            else if (ps.length >= 2) { it = itemBase('', ps.slice(0, -1).join(' ')); resto = ps[ps.length - 1]; }
            else { ignorados.push(seg.trim()); return; }
            it.nome = maiusculaInicial(it.nome);
            it.aviso = 'Exame não reconhecido: entra como exame livre. Confira.';
            avisos.push(`"${it.nome}" não está no catálogo: entrou como exame livre.`);
        }
        const sobra = lerValor(it, resto, avisos);
        if (sobra === null || (it.valor == null && !it.texto)) { ignorados.push(seg.trim()); return; }
        if (sobra) ignorados.push(sobra);
        if (it.qualificador) { ignorados.push(`${it.qualificador} (de ${it.nome})`); delete it.qualificador; }
        saida.push(it);
        if (colchetes && it.exameId && acharExame(it.exameId).unidades.includes('/mm³') && it.unidade !== '/mm³') { const abs = itemBase(it.exameId); const n = lerNumero(colchetes[1]); if (n) { abs.valor = n.valor; abs.unidade = '/mm³'; saida.push(abs); } }
        for (const g of grupos) lerParenteses(g, it.exameId, ctx, saida, ignorados, avisos);
    }
    if (dataItem !== '') saida.slice(antes).forEach((i) => { i.dataPropria = dataItem; });
}

/** Divide por | e ; fora de parênteses/colchetes; e por vírgula seguida de espaço+letra. */
function dividir(corpo) {
    const partes = []; let prof = 0, atual = '';
    for (let i = 0; i < corpo.length; i++) {
        const c = corpo[i];
        if (c === '(' || c === '[') prof++;
        if (c === ')' || c === ']') prof = Math.max(0, prof - 1);
        if (!prof && (c === '|' || c === ';')) { partes.push(atual); atual = ''; continue; }
        if (!prof && c === ',' && /^\s+[A-Za-zÀ-ú]/.test(corpo.slice(i + 1))) { partes.push(atual); atual = ''; continue; }
        atual += c;
    }
    partes.push(atual);
    return partes.map((p) => p.trim()).filter(Boolean);
}

const PALAVRA_QUAL = new Set(['reagente', 'positivo', 'positiva', 'negativo', 'negativa', 'presente', 'ausente', 'normal', 'detectavel']);

/** Palavras separadas por espaço, sem partir o que está entre parênteses ou colchetes. */
function palavras(texto) {
    const saida = []; let prof = 0, atual = '';
    for (const c of texto) {
        if (c === '(' || c === '[') prof++;
        if (c === ')' || c === ']') prof = Math.max(0, prof - 1);
        if (!prof && /\s/.test(c)) { if (atual) saida.push(atual); atual = ''; continue; }
        atual += c;
    }
    if (atual) saida.push(atual);
    return saida;
}

/** Digitação sem separador ("hb 13,2 tsh 2,1 pcr 29,5 mg/dl"): corta antes de cada exame que vem depois de um resultado. */
function dividirPorExame(parte, urina) {
    const ps = palavras(parte);
    const cortes = [0];
    let viu = false;
    for (let i = 0; i < ps.length; i++) {
        if (i > cortes[cortes.length - 1] && viu) {
            const a = achar(ps.slice(i).join(' '), urina);
            if (a) {
                const usadas = a.resto ? ps.length - palavras(a.resto).length : ps.length;
                let comValor = false;
                for (let j = usadas; j < Math.min(ps.length, usadas + 4); j++) {
                    if (/^[<>]?[+-]?\d/.test(ps[j]) || PALAVRA_QUAL.has(norm(ps[j]))) { comValor = true; break; }
                    if (achar(ps.slice(j).join(' '), urina)) break;   // outro exame vem antes de qualquer valor: este nome era só uma unidade parecida
                }
                if (comValor) { cortes.push(i); viu = false; i = usadas - 1; continue; }
            }
        }
        if (i > cortes[cortes.length - 1] && (/^[<>]?[+-]?\d/.test(ps[i]) || PALAVRA_QUAL.has(norm(ps[i])))) viu = true;
    }
    return cortes.map((c, k) => ps.slice(c, cortes[k + 1] ?? ps.length).join(' '));
}

// ----- Grupos: EAS { ... }, Leucograma ( ... ), Coagulograma { ... } -----
const NOMES_GRUPO = '(?:eas|sum[aá]rio\\s+de\\s+urina|urina\\s+tipo\\s+1|urina\\s+1|urina|urin[aá]lise|leucograma|eritrograma|hemograma(?:\\s+completo)?|coagulograma|plaquetograma|gasometria(?:\\s+arterial|\\s+venosa)?|perfil\\s+lip[ií]dico|lipidograma|fun[cç][aã]o\\s+(?:renal|hep[aá]tica)|eletr[oó]litos)';

function fechamento(t, abre) {
    let p = 0;
    for (let k = abre; k < t.length; k++) {
        if ('({['.includes(t[k])) p++;
        else if (')}]'.includes(t[k])) { p--; if (p === 0) return k; }
    }
    return -1;
}
const tiraSeparadores = (t) => t.replace(/^[\s|;,]+/, '').replace(/[\s|;,]+$/, '');

/**
 * Transforma "EAS { densidade 1.025, ph 5,5 }" (qualquer rótulo com chaves) e "EAS ( ... )" (só nomes de grupo conhecidos, quando não é cabeçalho "(...):")
 * em linhas "ROTULO: conteúdo", para o resto do leitor tratar como um bloco com contexto (ex.: urina).
 */
export function separarGrupos(linha) {
    const saida = [];
    let resto = linha, desde = 0;
    for (;;) {
        const rx = new RegExp(`(\\{)|\\b(${NOMES_GRUPO})\\s*(\\()`, 'ig');
        rx.lastIndex = desde;
        const m = rx.exec(resto);
        if (!m) break;
        const abre = m[1] ? m.index : m.index + m[0].length - 1;
        const fecha = fechamento(resto, abre);
        if (fecha < 0 || (!m[1] && /^\s*:/.test(resto.slice(fecha + 1)))) { desde = m.index + m[0].length; continue; }   // sem fechamento, ou "(...):" é cabeçalho
        let rotuloIni;
        let rotulo;
        if (m[1]) {
            const antes = resto.slice(0, abre);
            rotuloIni = Math.max(antes.lastIndexOf('|'), antes.lastIndexOf(';'), antes.lastIndexOf(':'), antes.lastIndexOf('\n')) + 1;
            rotulo = antes.slice(rotuloIni).trim().replace(/[:\s]+$/, '');
        } else { rotuloIni = m.index; rotulo = m[2].trim(); }
        const antesTxt = tiraSeparadores(resto.slice(0, rotuloIni));
        if (antesTxt) saida.push(antesTxt);
        saida.push(`${rotulo || 'Grupo'}: ${resto.slice(abre + 1, fecha).trim()}`);
        resto = tiraSeparadores(resto.slice(fecha + 1));
        desde = 0;
    }
    if (tiraSeparadores(resto)) saida.push(tiraSeparadores(resto));
    return (saida.length ? saida : [linha]).flatMap(cortarRotulosInternos);
}

/** "LAB (10/12/2026): EAS: aspecto ..." → cabeçalho + linha "EAS: aspecto ...": rótulo de grupo conhecido no meio da linha começa um bloco. */
function cortarRotulosInternos(linha) {
    const rx = new RegExp(`([|;:])\\s*(${NOMES_GRUPO})\\s*:(?=\\s)`, 'ig');
    const m = rx.exec(linha);
    if (!m) return [linha];
    const corte = m[1] === ':' ? m.index + 1 : m.index;
    const antes = tiraSeparadores(linha.slice(0, corte)) + (m[1] === ':' ? ':' : '');
    const inicio = m.index + m[0].search(/[^|;:\s]/);
    return [antes, ...cortarRotulosInternos(linha.slice(inicio))].filter((x) => x && x !== ':');
}

const RX_DATA_PAREN = /\(\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:[-–]\s*(\d{1,2}:\d{2}))?\s*\)/;

/**
 * @returns {{ coletas: Array<{data:string, observacao:string, itens:Array}>, avisos: string[], ignorados: string[] }}
 */
export function lerTextoResultados(texto, { hoje = hojeISO() } = {}) {
    const avisos = [], ignorados = [];
    const limpo = String(texto || '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/-+>|→/g, ' ').replace(/```/g, '\n').replace(/\r/g, '');
    const completas = [...limpo.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)].map((m) => Number(m[3]));
    const ano = completas.length ? Math.max(...completas) : Number(hoje.slice(0, 4));
    const coletas = new Map();
    const pegar = (data) => { if (!coletas.has(data)) coletas.set(data, { data, observacao: '', itens: [] }); return coletas.get(data); };
    let dataAtual = null;
    let sentinela = false;

    for (const bruto of limpo.split('\n').flatMap(separarGrupos)) {
        let linha = bruto.trim().replace(/^(\d+[.)]\s+|[-*•]\s+)+/, '');
        if (!linha) continue;
        const ctx = { ano, urina: false };
        let obs = '';
        let corpo = linha;
        // cabeça: tudo antes do primeiro ":" que não seja de hora (08:15)
        const dois = linha.search(/:(?=\s|$)/);
        const inicioData = linha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*[-:–]\s*/);
        if (inicioData) { dataAtual = dataISO(inicioData[1], inicioData[2], inicioData[3], ano, avisos); corpo = linha.slice(inicioData[0].length); }
        else if (dois >= 0) {
            const cabeca = linha.slice(0, dois);
            corpo = linha.slice(dois + 1).trim();
            const d = cabeca.match(RX_DATA_PAREN);
            const dCompleta = cabeca.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
            if (d) dataAtual = dataISO(d[1], d[2], d[3], ano, avisos);
            else if (dCompleta) dataAtual = dataISO(dCompleta[1], dCompleta[2], dCompleta[3], ano, avisos);
            const outros = [...cabeca.matchAll(/\(([^()]*)\)/g)].map((x) => x[1].trim()).filter((x) => x.length > 3 && /[A-Za-zÀ-ú]/.test(x) && !/^\d{1,2}\/\d{1,2}/.test(x));
            obs = outros.join(' · ');
            ctx.urina = /\b(eas|urina|sumario)\b/.test(norm(cabeca));
            if (!corpo) { if (obs && dataAtual !== null) pegar(dataAtual).observacao = [pegar(dataAtual).observacao, obs].filter(Boolean).join(' · '); continue; }
        } else if (new RegExp(`^${RX_DATA_PAREN.source}$`).test(linha)) {
            const d = linha.match(RX_DATA_PAREN);   // linha só com a data: "(10/12/2026)"
            dataAtual = dataISO(d[1], d[2], d[3], ano, avisos);
            continue;
        } else {
            // sem ":" e sem número de exame: título de bloco
            if (!/\d/.test(linha) || !achar(linha.replace(/\(.*$/, '').trim(), false)) { if (!/\d/.test(linha) || !dividir(linha).some((s) => achar(s))) { ignorados.push(linha); continue; } }
        }
        const alvo = [];
        for (const seg of dividir(corpo).flatMap((x) => x.split(/(?<=›)\s+(?=\S)/)).flatMap((x) => dividirPorExame(x, ctx.urina))) lerSegmento(seg, ctx, alvo, ignorados, avisos);
        if (!alvo.length) { if (corpo) ignorados.push(corpo); continue; }
        if (dataAtual === null && !sentinela) { sentinela = true; avisos.push('O texto não traz a data da coleta: informe a data na prévia.'); }
        for (const it of alvo) {
            const dia = it.dataPropria !== undefined ? it.dataPropria : (dataAtual ?? '');
            delete it.dataPropria;
            const c = pegar(dia);
            c.itens.push(it);
            if (obs && !c.observacao.includes(obs)) c.observacao = [c.observacao, obs].filter(Boolean).join(' · ');
        }
    }
    const lista = [...coletas.values()].filter((c) => c.itens.length).sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'));
    if (!lista.length && String(texto || '').trim()) avisos.push('Não encontrei nenhum exame reconhecido neste texto.');
    return { coletas: lista, avisos: [...new Set(avisos)], ignorados: ignorados.map((x) => x.trim()).filter(Boolean) };
}
