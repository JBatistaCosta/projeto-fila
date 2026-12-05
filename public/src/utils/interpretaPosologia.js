// Interpretador da posologia escrita por extenso ("Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias, após as refeições")
// para a linha da barra de comando ("1comprimido vo 8/8h 7d apos"). Só regras de texto, sem IA e sem Firebase.
// Nada é adivinhado em silêncio: palavras que não são reconhecidas continuam na linha, e a barra de comando as mostra como
// "Não entendi" e não deixa aplicar até o médico corrigir. Quem usa mostra o resultado ao médico antes de aplicar.
import { parseFases } from './fasesPosologia.js';
import { protegerChaves } from './comandoPosologia.js';
import { unificaHorarios } from './horariosTexto.js';

const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const NUM_PALAVRA = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
const NP = Object.keys(NUM_PALAVRA).join('|');
const VIAS = {
    oral: 'vo', 'via oral': 'vo', subcutanea: 'sc', intramuscular: 'im', intravenosa: 'iv', endovenosa: 'iv', sublingual: 'sl', topica: 'top', oftalmica: 'oft',
    otologica: 'oto', nasal: 'nasal', inalatoria: 'inal', retal: 'vr', vaginal: 'vag', transdermica: 'transd',
};
const UNID = 'comprimidos?|capsulas?|gotas?|ml|mg|g|mcg|ui|ampolas?|saches?|supositorios?|adesivos?|jatos?|puffs?|aplicacoes?|aplicacao|cm';
const HORARIO = 'manha|cafe da manha|cafe|almoco|tarde|jantar|noite|deitar|hs|hora:\\d\\d:\\d\\d|(?:antes|apos)\\d*:(?:cafe|almoco|jantar)';
const VERBOS = /\b(tomar|tome|aplicar|aplique|usar|use|administrar|ingerir|fazer|faca|instilar|pingar|passar|inalar|nebulizar|inserir|introduzir|colocar|mastigar)\b/g;
const SOBRA = new Set(['via', 'as', 'os', 'o', 'a', 'ao', 'aos', 'no', 'na', 'nos', 'nas', 'pelo', 'pelos', 'das', 'do', 'dos', 'da', 'de', 'dose', 'doses', 'horas', 'hora', 'vezes', 'vez', 'dia', 'dias_', 'por', 'cada', 'e', 'durante', 'total', 'um', 'uma']);

/**
 * @param {string} texto posologia escrita por extenso
 * @returns {{ comando: string, resultado: object, completo: boolean, desconhecidos: string[] }}
 *   `comando` = linha para a barra de comando; `resultado` = parseFases(comando); `completo` = sem dúvida e sem erro.
 */
export function interpretarPosologia(texto) {
    // Frases depois da primeira ("Evitar exposição ao sol.") são orientações: viram observação, do jeito que foram escritas
    const frases = String(texto ?? '').trim().split(/(?<=[.!?])\s+(?=\S)/);
    const extras = frases.slice(1).map((x) => x.trim().replace(/[{}]/g, '')).filter(Boolean);
    // Trechos de orientação no meio da frase ("..., repetir em 5 minutos", "..., completar o tratamento") também viram observação
    const ORIENT = /^(?:enxaguar|completar|repetir(?! (?:por )?\d+ (?:ciclos?|vezes))|evitar|nao|manter|reduzir|lavar|agitar|aguardar|procurar|retornar|observar|suspender|associar|esperar|beber|ingerir com|tomar com)\b/;
    const pedacos = (frases[0] || '').split(/,\s+/);
    const principalPartes = [], orient = [];
    pedacos.forEach((x, i) => { if (i > 0 && ORIENT.test(SEM(x).trim())) orient.push(x.trim().replace(/[.!?]\s*$/, '')); else principalPartes.push(x); });
    extras.unshift(...orient.map((x) => x.replace(/^./, (c) => c.toUpperCase())));
    const principal = principalPartes.join(', ').replace(/[.!?]\s*$/, '');
    const r = interpretarUma(principal);
    r.avisos = avisosDeEscrita(texto);
    if (!extras.length) return r;
    const comando = `${r.comando} ${extras.map((x) => `{${x}}`).join(' ')}`.trim();
    const resultado = parseFases(comando);
    return { comando, resultado, completo: !!resultado.posologias.length && !resultado.desconhecidos.length && !resultado.erros.length, desconhecidos: resultado.desconhecidos, avisos: r.avisos };
}

