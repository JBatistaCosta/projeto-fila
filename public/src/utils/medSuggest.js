// src/utils/medSuggest.js
// Sugestão de via e de unidade da dose a partir da forma farmacêutica/apresentação do medicamento escolhido.
// É só uma SUGESTÃO: a tela marca as opções com ★ e o médico confirma; nada entra no texto sozinho.
// Valores iguais aos de ROUTES e DOSE_UNITS (utils/posology.js).

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Regras em ordem (a primeira que casar vale). `re`: sobre "forma + apresentação" sem acento.
 * `routes`: vias possíveis (a primeira é a principal); `unit`: unidade da dose.
 */
const RULES = [
    // injetáveis: a via depende do medicamento, então todas as possíveis ficam em destaque
    { re: /injet|ampola|liofiliz|frasco-ampola|\bsolucao para infusao|infusao/, routes: ['intravenosa', 'intramuscular', 'subcutanea'], unit: 'ampola', label: 'injetável' },
    { re: /oftalm.*(pomada|gel|creme)|(pomada|gel|creme).*oftalm/, routes: ['oftalmica'], unit: 'aplicação', label: 'pomada oftálmica' },
    { re: /oftalm|colirio/, routes: ['oftalmica'], unit: 'gota', label: 'colírio / solução oftálmica' },
    { re: /otolog|\botic/, routes: ['otologica'], unit: 'gota', label: 'solução otológica' },
    { re: /nasal/, routes: ['nasal'], unit: 'jato', label: 'nasal', unitIf: [{ re: /gota/, unit: 'gota' }] },
    { re: /aerossol|aerosol|inalat|inalacao|nebuliz|po para inal/, routes: ['inalatoria_oral'], unit: 'jato', label: 'inalatório', unitIf: [{ re: /capsula/, unit: 'cápsula' }, { re: /nebuliz|solucao para inal/, unit: 'mL' }] },
    { re: /transderm|adesivo/, routes: ['transdermica'], unit: 'adesivo', label: 'adesivo transdérmico' },
    { re: /supositorio/, routes: ['retal'], unit: 'supositório', label: 'supositório' },
    { re: /ovulo|vaginal/, routes: ['vaginal'], unit: 'aplicação', label: 'vaginal' },
    { re: /sublingual/, routes: ['sublingual'], unit: 'comprimido', label: 'sublingual' },
    { re: /pomada|creme|gel\b|locao|pasta|emulsao topica|topic|spray cutaneo|solucao cutanea|shampoo/, routes: ['topica'], unit: 'aplicação', label: 'uso tópico' },
    { re: /xarope|suspensao|emulsao oral|elixir/, routes: ['oral'], unit: 'mL', label: 'líquido oral' },
    { re: /gotas|solucao oral/, routes: ['oral'], unit: 'gota', label: 'gotas orais', unitIf: [{ re: /solucao oral(?!.*gota)/, unit: 'mL' }] },
    { re: /sache|granulado|efervescente/, routes: ['oral'], unit: 'sachê', label: 'sachê / pó oral', unitIf: [{ re: /comprimido efervescente/, unit: 'comprimido' }] },
    { re: /capsula/, routes: ['oral'], unit: 'cápsula', label: 'cápsula' },
    { re: /comprimido|drageia|pastilha|tablete/, routes: ['oral'], unit: 'comprimido', label: 'comprimido' },
];

/**
 * @param {{ form?: string, presentation?: string }} med
 * @returns {{ routes: string[], unit: string, label: string } | null}  null quando nada casa
 */
export function suggestAdministration({ form = '', presentation = '' } = {}) {
    const text = norm(`${form} ${presentation}`);
    if (!text.trim()) return null;
    for (const r of RULES) {
        if (!r.re.test(text)) continue;
        let unit = r.unit;
        for (const alt of r.unitIf || []) if (alt.re.test(text)) { unit = alt.unit; break; }
        return { routes: [...r.routes], unit, label: r.label };
    }
    return null;
}
