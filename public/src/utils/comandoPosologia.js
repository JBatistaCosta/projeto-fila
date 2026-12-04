// Barra de comando da posologia: lê uma linha digitada ("1cp vo 8/8h 7d", "15mg/kg 6/6h ?febre") e devolve a posologia
// estruturada (mesma da caixa de blocos), os chips reconhecidos e o que não foi entendido. Sem Firebase, só regras de texto.
// Nada é adivinhado em silêncio: o que não é reconhecido volta em `desconhecidos` e a tela não aplica até o médico corrigir.
import { unificaHorarios, ehTokenHorario, fraseHorario } from './horariosTexto.js';
import { normalizePosology, validatePosology, composePosology, durationText, parseFrequencyInput, parseDurationInput, DOSE_UNITS, ROUTES } from './posology.js';

const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Apelidos de unidade de dose → valor de DOSE_UNITS. */
const UNIDADES = {
    cp: 'comprimido', comp: 'comprimido', comprimido: 'comprimido', comprimidos: 'comprimido', cpr: 'comprimido',
    cap: 'cápsula', caps: 'cápsula', capsula: 'cápsula', capsulas: 'cápsula',
    ml: 'mL', gt: 'gota', gts: 'gota', gota: 'gota', gotas: 'gota',
    mg: 'mg', g: 'g', mcg: 'mcg', ug: 'mcg', ui: 'UI',
    amp: 'ampola', ampola: 'ampola', ampolas: 'ampola', sache: 'sachê', saches: 'sachê',
    sup: 'supositório', supositorio: 'supositório', adesivo: 'adesivo', jato: 'jato', jatos: 'jato', puff: 'jato', aplic: 'aplicação', aplicacao: 'aplicação',
};

/** Apelidos de via → valor de ROUTES. */
const VIAS = {
    vo: 'oral', po: 'oral', oral: 'oral', sl: 'sublingual', sublingual: 'sublingual', im: 'intramuscular', iv: 'intravenosa', ev: 'intravenosa',
    sc: 'subcutanea', top: 'topica', topica: 'topica', oft: 'oftalmica', oftalmica: 'oftalmica', oto: 'otologica', nasal: 'nasal',
    inal: 'inalatoria', inalatoria: 'inalatoria', vr: 'retal', retal: 'retal', vag: 'vaginal', vaginal: 'vaginal', transd: 'transdermica', sng: 'sonda_nasogastrica', sne: 'sonda_nasoenterica',
};

const MOMENTOS = {
    jejum: 'jejum', ac: 'antes_refeicoes', antes: 'antes_refeicoes', pc: 'apos_refeicoes', apos: 'apos_refeicoes', pos: 'apos_refeicoes',
    manha: 'manha', noite: 'noite', hs: 'ao_deitar', deitar: 'ao_deitar',
};

const CONDICOES = { dor: 'dor', febre: 'febre', nausea: 'nausea', colica: 'colica', coceira: 'prurido', prurido: 'prurido' };
const IGNORAR = new Set(['por', 'de', 'em', 'a', 'cada', 'e', 'com', 'x']);

/**
 * Texto livre entre chaves: `{lembrar de jejum}` = observação; `?{dor ou febre}` ou `se {dor ou febre}` = condição;
 * `momento{após o almoço}` = momento da dose. O conteúdo é guardado como está (maiúsculas, acentos, vírgulas, `>`, `+`...)
 * e protegido (vira `§hex§`) para o restante da leitura não separar nem mudar as palavras. Pode ser chamada de novo sem efeito.
 */