/** Abreviaturas e formas de escrever que ISMP e Anvisa pedem para evitar (a leitura continua, mas o médico é avisado). */
export function avisosDeEscrita(texto) {
    const o = String(texto ?? ''), a = [];
    if (/\bqd\b/i.test(o)) a.push('"QD" pode ser lido como QID ou QOD: escreva "1 vez ao dia".');
    if (/\bacm\b/i.test(o)) a.push('"ACM" não é padronizado: escreva a condição (ex.: "se dor"). Mantive como "a critério médico".');
    if (/\d\s*u\b(?!i)/i.test(o) && !/\d\s*ui\b/i.test(o)) a.push('"U" para unidades pode ser lido como 0: escreva "UI" ou "unidades".');
    if (/µg|\bug\b/i.test(o)) a.push('"µg" pode ser lido como mg: escreva "mcg".');
    if (/\b\d+[.,]0\b(?!\d)/.test(o)) a.push('Zero à direita (ex.: 5,0) pode virar 50: escreva 5.');
    if (/(?:^|[\s(])[.,]\d/.test(o)) a.push('Falta o zero antes da vírgula (ex.: ,5): escreva 0,5.');
    if (/\bsn\b/i.test(o)) a.push('"SN" é ambíguo: escreva "se necessário".');
    return a;
}

const ORD = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8 };
const RE_SEMANA = new RegExp(`(?:(a partir d[aoe]s?\\s+)?(?:na |nas |da |das |a |as )?)(?:(\\d{1,2})\\s*[ªa°o]?\\s*(?:(?:a|ate|-|–)\\s*(?:a\\s+)?(\\d{1,2})\\s*[ªa°o]?\\s*|e\\s+(\\d{1,2})\\s*[ªa°o]?\\s*)?semanas?|semanas?\\s+(\\d{1,2})(?:\\s*(?:a|ate|-|–)\\s*(\\d{1,2}))?|(${Object.keys(ORD).join('|')})\\s+semana)(\\s+em diante)?\\s*(?:de tratamento)?\\s*[:,;-]?`, 'g');

/**
 * Esquema por semana ("1ª semana: 1 comprimido 1x/dia; 2ª semana: 2 comprimidos 1x/dia; a partir da 3ª semana: ...")
 * vira fases: "1 comprimido 1x/dia 1semanas > 2 comprimidos 1x/dia 1semanas > ...". Só com 2 ou mais marcas de semana.
 * A fase "a partir da Nª semana" fica sem duração (até o fim). Texto antes da primeira marca vale para todas as fases.
 */
const marcasDe = (t) => [...t.matchAll(RE_SEMANA)].map((m) => {
    const ini = Number(m[2] || m[5] || ORD[m[7]] || 0);
    const fim = Number(m[3] || m[6] || m[4] || 0);
    return { i: m.index, len: m[0].length, ini, fim: fim || ini, aberta: !!(m[1] || m[8]) };
}).filter((m) => m.ini > 0);

