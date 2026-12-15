// Importador de PDF de laudo de laboratório (aba Resultados). O PDF é lido no navegador (pdf.js, sem IA, sem enviar o arquivo); este módulo
// só arruma o TEXTO extraído para o leitor de texto corrido (`lerTextoResultados`): junta as células da mesma linha, acha a data da coleta
// e tira as colunas de referência do laboratório para não virarem resultado. A prévia editável continua obrigatória.
// Docs: docs/resultados-laboratoriais-plano.md ("Importar PDF").

/** Itens de texto do pdf.js → linhas (itens com o mesmo y ficam juntos, em ordem de x, separados por espaço). Sem isso, células de tabela colam ("Hemoglobina13,5"). */
export function linhasDaPagina(items) {
    const linhas = [];
    for (const it of items || []) {
        const s = String(it.str || '');
        if (!s.trim()) continue;
        const x = it.transform?.[4] ?? 0, y = it.transform?.[5] ?? 0;
        let l = linhas.find((k) => Math.abs(k.y - y) <= 2);
        if (!l) { l = { y, itens: [] }; linhas.push(l); }
        l.itens.push({ x, w: Number(it.width) || 0, s });
    }
    // espaço largo entre células ("   ") é guardado: separa colunas (nome | resultado | referência) em laudos de tabela
    return linhas.sort((a, b) => b.y - a.y).map((l) => {
        const ord = l.itens.sort((a, b) => a.x - b.x);
        return ord.map((i, k) => (k ? (i.x - (ord[k - 1].x + ord[k - 1].w) > 12 ? '\u0001' : ' ') : '') + i.s.trim()).join('').replace(/ +/g, ' ').replace(/ ?\u0001 ?/g, '   ').trim();
    });
}
export const textoDaPaginaComEspacos = (items) => linhasDaPagina(items).join('\n');

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const NUM = String.raw`[<>]?\s*\d[\d.,]*`;
const DATA_RE = /(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const isoBR = (m) => `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;

// ----- Modo simples (tabela "exame valor unidade referência" numa linha) -----
const CORTE_REF = /\b(valor(?:es)?\s+de\s+refer[eê]ncia|valor(?:es)?\s+normais?|refer[eê]ncia|vr|m[eé]todo|material|resultado\s+anterior)\b\s*:?.*$/i;
const FAIXA = /\s+\d+(?:[.,]\d+)?\s*(?:a|à|-|–|—|até)\s*\d+(?:[.,]\d+)?\b.*$/i;
const LIMITE = /\s+(?:até|inferior\s+a|superior\s+a|menor\s+que|maior\s+que|[<>≤≥])\s*\d.*$/i;
const DATA_COLETA = /\b(?:data\s+(?:da|de)\s+coleta|coleta(?:do)?(?:\s+em)?|data\s+de\s+realiza[cç][aã]o)\b\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i;

// ----- Linhas que nunca são resultado (cabeçalho, rodapé, notas, histórico) -----
const RUIM = /^(?:p[aá]gina|pag\.?|crm|crf|crbm|respons[aá]vel|sob a responsabilidade|liberado|laudo|paciente|nome\b|cpf|dn:|data de nascimento|nascimento|sexo|idade|m[eé]dico|solicitante|conv[eê]nio|protocolo|pedido|atendimento|n[uú]mero|cadastro|impress[aã]o|atendente|telefone|tel\.|fone|cel|end:|e-mail|endere[cç]o|assinad|hash|este laudo|os valores|os resultados|resultados? anteriores?|somente seu|aten[cç][aã]o|nota\b|notas\b|bibliografia|refer[eê]ncia:|fontes?\b|observa[cç][aã]o|legenda|dentro do|abaixo do|acima do|www\.|http|cdv|coleta e identifica|av\.|rua |trav\.|cnpj|cnes|data da gera|laborat[oó]rio registrado|nam |central|considerar|material|m[eéê]todo|metodo|fap\b|data de registro|data emiss|no\.|material|resultado\s{2,}|aaaa|dra?\.|dr\.|\d{1,2}\/\d{1,2}\/\d{4}\s*-|inferior|superior|homem\b|homens\b|mulher(?:es)?\b|adultos?\b|crian[cç]as?\b)/i;
const LINHA_RUIM = /\b(?:crf|crbm|crm)\b|\bcdv\b|resultados? anteriores?/i;
const CAT_REF = /\b(adultos?|crian[cç]as?|homens?|homem|mulher(?:es)?|rec[eé]m|prematuro|gestantes?|idosos?|at[eé]|acima|inferior|superior|anos?|dias?|horas? de vida|trimestre|sangue de cord)/i;

/** Quantos caracteres do começo de `resto` são o valor e a unidade (o que sobra é referência/histórico). */
function vuTamanho(resto) { const r = String(resto || '').trim(); const m = new RegExp(`^(${NUM})\\s*(%|[^\\s\\d][^\\s]*)?`).exec(r); return m ? (String(resto).length - r.length) + m[0].length : 0; }

/** Número e unidade do começo de `resto` ("13,5 g/dL 12,0 a 16,0" → { valor:'13,5', unidade:'g/dL' }); `null` se for faixa de referência ("13 a 43"). */
function valorEUnidade(resto) {
    const m = new RegExp(`^(${NUM})\\s*(%|[^\\s\\d][^\\s]*)?`).exec(String(resto || '').trim());
    if (!m) return null;
    const apos = String(resto).trim().slice(m[0].length);
    if (/^\s*(?:a|à|-|–|até)\s*\d/i.test(apos) && !m[2]) return null;
    if (/^(a|à|até)$/i.test(m[2] || '')) return null;
    return { valor: m[1].replace(/\s+/g, ''), unidade: m[2] || '' };
}

const limparTitulo = (t) => { let m = /\(\s*([A-Z][A-Z0-9-]{1,7})(?:\s*\/\s*[A-Z0-9-]+)*\s*\)\s*$/.exec(String(t || ''));
    if (m && m[1].length > 4 && !/\//.test(m[0])) m = null; if (m) return m[1]; return limparTitulo0(String(t || '').replace(/\b([A-Z])\.([A-Z])\.([A-Z])\b\.?/g, '$1$2$3')); };
const limparTitulo0 = (t) => String(t || '').replace(/\bhemoblobina\b/i, 'Hemoglobina').replace(/\s*\(latex\)/i, '').replace(/\s+quantitativ[ao]\b/i, '').replace(/^\s*dosagem\s+(?:de\s+|da\s+|do\s+)?/i, '').replace(/\s*-?\s*\[[^\]]*\]/g, '').replace(/[\[\]]/g, '').replace(/\s+-\s*$/, '').replace(/\s*-\s+/g, ' ').replace(/\s+/g, ' ').trim();
const maiuscula = (l) => { const L = l.replace(/[^A-Za-zÀ-ú]/g, ''); return L.length > 0 && L.replace(/[^A-ZÀ-Ú]/g, '').length / L.length >= 0.7; };
const eTitulo = (l) => /[A-Za-zÀ-ú]{3}/.test(l) && !/[#|=]/.test(l) && maiuscula(l) && !/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{4}/.test(l) && !RUIM.test(l) && !/^resultado/i.test(l) && !/valor(?:es)?\s+de\s+refer/i.test(l) && l.length <= 80;

/** Nome do paciente que consta no PDF (para conferir com o paciente escolhido na tela); '' se não achar. */
export function nomeDoPaciente(texto) {
    const t = String(texto || '');
    const a = /paciente\s*:\s*([^\n]+?)(?:\s{2,}|\s+(?:protocolo|atendimento)\b|(?=\n)|$)/i.exec(t);
    if (a) return a[1].trim();
    const b = /^\s*nome\b[^\n]*\n+\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' ]{4,}?)(?:\s{2,}|\s+\d|\s*$)/im.exec(t);
    if (b) return b[1].trim();
    const c = /^\s*([^\n]{5,60})\n\s*dn:\s*\d/im.exec(t);
    return c ? c[1].split(/\s{2,}/)[0].trim() : '';
}

/**
 * Nome do laboratório que consta no PDF: `{ nome, origem }`. Origem: 'texto' (escrito no laudo), 'site' ou 'email' (adivinhado pelo endereço; costuma ser só a logo,
 * por isso é sugestão para o médico conferir) ou '' (não achou).
 */
export function laboratorioDoLaudo(texto) {
    const t = String(texto || '');
    const topo = t.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 14);
    const RUIM_LAB = /registrad|executor|de apoio|respons|sob o n|sofrem|resultados?\b|interpreta|dos exames|coleta|n[aã]o realizad/i;
    for (const l of topo) {
        const m = /^(?:laborat[óo]rio|lab\.?|cl[ií]nica|centro|instituto)\b[:\s-]*([A-Za-zÀ-ÿ0-9][^\n]{2,60})$/i.exec(l);
        if (m && !RUIM_LAB.test(l) && !/\d{5,}/.test(l) && !/[:]\s*$/.test(l)) return { nome: l.replace(/\s{2,}.*$/, '').replace(/^lab\.?\s/i, 'Laboratório ').trim(), origem: 'texto' };
    }
    const bonito = (x) => x.replace(/[-_.]+/g, ' ').replace(/\d+$/, '').trim().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
    const GRANDES = /^(?:google|gmail|outlook|hotmail|yahoo|facebook|instagram|whatsapp|bol|uol|icloud|live|msn|terra|ig|globo|gov|saude)$/i;
    const site = /www\.([a-z0-9-]+)\.(?:com|org|net|med)(?:\.br)?/i.exec(t);
    if (site && !GRANDES.test(site[1])) return { nome: bonito(site[1]), origem: 'site' };
    const em = /([a-z0-9._-]+)@([a-z0-9-]+)\.[a-z.]+/i.exec(t);
    if (em) {
        if (!GRANDES.test(em[2])) return { nome: bonito(em[2]), origem: 'email' };
        if (/^(?:lab|diagn|cli|analis)/i.test(em[1])) return { nome: bonito(em[1]), origem: 'email' };
    }
    return { nome: '', origem: '' };
}

/** Os dois nomes são da mesma pessoa? (todas as palavras do menor estão no maior; ignora acento e maiúscula). Sem nome em um dos lados: `null`. */
export function mesmoPaciente(a, b) {
    const w = (x) => semAcento(x).replace(/[^a-z ]/g, ' ').split(/\s+/).filter((p) => p.length > 2 && !['dos', 'das', 'del'].includes(p));
    const A = w(a), B = w(b);
    if (!A.length || !B.length) return null;
    const [menor, maior] = A.length <= B.length ? [A, B] : [B, A];
    return menor.every((p) => maior.includes(p));
}


const chaveUn = (u) => String(u || '').toLowerCase().replace(/\s+/g, '').replace(/³/g, '3').replace(/²/g, '2').replace(/[µμ]/g, 'u').replace(/\.$/, '').replace(/^cels?\.?\//, '/').replace(/^céls?\.?\//, '/');
const NUMR = String.raw`\d[\d.,]*`;
/**
 * Referência do laboratório de um trecho de texto ("13,5 a 18,0 g/dL", "De 135 a 145", "Inferior a 6,0", "até 40"): devolve "13,5 a 18,0" / "< 6,0" / "> 3" ou ''.
 * Só aceita quando UM intervalo/limite está claro; se `unidade` vier e o trecho traz outra unidade logo depois do número, não vale (ex.: faixa em /mm³ para um resultado em %).
 */
export function refDeTexto(trecho, unidade = '') {
    const t = String(trecho || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    const un = chaveUn(unidade);
    const unidadeOk = (apos) => {
        const m = /^\s*(%|[A-Za-zµμ\/][^\s\d]*(?:\/[^\s]+)?)/.exec(apos);
        if (!m || !un) return true;
        const u = chaveUn(m[1]);
        return !u || u === un || un.startsWith(u) || u.startsWith(un) || /^(?:a|ate|até|e|ou|-|–)$/i.test(m[1]);
    };
    let m = new RegExp(`(?:^|[^\\d.,])(${NUMR})\\s*(?:a|à|-|–|—)\\s*(${NUMR})(.*)$`, 'i').exec(t);
    if (m && unidadeOk(m[3]) && !/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(m[0])) {
        const a = lerNumeroSimples(m[1]), b = lerNumeroSimples(m[2]);
        if (a != null && b != null && a <= b) return `${m[1].replace(/[.,]$/, '')} a ${m[2].replace(/[.,]$/, '')}`;
    }
    m = new RegExp(`(?:inferior\\s+a|menor\\s+que|at[eé]|abaixo\\s+de|<)\\s*=?\\s*(${NUMR})(.*)$`, 'i').exec(t);
    if (m && unidadeOk(m[2]) && lerNumeroSimples(m[1]) != null) return `< ${m[1].replace(/[.,]$/, '')}`;
    m = new RegExp(`(?:superior\\s+a|maior\\s+que|acima\\s+de|>)\\s*=?\\s*(${NUMR})(.*)$`, 'i').exec(t);
    if (m && unidadeOk(m[2]) && lerNumeroSimples(m[1]) != null) return `> ${m[1].replace(/[.,]$/, '')}`;
    return '';
}
const lerNumeroSimples = (x) => { const n = Number(String(x).replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.').replace(/[.,]$/, '')); return Number.isFinite(n) ? n : null; };
const comRef = (ref) => (ref ? ` ‹ref= ${ref}›` : '');


const ROT_SEXO = /^(homens|homem|masculino|mulher(?:es)?|feminino)\b\s*\.*\s*:?\s*(.*)$/i;
const eMasc = (r) => /^(homens|homem|masculino)/i.test(r);
/** Linhas logo após "Valores de Referência" que são por sexo → referência do sexo do paciente ('Masculino'|'Feminino'); '' se não há como escolher; `null` se não é tabela por sexo. */
function refPorSexo(linhas, ini, sexo, unidade) {
    const rot = [];
    for (let k = ini; k < linhas.length && k < ini + 6; k++) {
        const l = linhas[k];
        if (/^(?:m[eéê]todo|m[aáâ]terial|liberado|resultados? anteriores?|data\s)/i.test(l)) break;
        const m = ROT_SEXO.exec(l);
        if (m) rot.push({ masc: eMasc(m[1]), resto: m[2] || (linhas[k + 1] && !ROT_SEXO.test(linhas[k + 1]) ? linhas[k + 1] : '') });
    }
    if (!rot.length) return null;
    const quer = /^masc/i.test(sexo) ? true : /^fem/i.test(sexo) ? false : null;
    if (quer === null) return '';
    const o = rot.filter((x) => x.masc === quer);
    return o.length === 1 ? refDeTexto(o[0].resto, unidade) : '';
}

/** Laudo em blocos ("TÍTULO / Data Coleta / Resultado: valor unidade / Valor de referência…") e em tabelas com rótulo pontilhado ("HEMOGLOBINA....: 13,2 g/dL"). */
const QUEBRA_PAGINA = '‹pág›';   // marca a troca de página (do PDF ou das imagens): o rótulo de um exame nunca continua na página seguinte
function lerBlocos(linhas, sexo = '') {
    const secoes = [], porData = new Map();
    let data = '', titulo = '', candidato = '', quant = false, emRef = false;
    let pend = null;
    const emitir = (nome, valor, unidade, ref = '') => {
        let n = limparTitulo(nome).replace(/,.*$/, '').replace(/\s+(?:t[ií]picos?)$/i, '');
        const sg = /\s([A-Z]{2,5})$/.exec(n); if (sg && n.split(' ').length >= 3) n = sg[1];
        unidade = String(unidade || '').replace(/[μµ]UI/g, 'microUI').replace(/\.$/, '');
        if (!n || !valor) return;
        if (!porData.has(data)) { porData.set(data, []); secoes.push(data); }
        const lista = porData.get(data);
        lista.push({ base: `${n} ${valor}${unidade ? ` ${unidade}` : ''}`, ref, unidade });
        pend = lista[lista.length - 1];
    };
    for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i];
        if (l === QUEBRA_PAGINA) continue;
        const dc = DATA_COLETA.exec(l) || (/^data\s+(?:da\s+)?coleta\s*:/i.test(l) && !DATA_RE.test(l) && DATA_RE.exec(linhas[i + 1] || ''));
        if (dc) { data = isoBR(dc); titulo = candidato || titulo; candidato = ''; quant = false; emRef = false; continue; }
        if (/^data\s+(?:de\s+)?coleta\b/i.test(l) && DATA_RE.test(l)) { data = isoBR(DATA_RE.exec(l)); titulo = candidato; quant = false; continue; }
        if (/^\[?\s*data da coleta/i.test(l)) { const m = DATA_RE.exec(l); if (m) { data = isoBR(m); titulo = candidato; quant = false; emRef = false; } continue; }
        if (LINHA_RUIM.test(l)) continue;
        const r = /^resultado\s*(quantitativo|qualitativo|num[eé]rico)?\s*(?::|(?=\d|[ií]ndice))\s*(.*)$/i.exec(l);
        if (r) {
            emRef = false;
            if (/qualitativo/i.test(r[1] || '') && quant) continue;
            const resto = r[2].replace(/^[ií]ndice\s*/i, '').trim();
            const vu = valorEUnidade(resto);
            if (candidato) { titulo = candidato; candidato = ''; }
            if (vu) { emitir(titulo, vu.valor, vu.unidade); if (/quantitativo/i.test(r[1] || '')) quant = true; }
            else if (resto && !/^(?:valor|ver)\b/i.test(resto)) emitir(titulo, resto.slice(0, 60), '');
            continue;
        }
        const vr = /^valor(?:es)?\s+de\s+refer[eê]ncia\s*:?\s*(.*)$|^vr\s*:\s*(.*)$/i.exec(l);
        if (vr) {
            emRef = true;
            if (pend && !pend.ref) {
                // referência na mesma linha ou, se for uma só linha logo abaixo, nela; tabelas por idade/sexo (várias linhas com categoria) ficam de fora
                const resto = (vr[1] || vr[2] || '').trim();
                if (resto) pend.ref = refDeTexto(resto, pend.unidade);
                else {
                    const seg = [];
                    // tabela por sexo ("Homem.: Inferior a 59 U/L" / "Mulher: Inferior a 36 U/L"): vale a linha do sexo do paciente; sem sexo informado, fica sem referência
                    const porSexo = refPorSexo(linhas, i + 1, sexo, pend.unidade);
                    if (porSexo !== null) { pend.ref = porSexo; continue; }
                    for (let k = i + 1; k < linhas.length && seg.length < 4; k++) { if (/^(?:m[eéê]todo|m[aáâ]terial|liberado|resultados? anteriores?|data\s)/i.test(linhas[k])) break; seg.push(linhas[k]); }
                    if (seg.length === 1 && !CAT_REF.test(seg[0].replace(/^de\s+/i, '').replace(/[\d.,\s]+(?:a|-)[\d.,\s]+.*/i, ''))) pend.ref = refDeTexto(seg[0], pend.unidade);
                }
            }
            continue;
        }
        if (RUIM.test(l) || LINHA_RUIM.test(l) || /\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{4}/.test(l) || /\b\d{8,}\b/.test(l)) continue;
        // rótulo pontilhado ou com dois-pontos: "HEMOGLOBINA........: 13,2 g/dL ..." / "LEUCÓCITOS - GLOBAL: 16.510 /mm3 ..."
        const t = /^([A-Za-zÀ-ú][A-Za-zÀ-ú0-9 .\-\/()%]{1,48}?)\s*\.{0,}\s*:\s*(.+)$/.exec(l);
        if (t && !CAT_REF.test(t[1])) {
            const vu = valorEUnidade(t[2].replace(/^\.+\s*/, ''));
            if (vu && (/\.{2,}/.test(l) || !emRef)) { emitir(t[1].replace(/[.\s]+$/, ''), vu.valor, vu.unidade, refDeTexto(t[2].replace(/^\.+\s*/, '').slice(vuTamanho(t[2].replace(/^\.+\s*/, ''))), vu.unidade)); continue; }
        }
        // tabela por colunas (3+ espaços): "Fósforo   2,1 mg/dL   2,4 a 4,5"
        const col = l.split(/\s{3,}/);
        if (col.length >= 2 && /[A-Za-zÀ-ú]{3}/.test(col[0]) && !CAT_REF.test(col[0]) && !/\d/.test(col[0].slice(0, 2))) {
            const qual = /^(?:n[aã]o\s+reagente|reagente|indeterminado|positivo|negativo|ausentes?|presentes?|n[aã]o\s+detectado|detectado)\b/i.exec(col[1]);
            const vu = qual ? { valor: qual[0], unidade: '' } : valorEUnidade(col[1]);
            if (vu) {
                let nome = col[0].replace(/[.\s:]+$/, '');
                for (let k = i + 1; k <= i + 2 && k < linhas.length; k++) { const q = linhas[k]; if (q && q !== QUEBRA_PAGINA && !/\d/.test(q) && !/^[(]/.test(q) && !RUIM.test(q) && q.split(/\s{3,}/).length === 1 && q.length < 60) { nome += ` ${q}`; } else break; }
                const un2 = vu.unidade || (col[2] && /^[^\d]{1,12}$/.test(col[2]) ? col[2] : '');
                emitir(nome, vu.valor, un2, qual ? '' : refDeTexto(col.slice(2).filter((x) => x !== un2).join(' '), un2));
                continue;
            }
        }
        if (eTitulo(l)) { candidato = l; if (!/:/.test(l)) emRef = false; }
    }
    return secoes.map((d) => `${d ? `(${d}): ` : ''}${porData.get(d).map((x) => x.base + comRef(x.ref)).join('\n')}`).join('\n');
}

/** Texto do PDF → texto para `lerTextoResultados`: "(dd/mm/aaaa):" no começo de cada data e uma linha "Exame valor unidade" por resultado. */
export function prepararTextoLaudo(textoPdf, { sexo = '' } = {}) {
    const bruto = String(textoPdf || '').replace(/\f/g, `\n${QUEBRA_PAGINA}\n`).replace(/\r/g, '');
    const paciente = nomeDoPaciente(bruto);
    const laboratorio = laboratorioDoLaudo(bruto);
    const linhas = bruto.split('\n').map((l) => l.replace(/[ \t]+$/, '').replace(/^\s+/, '')).filter(Boolean);
    const estruturado = /^resultado\s*(?:quantitativo|qualitativo|num[eé]rico)?\s*:/im.test(bruto) || /\.{3,}\s*:/.test(bruto) || /\S {3,}\S/.test(bruto);
    const blocos = estruturado ? lerBlocos(linhas, sexo) : '';
    if (blocos && /\d/.test(blocos)) {
        const m = /\((\d{2}\/\d{2}\/\d{4})\)/.exec(blocos);
        return { texto: blocos, data: m ? m[1] : '', paciente, laboratorio, modo: 'blocos' };
    }
    // modo simples: "Exame valor unidade referência" em cada linha, uma data de coleta para o documento
    const m = DATA_COLETA.exec(bruto);
    const data = m ? isoBR(m) : '';
    const saida = [];
    for (let linha of linhas) {
        linha = linha.replace(/\s+/g, ' ').trim();
        if (!linha || linha === QUEBRA_PAGINA || RUIM.test(linha) || DATA_COLETA.test(linha)) continue;
        const corte = CORTE_REF.exec(linha);
        let ref = corte ? refDeTexto(corte[0].replace(/^[^:]*:?/, '')) : '';
        linha = linha.replace(CORTE_REF, '').trim();
        if (/\d/.test(linha)) {
            const fx = FAIXA.exec(linha) || LIMITE.exec(linha);
            if (fx && !ref) ref = refDeTexto(fx[0]);
            linha = linha.replace(FAIXA, '').replace(LIMITE, '').trim();
        }
        if (ref && /\d/.test(linha)) linha += comRef(ref);
        if (linha.length >= 3) saida.push(linha);
    }
    return { texto: `${data ? `(${data}): ` : ''}${saida.join('\n')}`, data, paciente, laboratorio, modo: 'simples' };
}
