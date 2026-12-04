// Interpretador da posologia escrita por extenso ("Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias, após as refeições")
// para a linha da barra de comando ("1comprimido vo 8/8h 7d apos"). Só regras de texto, sem IA e sem Firebase.
// Nada é adivinhado em silêncio: palavras que não são reconhecidas continuam na linha, e a barra de comando as mostra como
// "Não entendi" e não deixa aplicar até o médico corrigir. Quem usa mostra o resultado ao médico antes de aplicar.
import { parseFases } from './fasesPosologia.js';

const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const NUM_PALAVRA = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
const NP = Object.keys(NUM_PALAVRA).join('|');
const VIAS = {
    oral: 'vo', 'via oral': 'vo', subcutanea: 'sc', intramuscular: 'im', intravenosa: 'iv', endovenosa: 'iv', sublingual: 'sl', topica: 'top', oftalmica: 'oft',
    otologica: 'oto', nasal: 'nasal', inalatoria: 'inal', retal: 'vr', vaginal: 'vag', transdermica: 'transd',
};
const UNID = 'comprimidos?|capsulas?|gotas?|ml|mg|g|mcg|ui|ampolas?|saches?|supositorios?|adesivos?|jatos?|puffs?|aplicacoes?|aplicacao';
const HORARIO = 'manha|cafe da manha|cafe|almoco|tarde|jantar|noite|deitar';
const VERBOS = /\b(tomar|tome|aplicar|aplique|usar|use|administrar|ingerir|fazer|faca|instilar|pingar|passar|inalar|nebulizar)\b/g;
const SOBRA = new Set(['via', 'as', 'os', 'o', 'a', 'ao', 'aos', 'no', 'na', 'nos', 'nas', 'pelo', 'pelos', 'das', 'do', 'dos', 'da', 'de', 'dose', 'doses', 'horas', 'hora', 'vezes', 'vez', 'dia', 'dias_', 'por', 'cada', 'e', 'durante', 'total', 'um', 'uma']);

/**
 * @param {string} texto posologia escrita por extenso
 * @returns {{ comando: string, resultado: object, completo: boolean, desconhecidos: string[] }}
 *   `comando` = linha para a barra de comando; `resultado` = parseFases(comando); `completo` = sem dúvida e sem erro.
 */
export function interpretarPosologia(texto) {
    let t = ` ${SEM(texto)} `;
    t = t.replace(/[;]/g, ' ').replace(/\s+/g, ' ');
    t = t.replace(VERBOS, ' ');
    // números por extenso → algarismos ("uma vez", "duas vezes", "1 comprimido e meio")
    t = t.replace(/\b(\d+)\s+e\s+meio\b/g, (m, n) => `${n},5`).replace(/\bmeio\b|\bmeia\b/g, '0,5');
    t = t.replace(new RegExp(`\\b(${NP})\\b(?=\\s+(?:vezes?|dias?|semanas?|meses|mes|horas?|${UNID}))`, 'g'), (m, w) => String(NUM_PALAVRA[w]));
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
    t = t.replace(/\b(?:diariamente|todo dia|todos os dias)\b/g, ' 1x/dia ').replace(/\b(?:semanalmente|uma vez por semana)\b/g, ' 1x/sem ');
    // duração
    t = t.replace(/\b(?:por|durante|pelo prazo de|pelo periodo de)\s+(\d+)\s*(dias?|semanas?|meses|mes)\b/g, ' $1$2 ');
    t = t.replace(/\b(\d+)\s+(dias?|semanas?|meses|mes)\b/g, ' $1$2 ');
    // condição e momento
    t = t.replace(/\b(?:em caso de|caso (?:haja|tenha|apresente)|se houver|se tiver|se apresentar|quando houver|quando tiver|quando)\s+/g, ' se ');
    t = t.replace(/\b(?:se|caso)\s+necessario\b|\bsos\b|\bquando necessario\b|\ba criterio\b/g, ' sos ');
    t = t.replace(/\b(?:apos|depois d[aoe]s?)\s+(?:as\s+)?refeicoes\b/g, ' apos ').replace(/\bantes d[aoe]s?\s+(?:as\s+)?refeicoes\b/g, ' antes ');
    t = t.replace(/\b(?:em jejum|jejum)\b/g, ' jejum ').replace(/\bao deitar\b/g, ' hs ').replace(/\b(?:pela|de) manha\b/g, ' manha ').replace(/\b(?:a|de|durante a) noite\b/g, ' noite ');
    t = t.replace(/\buso continuo(?:\s+ou\s+continuado)?\b|\bcontinuamente\b|\bcontinuo\b/g, ' uc ');
    // doses por horário: "1 comprimido de manhã e 2 à noite" → "1comprimido manha + 2comprimido noite"
    const reHor = new RegExp(`(\\d+(?:,\\d+)?)\\s*(${UNID})?\\s*(?:pela |de |no |na |a |ao |as )?(${HORARIO})\\b`, 'g');
    const reVia = /\b(vo|sc|im|iv|sl|top|oft|oto|nasal|inal|vr|vag|transd)\b/;
    const rota = (t.match(reVia) || [])[0] || '';
    const tSemVia = rota ? t.replace(new RegExp(`\\b${rota}\\b`, 'g'), ' ') : t;
    const achados = [...tSemVia.matchAll(reHor)];
    if (achados.length >= 2 && !/\d\/\d+h|\dx\//.test(t)) {
        let ultima = '';
        const partes = achados.map((m, i) => { ultima = m[2] || ultima; return `${m[1]}${m[2] ? ` ${m[2]}` : (ultima ? ` ${ultima}` : '')}${i === 0 && rota ? ` ${rota}` : ''} ${m[3] === 'deitar' ? 'hs' : m[3]}`; });
        t = `${partes.join(' + ')} ${tSemVia.replace(reHor, ' ')}`;
    }
    // várias fases: "depois", "em seguida", "a seguir"
    t = t.replace(/[,]?\s*\b(?:depois|em seguida|a seguir|seguido de|apos isso)\b[,]?/g, ' > ');
    // condição escrita por extenso ("se dor ou febre") vira texto livre protegido: ?{dor ou febre}
    t = t.replace(/(?:^|\s)se\s+((?!necessario)[a-z]+(?:\s+(?:ou|e|de|do|da|ao|a)\s+[a-z]+){0,3})(?=\s*(?:,|>|$|\d|uc\b|sos\b))/g, (m, c) => ` ?{${c.trim()}} `);
    // limpa palavras de ligação; o que sobra é mostrado ao médico
    t = t.replace(/,(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
    const comando = t.split(' ').filter((w) => !SOBRA.has(w)).join(' ').replace(/\s+/g, ' ').trim();
    const resultado = parseFases(comando);
    const completo = !!resultado.posologias.length && !resultado.desconhecidos.length && !resultado.erros.length;
    return { comando, resultado, completo, desconhecidos: resultado.desconhecidos };
}