function dividirSemanas(t) {
    let marcas = marcasDe(t);
    if (marcas.length < 2) return null;
    // a via vale para todas as fases, onde quer que tenha sido escrita
    const reVia = new RegExp(`\\b(?:por |pela |na |via )+(?:via )?(?:${Object.keys(VIAS).filter((v) => v !== 'via oral').join('|')})\\b`);
    const via = (t.match(reVia) || [''])[0].trim();
    if (via) { t = t.replace(reVia, ' '); marcas = marcasDe(t); if (marcas.length < 2) return null; }
    // "caso seja bem tolerado aumentar para:" liga uma semana à próxima (não é dose); "como manutenção…" vira observação
    const limpa = (x) => x.replace(/[,;]?\s*(?:caso|se)\s+(?:seja\s+)?bem\s+tolerad[oa]s?\s*,?\s*(?:aumentar|aumente)\s+para\s*:?/g, ' ')
        .replace(/[,;]?\s*como\s+manutencao\s+d[oa]\s+tratamento/g, ` ${protegerChaves('{como manutenção do tratamento}')} `)
        .replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, '').replace(/\s+e$/, '').trim();
    const prefixo = t.slice(0, marcas[0].i).trim();
    // "1ª semana: dose; 2ª semana: dose" (marca antes da dose) ou "dose na 1ª semana, dose na 2ª semana" (marca depois)
    const marcaDepois = /\d/.test(prefixo) && !/^(?:tomar|usar|aplicar)?$/.test(prefixo);
    const fases = [];
    marcas.forEach((m, k) => {
        const corpo = marcaDepois ? limpa(t.slice(k ? marcas[k - 1].i + marcas[k - 1].len : 0, m.i)) : limpa(t.slice(m.i + m.len, k + 1 < marcas.length ? marcas[k + 1].i : t.length));
        if (!corpo) return;
        const prox = marcas[k + 1];
        const dur = m.aberta ? 0 : m.fim > m.ini ? m.fim - m.ini + 1 : prox && prox.ini > m.ini ? prox.ini - m.ini : 1;
        const rotulo = m.aberta ? `A partir da ${m.ini}ª semana` : m.fim > m.ini ? `Semanas ${m.ini} a ${m.fim}` : `${m.ini}ª semana`;
        fases.push({ rotulo, dur, texto: `${marcaDepois ? '' : prefixo} ${corpo} ${via ? `${via} ` : ''}`.replace(/\s+/g, ' ').trim() });
    });
    return fases.length >= 2 ? fases : null;
}

function semanasEmFases(t) {
    const f = dividirSemanas(t);
    return f ? ` ${f.map((x) => `${x.texto} ${x.dur ? `${x.dur}semanas` : ''}`.trim()).join(' > ')} ` : t;
}

/** Esquema por semana separado: uma posologia por semana, cada uma com o título da semana como rótulo. [{rotulo, comando, resultado, completo, desconhecidos}] ou null. */
export function semanasSeparadas(texto) {
    const f = dividirSemanas(` ${unificaHorarios(SEM(texto))} `);
    if (!f) return null;
    return f.map((x) => ({ rotulo: x.rotulo, ...interpretarPosologia(x.texto) }));
}

