// Candidatos do catálogo para uma medicação lida de outro sistema (puro, sem Firestore: recebe os resultados da busca).
import { normalizeText } from './medFuzzy.js';
import { buildMedDisplay, formatConcentration } from './medDisplay.js';
import { formatBrandName } from './medicalName.js';

const numeros = (s) => (String(s ?? '').match(/\d+(?:[.,]\d+)?/g) || []).map((n) => String(parseFloat(n.replace(',', '.'))));
const mesmoConjunto = (a, b) => a.length === b.length && a.every((n) => b.includes(n));

/**
 * @param {{ nome: string, concentracao: string }} it  medicação lida
 * @param {Array<{source: string, id: string, data: Object}>} resultados  retorno da busca do catálogo
 * @param {{ resolveControlType: Function, formatMedicalName?: Function, max?: number }} deps
 * @returns {Array<{ label: string, auto: boolean, vinculo: { name, display, catalog } }>}
 *   `auto`: nome (todas as palavras) e números da concentração conferem; só o primeiro assim vem marcado.
 */
export function candidatosDoCatalogo(it, resultados, { resolveControlType, formatMedicalName = (s) => s, max = 8 } = {}) {
    const palavras = normalizeText(it.nome).split(' ').filter((w) => w.length >= 3 && !['de', 'do', 'da'].includes(w));
    const numerosLidos = numeros(it.concentracao);
    const lista = (resultados || []).map(({ source, id, data: v }) => {
        const marca = v.trade_name ? formatBrandName(v.trade_name) : formatMedicalName(v.name || '');
        const conc = formatConcentration((v.concentration || '').trim());
        const forma = (v.form || '').trim();
        const nomeTexto = normalizeText([v.name, v.trade_name, ...(v.substances_detailed || []).map((s) => s?.name)].filter(Boolean).join(' '));
        const nomeConfere = palavras.length > 0 && palavras.every((p) => nomeTexto.includes(p));
        // 500 mg (comprimido) não é 500 mg/mL (solução): precisa bater também se é "por volume"
        const porVolume = (t) => /\//.test(String(t ?? ''));
        const concConfere = numerosLidos.length > 0 && mesmoConjunto(numerosLidos, numeros(v.concentration))
            && porVolume(it.concentracao) === porVolume(v.concentration);
        // sem concentração no texto (Memed: só marca e forma): confere pela forma, e só vale se for a única
        const formaBate = !!it.forma && normalizeText(forma).startsWith(normalizeText(it.forma).split(' ')[0]);
        const formaConfere = numerosLidos.length === 0 && formaBate;
        return {
            conf: nomeConfere && (concConfere ? (!it.forma || formaBate) : formaConfere),
            semConc: numerosLidos.length === 0,
            peso: (nomeConfere ? 2 : 0) + (concConfere || formaConfere ? 1 : 0) + (formaBate ? 1 : 0),
            generico: source === 'generic',
            label: [source === 'generic' ? 'Genérico: ' : '', [marca, conc, forma].filter(Boolean).join(' ')].join(''),
            vinculo: {
                name: [marca, conc, forma].filter(Boolean).join(' '),
                display: buildMedDisplay(v) || null,
                catalog: {
                    id: id || null, source: source || null,
                    registro_anvisa: (v.registro_anvisa || '').trim() || null,
                    control_type: (resolveControlType(v) || '').trim() || null,
                    therapeutic_class: (v.therapeutic_class || '').trim() || null,
                    is_high_alert: !!v.is_high_alert,
                    hospital_only: !!v.hospital_only,
                },
            },
        };
    });
    // melhores primeiro (a ordem da busca vale como desempate)
    // linhas iguais (mesmo texto, registros/embalagens diferentes) aparecem uma vez só
    const vistos = new Set();
    const unicas = lista.filter((c) => (vistos.has(c.label) ? false : vistos.add(c.label)));
    const ordenada = unicas.map((c, i) => ({ c, i })).sort((a, b) => b.c.peso - a.c.peso || b.c.generico - a.c.generico || a.i - b.i).map(({ c }) => c).slice(0, max);
    // sem concentração, só marca sozinho se houver um único candidato que confere (várias concentrações = o médico escolhe)
    const unicoConfere = ordenada.filter((c) => c.conf).length === 1;
    let marcado = false;
    return ordenada.map(({ conf, semConc, label, vinculo }) => {
        const auto = conf && !marcado && (!semConc || unicoConfere);
        if (auto) marcado = true;
        return { label, auto, vinculo };
    });
}