const paraHex = (t) => Array.from(new TextEncoder().encode(t), (b) => b.toString(16).padStart(2, '0')).join('');
const deHex = (h) => new TextDecoder().decode(Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16)));
export function protegerChaves(texto) {
    return String(texto ?? '').replace(/(?:(^|\s)(se|momento)\s*|([#?]))?\{([^{}]*)\}/gi, (m, esp, pal, sim, conteudo) => {
        const c = conteudo.trim();
        if (!c) return ' ';
        return `${esp || ' '}${(pal || '').toLowerCase()}${sim || ''}§${paraHex(c)}§ `;
    });
}
const CHAVE = /^(#|\?|se|momento)?§([0-9a-f]*)§$/;

const num = (s) => String(s).replace('.', ',');

/** Reconhece "1", "0,5", "½", "1/2" (+ unidade junto ou separada). Devolve { qty, unit? } ou null. */
function lerDose(tok, proximo) {
    const m = tok.match(/^(\d+(?:[.,]\d+)?|½|1\/2)\s*([a-z]*)$/);
    if (!m) return null;
    const qty = m[1] === '½' || m[1] === '1/2' ? '0,5' : num(m[1]);
    if (m[2]) {
        const u = UNIDADES[m[2]];
        return u ? { qty, unit: u, usou: 1 } : null;
    }
    const u = proximo && UNIDADES[proximo];
    return u ? { qty, unit: u, usou: 2 } : null;
}

function lerFrequencia(tok) {
    if (['sos', 'prn', 'necessario', 'necessidade'].includes(tok)) return { kind: 'prn', value: '' };
    if (['du', 'unica'].includes(tok)) return { kind: 'once', value: '' };
    let m = tok.match(/^q?(\d{1,2})\/\1h?$/) || tok.match(/^q(\d{1,2})h?$/) || tok.match(/^(\d{1,2})h$/);
    if (m) return parseFrequencyInput(`${m[1]}h`);
    if (/^\d{1,2}x(\/(dia|sem|mes))?$/.test(tok) || ['semanal', 'mensal'].includes(tok)) return parseFrequencyInput(tok);
    return null;
}

function lerDuracao(tok) {
    if (['uc', 'continuo', 'continuado'].includes(tok)) return { value: '', unit: 'continuo' };
    const m = tok.match(/^\/?(\d{1,4})(d|dia|dias|s|sem|semana|semanas|m|mes|meses)$/);
    return m ? parseDurationInput(`${m[1]}${m[2]}`) : null;
}

/**
 * @param {string} texto linha digitada
 * @returns {{ posology: object|null, chips: {texto:string,tipo:string}[], desconhecidos: string[], erros: string[], frase: string }}
 */
export function parseComando(texto, base = null) {
    texto = protegerChaves(texto);
    const bruto = unificaHorarios(SEM(texto)).replace(/,(?!\d)/g, ' ').replace(/(\d)\s+(dias?|semanas?|meses|mes)\b/g, '$1$2').replace(/\s*\/\s*(?=\d)/g, '/').replace(/\bdose unica\b/g, 'du').replace(/\buso continuo\b/g, 'uc').replace(/\bse necessario\b/g, 'sos').replace(/\bapos refeicoes?\b/g, 'apos').replace(/\bantes (das )?refeicoes?\b/g, 'antes').replace(/\bao deitar\b/g, 'hs').replace(/\bpela manha\b/g, 'manha').replace(/\bem jejum\b/g, 'jejum').replace(/\s+/g, ' ').trim();
    const toks = bruto ? bruto.split(' ') : [];
    const p = { notes: [] };
    const chips = [], desconhecidos = [];
    const marca = (t, tipo) => chips.push({ texto: t, tipo });

    for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (!p.dose && (t === 'pausa' || t === 'pausar' || t === 'suspender')) { p.dose = { qty: '0', unit: 'comprimido' }; marca(t, 'pausa'); continue; }
        if (!p.dose) {
            const d = lerDose(t, toks[i + 1]);
            if (d) { p.dose = { qty: d.qty, unit: d.unit }; marca(d.usou === 2 ? `${t} ${toks[i + 1]}` : t, 'dose'); i += d.usou - 1; continue; }
        }
        const ch = t.match(CHAVE);
        if (ch) {
            const livre = deHex(ch[2]);
            if (!ch[1] || ch[1] === '#') { p.notes.push(livre); marca(`{${livre}}`, 'obs'); }
            else if (ch[1] === 'momento') { if (!p.timing) { p.timing = livre; marca(`{${livre}}`, 'momento'); } else desconhecidos.push(`{${livre}}`); }
            else { p.condition = /^(se|quando|caso)\s/i.test(livre) ? livre : `se ${livre}`; marca(`{${livre}}`, 'condicao'); }
            continue;
        }
        if (t.startsWith('#')) { const nota = String(texto).split(/\s+/).find((x) => SEM(x) === t) || t; p.notes.push(nota.slice(1).replace(/_/g, ' ')); marca(t, 'obs'); continue; }
        if (t.startsWith('?') && t.length > 1) { const c = t.slice(1); p.condition = CONDICOES[c] || c.replace(/_/g, ' '); marca(t, 'condicao'); continue; }
        if (t === 'se' && toks[i + 1]) { const c = toks[i + 1]; p.condition = CONDICOES[c] || c; marca(`se ${c}`, 'condicao'); i++; continue; }
        if (VIAS[t] && !p.route) { p.route = VIAS[t]; marca(t, 'via'); continue; }
        if (!p.frequency && /^(?:seg|segundas?|ter|tercas?|qua|quartas?|qui|quintas?|sex|sextas?|sab|sabados?|dom|domingos?)$/.test(t)) {
            const dias = [t];
            while (/^(?:seg|segundas?|ter|tercas?|qua|quartas?|qui|quintas?|sex|sextas?|sab|sabados?|dom|domingos?)$|^e$/.test(toks[i + 1] || '')) { const n = toks[++i]; if (n !== 'e') dias.push(n); }
            const w = parseFrequencyInput(dias.join(' '));
            if (w) { p.frequency = w; marca(dias.join(' '), 'frequencia'); continue; }
            desconhecidos.push(...dias); continue;
        }
        if (!p.frequency && ['alternados', 'alternado', 'alt'].includes(t)) { p.frequency = { kind: 'days', value: '2' }; marca(t, 'frequencia'); continue; }
        const qd = !p.frequency && t.match(/^q(\d{1,2})d$/);
        if (qd) { const w = parseFrequencyInput(`${qd[1]}d`); if (w) { p.frequency = w; marca(t, 'frequencia'); continue; } }
        const f = !p.frequency && lerFrequencia(t);
        if (f) { p.frequency = f; marca(t, 'frequencia'); continue; }
        if (ehTokenHorario(t) && !p.timing) { p.timing = fraseHorario(t); marca(fraseHorario(t), 'momento'); continue; }
        if (MOMENTOS[t] && !p.timing) { p.timing = MOMENTOS[t]; marca(t, 'momento'); continue; }
        const du = !p.duration && lerDuracao(t);
        if (du) { p.duration = du; marca(t, 'duracao'); continue; }
        if (IGNORAR.has(t)) continue;
        desconhecidos.push(t);
    }
    if (base) { p.route ??= base.route; p.frequency ??= base.frequency; p.timing ??= base.timing; }
    if (p.condition && !p.frequency) p.frequency = { kind: 'prn', value: '' };
    const posology = normalizePosology({ ...p, notes: p.notes, note_modes: p.notes.map(() => 'sentence') });
    // Dose zero = PAUSA ("0cp 6d", "pausa 6d"): só a duração importa; sem dose, via nem frequência
    const pausa = !!posology?.dose && Number(String(posology.dose.qty).replace(',', '.')) === 0;
    if (pausa) {
        const e = [];
        if (!posology.duration || posology.duration.unit === 'continuo') e.push('A pausa precisa de duração (ex.: 6d).');
        const frase = e.length ? '' : `Não tomar ${durationText(posology.duration)} (pausa).`;
        return { posology, chips, desconhecidos, erros: e, frase, pausa: true };
    }
    const erros = posology ? validatePosology(posology) : [];
    if (posology && !posology.dose) erros.push('Falta a dose (ex.: 1cp, 5ml, 500mg).');
    if (posology && !posology.route) erros.push('Falta a via (ex.: vo, iv, im, sc, top).');
    if (posology && !posology.frequency) erros.push('Falta a frequência (ex.: 8/8h, 2x, sos).');
    return { posology, chips, desconhecidos, erros, frase: posology ? composePosology(posology) : '' };
}

export const CHIP_ROTULO = { pausa: 'Pausa', dose: 'Dose', via: 'Via', frequencia: 'A cada', duracao: 'Durante', momento: 'Momento', condicao: 'Condição', obs: 'Observação' };
export { DOSE_UNITS, ROUTES };