function interpretarUma(texto) {
    let t = ` ${unificaHorarios(SEM(texto))} `;
    t = semanasEmFases(t);
    const brace = (x) => ` ${protegerChaves(`{${x}}`)} `;
    // Siglas e atalhos que o médico digita (a receita sempre sai por extenso, como pedem ISMP e Anvisa)
    t = t.replace(/\b(\d+(?:,\d+)?)\s*[-–+]\s*(\d+(?:,\d+)?)\s*[-–+]\s*(\d+(?:,\d+)?)(?:\s*(cp|comp|comprimidos?|caps?|capsulas?|gts?|gotas?|ml|mg|ui|amp|ampolas?))?\b/g, (m, a, b, c, u) => {
        const un = u ? ` ${u}` : '';
        return ' ' + [[a, 'manha'], [b, 'tarde'], [c, 'noite']].filter(([n]) => Number(n.replace(',', '.')) > 0).map(([n, h]) => `${n}${un} ${h}`).join(' + ') + ' ';
    });
    t = t.replace(/\bbid\b|\bbd\b/g, ' 2x/dia ').replace(/\btid\b|\btds\b/g, ' 3x/dia ').replace(/\bqid\b|\bqds\b/g, ' 4x/dia ').replace(/\bqd\b|\bod\b/g, ' 1x/dia ').replace(/\bqhs\b/g, ' hs 1x/dia ')
        .replace(/\bprn\b|\bsn\b/g, ' sos ').replace(/\bjj\b/g, ' jejum ').replace(/\bacm\b/g, brace('a critério médico')).replace(/\b(\d{1,2})\s*x\s*\/?\s*d\b/g, ' $1x/dia ');
    // início: "iniciar em 15/12", "a partir de 15/12", "iniciar daqui a 30 dias"
    t = t.replace(/\b(?:iniciar|comecar|inicio|a partir)\s+(?:em|de|no dia|dia)?\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*:?/g, ' @$1 ')
        .replace(/\b(?:iniciar|comecar)\s+(?:daqui a|em)\s+(\d+)\s*(dias?|semanas?|meses|mes)\b\s*:?/g, (m, n, u) => ` @+${n}${u[0]} `);
    // ciclo e dias do mês escritos por extenso
    t = t.replace(/\bpor\s+(\d+)\s*dias?\s*,?\s*(?:pausa|intervalo|descanso)\s+de\s+(\d+)\s*dias?\s*,?\s*(?:repetir|repetindo)\s+(?:por\s+)?(\d+)\s*(?:ciclos?|vezes)\b/g, ' ciclo:$1/$2x$3 ');
    t = t.replace(/\bnos\s+dias\s+(\d{1,2}(?:\s*(?:,|e)\s*\d{1,2})*)\s+de\s+cada\s+mes\b/g, (m, l) => ` dias:${l.replace(/\s*(?:,|e)\s*/g, ',')} `);
    // dias alternados, a cada N dias, por mês
    t = t.replace(/\b(?:em )?dias alternados\b|\bdia sim,? dia nao\b|\bdia sim dia nao\b|\bdias intercalados\b/g, ' alternados ').replace(/\ba cada (\d{1,2}) dias\b/g, ' q$1d ')
        .replace(/\b(?:1 vez|uma vez)\s*(?:ao|por|no)\s*mes\b|\bmensalmente\b|\bmensal\b/g, ' 1x/mes ').replace(/\b(\d{1,2})\s*vezes?\s*(?:ao|por|no)\s*mes\b/g, ' $1x/mes ')
        .replace(/\bas?\s+(segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?)((?:\s*(?:,|e)\s*(?:segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?))*)/g, (m, a, b) => ` ${[a, ...b.split(/\s*(?:,|\be\b)\s*/).filter(Boolean)].map((x) => x.slice(0, 3)).join(' ')} `);
    // limites e parâmetros viram texto livre
    t = t.replace(/\bmaximo\s+(?:de\s+)?(\d+)\s+([a-z]+)\s+(?:por|ao|no)\s+dia\b/g, (m, n, u) => brace(`máximo ${n} ${u} por dia`));
    t = t.replace(/\bate\s+acabar\b/g, brace('até acabar')).replace(/\bate\s+(?:a\s+)?(?:consulta de\s+)?retorno\b/g, brace('até a consulta de retorno'));
    t = t.replace(/\bse\s+([a-z]+(?:\s+[a-z]+)?\s+(?:acima|abaixo)\s+de\s+\d+(?:\s+por\s+\d+)?)/g, (m, c) => ` ${protegerChaves(`?{${c}}`)} `);
    t = t.replace(/\b(?:junto|com)\s+(?:as|a|os|o)?\s*(refeicoes(?: principais)?|refeicao|alimentos)\b|\bdurante\s+(?:as|a|o)\s+(refeicoes|almoco|jantar|cafe da manha)\b/g, (m, a, b) => ` ${protegerChaves(`momento{junto ${a ? `às ${a.replace('refeicoes', 'refeições').replace('refeicao', 'refeição')}` : `ao ${b}`.replace('ao refeições', 'às refeições').replace('ao almoco', 'ao almoço')}}`)} `);
    t = t.replace(/\bsob a lingua\b/g, ' sl ');
    // fina camada, centímetros de pomada e local de aplicação (olho, ouvido/orelha, saco conjuntival, região afetada)
    t = t.replace(/\b(?:uma\s+)?(?:fina camada|camada fina)(?:\s+d[eao]s?\s+(?:pomada|creme|gel|locao|unguento))?\b/g, ' camada ').replace(/\b(\d+(?:,\d+)?)\s*cm\s+d[eao]s?\s+(?:pomada|creme|gel|unguento)\b/g, ' $1cm ');
    t = t.replace(/\b(?:no\s+)?saco conjuntival(?:\s+do\s+olho\s+(direito|esquerdo|afetado))?/g, (m, l) => ` oft ${brace(`No saco conjuntival${l ? ` do olho ${l}` : ''}`)}`);
    t = t.replace(/\b(?:em\s+)?cada\s+(olho|ouvido|orelha)\b/g, (m, o) => `${o === 'olho' ? ' oft ' : ' oto '}${brace(`Em cada ${o}`)}`);
    t = t.replace(/\b(?:em\s+|nos\s+)?(?:ambos\s+os|dois|ambas\s+as|as\s+duas)\s+(olhos|ouvidos|orelhas)\b/g, (m, o) => `${o === 'olhos' ? ' oft ' : ' oto '}${brace(`Em ambos os ${o === 'orelhas' ? 'ouvidos' : o}`)}`);
    t = t.replace(/\b(olho|ouvido|orelha)\s+(direit[oa]|esquerd[oa]|afetad[oa])\b/g, (m, o, l) => `${o === 'olho' ? ' oft ' : ' oto '}${brace(`${o === 'orelha' ? 'Na' : 'No'} ${o} ${l}`)}`);
    t = t.replace(/\b(?:na|no|em)\s+(?:regiao|area|local|lesao|pele)\s+afetad[oa]\b|\b(?:regiao|area)\s+afetad[oa]\b|\blocal afetado\b/g, () => ` top ${brace('Na região afetada')}`);
    if (/\b(?:inalar|nebulizar)\b/.test(` ${SEM(texto)} `) && !/\b(?:vo|sc|im|iv|inal)\b/.test(t)) t += ' inal ';
    t = t.replace(/[;]/g, ' ').replace(/\s+/g, ' ');
    t = t.replace(VERBOS, ' ');
    // números por extenso → algarismos ("uma vez", "duas vezes", "1 comprimido e meio")
    t = t.replace(new RegExp(`\\b(\\d+)\\s*(${UNID})\\s+e\\s+meio\\b`, 'g'), (m, n, u) => `${n},5 ${u}`).replace(/\b(\d+)\s+e\s+meio\b/g, (m, n) => `${n},5`).replace(/\bmeio\b|\bmeia\b/g, '0,5');
    t = t.replace(new RegExp(`\\b(${NP})\\b(?=\\s+(?:vezes?|dias?|semanas?|meses|mes|horas?|${UNID}))`, 'g'), (m, w) => String(NUM_PALAVRA[w]));
    // medida caseira, dose por peso/superfície e infusão
    t = t.replace(/\bx[ií]caras?\s+(?:de\s+)?cha\b/g, ' xcha ').replace(/\bx[ií]caras?\s+(?:de\s+)?cafe\b/g, ' xcafe ').replace(/\bcolh(?:er|eres)\s+(?:de\s+)?sobremesa\b/g, ' csobr ').replace(/\bcopos?\s+(?:de\s+)?(?:agua\s+)?(?=\d|$)/g, ' copo ').replace(/\bcolh(?:er|eres)\s+(?:de\s+)?sopa\b/g, ' csopa ').replace(/\bcolh(?:er|eres)\s+(?:de\s+)?cha\b/g, ' ccha ');
    t = t.replace(/(\d)\s*mg\s*\/\s*m(?:2|²)(?![\w²])/g, '$1mg/m2').replace(/\bpor\s+dose\b/g, ' ').replace(/\b(\d+(?:,\d+)?)\s*(mg|ml|mcg|g|ui|gotas?|gts?)\s*\/\s*kg\s*\/\s*dia\b/g, (m, n, u) => ` ${n}${u === 'mg' ? 'mg' : u}/kg/dia `);
    t = t.replace(/\bdividid[oa]s?\s+em\s+(\d{1,2})\s+doses?\b/g, ' $1x/dia ').replace(/\b(\d+(?:,\d+)?)\s*(mg|ml|mcg|g|ui|gotas?|gts?)\s*\/\s*kg\b(?!\s*\/\s*dia)/g, (m, n, u) => ` ${n}${u.replace(/^gotas?$/, 'gotas')}/kg `);
    t = t.replace(/\b(\d+(?:,\d+)?)\s*(ml|mg)\s*\/\s*h(?:ora)?\b/g, ' $1$2/h ').replace(/\b(\d+(?:,\d+)?)\s*mcg\s*\/\s*kg\s*\/\s*min(?:uto)?\b/g, ' $1mcg/kg/min ').replace(/\bem\s+infusao\s+continua\b|\binfusao\s+continua\b|\bem\s+bomba\s+de\s+infusao\b/g, ' ');
    // diluição e tempo de infusão viram observação
    t = t.replace(/\bdilu[a-z]*\s+em\s+(\d+)\s*ml(?:\s+de\s+(soro fisiologico|soro glicosado|agua destilada|ringer lactato|glicose a 5%))?/g, (m, n, d) => brace(`diluído em ${n} mL${d ? ` de ${({ 'soro fisiologico': 'soro fisiológico', 'agua destilada': 'água destilada', 'ringer lactato': 'Ringer lactato' })[d] || d}` : ''}`));
    t = t.replace(/\binfundir\s+em\s+(\d+)\s*(minutos?|min|horas?|h)\b/g, (m, n, u) => brace(`infundir em ${n} ${/^m/.test(u) ? 'minutos' : n === '1' ? 'hora' : 'horas'}`));
    // vias
    t = t.replace(/\b(?:por |pela |na |via )+(?:via )?(oral|subcutanea|intramuscular|intravenosa|endovenosa|sublingual|topica|oftalmica|otologica|nasal|inalatoria|retal|vaginal|transdermica)\b/g, (m, v) => ` ${VIAS[v]} `);
    t = t.replace(/\b(oral|subcutanea|intramuscular|intravenosa|endovenosa|sublingual|topica|oftalmica|otologica|retal|vaginal|transdermica)\b/g, (m, v) => ` ${VIAS[v]} `);
    t = t.replace(/\b(?:em cada olho|nos? olhos?|em ambos os olhos|olho|olhos)\b/g, ' oft ').replace(/\b(?:em cada ouvido|nos? ouvidos?|ouvido|ouvidos)\b/g, ' oto ')
        .replace(/\b(?:em cada narina|nas? narinas?|narina|narinas)\b/g, ' nasal ').replace(/\b(?:na pele|no local|na lesao|nas lesoes|sobre a pele|local)\b/g, ' top ');
    // frequência por intervalo: "de 8 em 8 horas", "8/8 horas", "a cada 8 horas", "de 8 horas"
    t = t.replace(/\b(?:de |a cada |cada )?(\d{1,2})\s*(?:em|\/)\s*\1\s*h(?:oras?)?\b/g, ' $1/$1h ')
        .replace(/\b(?:a cada|cada|de)\s+(\d{1,2})\s*h(?:oras?)?\b/g, ' $1/$1h ');
    // frequência por vezes ao dia
    t = t.replace(/\b(\d{1,2})\s*(?:vezes?|x)\s*(?:ao|por|no|\/)\s*dia\b/g, ' $1x/dia ').replace(/\b(\d{1,2})\s*(?:vezes?|x)\s*(?:na|por|\/)\s*semana\b/g, ' $1x/sem ').replace(/\b(?:1 vez|uma vez)\s*(?:na|por)\s*semana\b/g, ' 1x/sem ')
        .replace(/\b(?:1 vez|uma vez)\s*(?:ao|por|no)\s*dia\b/g, ' 1x/dia ').replace(/\b(\d{1,2})\s*x\s*dia\b/g, ' $1x/dia ');
    t = t.replace(/\b(?:durante|por)\s+(?:os\s+)?pr[oó]ximos?\s+(\d+)\s*(dias?|semanas?|meses)\b/g, ' $1$2 ').replace(/\b(?:di[aá]ri[oa]s|diariamente|todo dia|todos os dias)\b/g, ' 1x/dia ').replace(/\b(?:semanalmente|uma vez por semana)\b/g, ' 1x/sem ');
    // duração
    t = t.replace(/\b(?:por|durante|pelo prazo de|pelo periodo de)\s+(\d+)\s*(dias?|semanas?|meses|mes)\b/g, ' $1$2 ');
    t = t.replace(/\b(\d+)\s+(dias?|semanas?|meses|mes)\b/g, ' $1$2 ');
    // condição e momento
    t = t.replace(/\b(?:em caso de|caso (?:haja|tenha|apresente)|se houver|se tiver|se apresentar|quando houver|quando tiver|quando)\s+/g, ' se ');
    t = t.replace(/\b(?:se|caso)\s+necessario\b|\bsos\b|\bquando necessario\b|\ba criterio\b/g, ' sos ');
    t = t.replace(/\b(?:apos|depois d[aoe]s?)\s+(?:as\s+)?refeicoes\b/g, ' apos ').replace(/\bantes d[aoe]s?\s+(?:as\s+)?refeicoes\b/g, ' antes ');
    t = t.replace(/\b(?:em jejum|jejum)\b/g, ' jejum ').replace(/\bao deitar\b/g, ' hs ').replace(/\b(?:pela|de) manha\b/g, ' manha ').replace(/\b(?:a|de|durante a) noite\b/g, ' noite ');
    t = t.replace(/\buso continuo(?:\s+ou\s+continuado)?\b|\bcontinuamente\b|\bcontinuo\b/g, ' uc ');
    // várias fases: "depois", "em seguida", "a seguir"
    t = t.replace(/[,]?\s*\b(?:depois|em seguida|a seguir|seguido de|apos isso)\b[,]?/g, ' > ');
    // doses por horário: "1 comprimido de manhã e 2 à noite" → "1comprimido manha + 2comprimido noite"
    const reHor = new RegExp(`(\\d+(?:,\\d+)?)\\s*(${UNID})?\\s*(?:pela |de |no |na |a |ao |as )?(${HORARIO})\\b`, 'g');
    const reVia = /\b(vo|sc|im|iv|sl|top|oft|oto|nasal|inal|vr|vag|transd)\b/;
    const rota = (t.match(reVia) || [])[0] || '';
    const tSemVia = rota ? t.replace(new RegExp(`\\b${rota}\\b`, 'g'), ' ') : t;
    const achados = [...tSemVia.matchAll(reHor)];
    if (achados.length >= 2 && !/\d\/\d+h|\dx\/|>/.test(t)) {
        let ultima = '';
        const partes = achados.map((m, i) => { ultima = m[2] || ultima; return `${m[1]}${m[2] ? ` ${m[2]}` : (ultima ? ` ${ultima}` : '')}${i === 0 && rota ? ` ${rota}` : ''} ${m[3] === 'deitar' ? 'hs' : m[3]}`; });
        t = `${partes.join(' + ')} ${tSemVia.replace(reHor, ' ')}`;
    }
    // condição escrita por extenso ("se dor ou febre") vira texto livre protegido: ?{dor ou febre}
    t = t.replace(/(?:^|\s)se\s+((?!necessario)[a-z]+(?:\s+(?:ou|e|de|do|da|ao|a|no|na)\s+[a-z]+){0,3})(?=\s*(?:,|>|$|\d|uc\b|sos\b))/g, (m, c) => ` ${protegerChaves(`?{${c.trim()}}`)} `);
    // limpa palavras de ligação; o que sobra é mostrado ao médico
    t = t.replace(/,(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
    const comando = t.split(' ').filter((w) => !SOBRA.has(w)).join(' ').replace(/\s+/g, ' ').trim();
    const resultado = parseFases(comando);
    const completo = !!resultado.posologias.length && !resultado.desconhecidos.length && !resultado.erros.length;
    // a linha mostrada ao médico leva as observações entre chaves (a forma interna §hex§ é só do processamento)
    const legivel = comando.replace(/(#|\?|\bse|\bmomento)?§([0-9a-f]*)§/g, (m, pre, hex) => `${pre || ''}{${decodeURIComponent(hex.replace(/(..)/g, '%$1'))}}`);
    return { comando: legivel, resultado, completo, desconhecidos: resultado.desconhecidos };
}
