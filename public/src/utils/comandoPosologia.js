// Barra de comando da posologia: lê uma linha digitada ("1cp vo 8/8h 7d", "15mg/kg 6/6h ?febre") e devolve a posologia
// estruturada (mesma da caixa de blocos), os chips reconhecidos e o que não foi entendido. Sem Firebase, só regras de texto.
// Nada é adivinhado em silêncio: o que não é reconhecido volta em `desconhecidos` e a tela não aplica até o médico corrigir.
import { unificaHorarios, ehTokenHorario, fraseHorario } from './horariosTexto.js';
import { normalizePosology, validatePosology, composePosology, durationText, parseFrequencyInput, parseDurationInput, DOSE_UNITS, ROUTES, ehUnidadeInfusao } from './posology.js';
import { buildFormula, dosesPerDay } from './doseFormulas.js';

const SEM = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Apelidos de unidade de dose → valor de DOSE_UNITS. */
const UNIDADES = {
    cp: 'comprimido', comp: 'comprimido', comprimido: 'comprimido', comprimidos: 'comprimido', cpr: 'comprimido',
    cap: 'cápsula', caps: 'cápsula', capsula: 'cápsula', capsulas: 'cápsula',
    ml: 'mL', gt: 'gota', gts: 'gota', gota: 'gota', gotas: 'gota',
    mg: 'mg', g: 'g', mcg: 'mcg', ug: 'mcg', ui: 'UI',
    amp: 'ampola', ampola: 'ampola', ampolas: 'ampola', sache: 'sachê', saches: 'sachê',
    cm: 'cm de pomada', csopa: 'colher de sopa', ccha: 'colher de chá', csobr: 'colher de sobremesa', xcha: 'xícara de chá', xcafe: 'xícara de café', copo: 'copo', copos: 'copo', 'ml/h': 'mL/h', 'mg/h': 'mg/h', 'mcg/kg/min': 'mcg/kg/min',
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
/** Local de aplicação: vira observação ("Em cada olho."). Nomes por extenso de propósito: OD/OE/AD/AE confundem (ISMP). */
const LOCAIS = {
    cadaolho: 'Em cada olho', ambosolhos: 'Em ambos os olhos', olhodir: 'No olho direito', olhoesq: 'No olho esquerdo', olhoafetado: 'No olho afetado',
    cadaouvido: 'Em cada ouvido', ambosouvidos: 'Em ambos os ouvidos', ouvidodir: 'No ouvido direito', ouvidoesq: 'No ouvido esquerdo', ouvidoafetado: 'No ouvido afetado',
    orelhaafetada: 'Na orelha afetada', regiaoafetada: 'Na região afetada', saco: 'No saco conjuntival',
};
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

/** Dose por peso, superfície ou por kg: unidade digitada → modelo do Σ (doseFormulas.js) e unidade do resultado. */
const POR_PESO = {
    'mg/kg': { tpl: 'mgkg_dose', unit: 'mg', rot: 'mg/kg' }, 'mg/kg/dia': { tpl: 'mgkg_dia', unit: 'mg', rot: 'mg/kg/dia' },
    'ml/kg': { tpl: 'mlkg_dose', unit: 'mL', rot: 'mL/kg' }, 'gotas/kg': { tpl: 'gotas_kg', unit: 'gota', rot: 'gotas/kg' }, 'gt/kg': { tpl: 'gotas_kg', unit: 'gota', rot: 'gotas/kg' },
    'mg/m2': { tpl: 'mgm2_dose', unit: 'mg', rot: 'mg/m²' },
    'mcg/kg': { tpl: 'livre', unit: 'mcg', rot: 'mcg/kg', f: (x) => `${x}*peso` }, 'ui/kg': { tpl: 'livre', unit: 'UI', rot: 'UI/kg', f: (x) => `${x}*peso` }, 'g/kg': { tpl: 'livre', unit: 'g', rot: 'g/kg', f: (x) => `${x}*peso` },
};

/** Rótulo curto de uma dose calculada ("15 mg/kg") para mostrar no lugar da fórmula; '' se a dose não é calculada. */
export function rotuloDose(dose) {
    const m = dose?.formula_meta;
    if (!m) return '';
    const x = m.params?.x ?? m.params?.formula;
    const t = Object.values(POR_PESO).find((v) => v.tpl === m.template && (m.template !== 'livre' || v.unit === dose.unit));
    return t && x !== undefined && m.template !== 'livre' ? `${String(x).replace('.', ',')} ${t.rot}` : (t && m.params?.formula ? `${String(m.params.formula).replace('*peso', '').replace('.', ',')} ${t.rot}` : '');
}

/** Reconhece "1", "0,5", "½", "1/2" (+ unidade junto ou separada). Devolve { qty, unit? } ou null. */
function lerDose(tok, proximo) {
    if (['camada', 'finacamada', 'camadafina'].includes(tok)) return { qty: '1', unit: 'fina camada', usou: 1 };
    const m = tok.match(/^(\d+(?:[.,]\d+)?|½|1\/2)\s*([a-z]*(?:\/[a-z0-9]+)*)$/);
    if (!m) return null;
    const qty = m[1] === '½' || m[1] === '1/2' ? '0,5' : num(m[1]);
    const un = m[2] || (proximo && (POR_PESO[proximo] || UNIDADES[proximo]) ? proximo : '');
    const usou = m[2] ? 1 : 2;
    if (!un) return null;
    if (POR_PESO[un]) {
        const t = POR_PESO[un];
        const x = qty.replace(',', '.');
        const params = t.tpl === 'livre' ? { formula: t.f(x) } : { x };
        const formula = buildFormula(t.tpl, params);
        return formula ? { qty: formula, unit: t.unit, formula_meta: { template: t.tpl, params }, usou } : null;
    }
    const u = UNIDADES[un];
    return u ? { qty, unit: u, usou } : null;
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
            if (d) { p.dose = { qty: d.qty, unit: d.unit, ...(d.formula_meta ? { formula_meta: d.formula_meta } : {}) }; marca(d.usou === 2 ? `${t} ${toks[i + 1]}` : t, 'dose'); i += d.usou - 1; continue; }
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
        if (LOCAIS[t]) { p.notes.push(LOCAIS[t]); marca(LOCAIS[t], 'obs'); continue; }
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
    // Defaults que o médico autorizou: manhã, noite e ao deitar sozinhos = 1 vez ao dia; tópico sem dose = "aplicação"
    if (!p.frequency && !p.condition && ['manha', 'noite', 'ao_deitar'].includes(p.timing)) { p.frequency = { kind: 'daily', value: '1' }; marca('1x/dia (pelo horário)', 'frequencia'); }
    if (!p.dose && p.route === 'topica') { p.dose = { qty: '1', unit: 'aplicação' }; marca('aplicação', 'dose'); }
    const infusao = !!p.dose && ehUnidadeInfusao(p.dose.unit);
    if (infusao && !p.notes.some((n) => /infus/i.test(n))) { p.notes.push('em infusão contínua'); marca('infusão contínua', 'obs'); }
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
    if (posology && !posology.frequency && !infusao) erros.push('Falta a frequência (ex.: 8/8h, 2x, sos).');
    if (posology?.dose?.formula_meta?.template === 'mgkg_dia' && !dosesPerDay(posology.frequency)) erros.push('mg/kg/dia precisa da frequência em horas ou vezes ao dia (ex.: 8/8h ou 3x) para dividir a dose.');
    return { posology, chips, desconhecidos, erros, frase: posology ? composePosology(posology) : '' };
}

export const CHIP_ROTULO = { pausa: 'Pausa', dose: 'Dose', via: 'Via', frequencia: 'A cada', duracao: 'Durante', momento: 'Momento', condicao: 'Condição', obs: 'Observação' };
export { DOSE_UNITS, ROUTES };
