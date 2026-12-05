// Lê modelos de prescrição escritos em LINHAS compactas (mais fáceis de revisar que objetos) e devolve o mesmo formato de
// public/src/data/modelosPrescricao.js. Sem Firebase.
// Linha: "ativo | título | indicação | apresentação | dose | via | frequência | duração | momento | condição | alerta"
//   dose        "1 comprimido", "5 mL", "40 mg"; pediatria por peso: "ml/kg:X:CONC:MAX" (X mg/kg por dose, CONC mg/mL, MAX mg)
//   via         oral, sl, im, ev, sc, top, oft, oto, nasal, inal, retal, vag, transd
//   frequência  "8h" (de 8/8 h), "2x" (vezes ao dia), "1x/sem", "1x/mes", "unica", "prn"
//   duração     "7d", "2s" (semanas), "1m" (meses), "c" (uso contínuo)
//   momento     jejum, antes, apos, manha, noite, deitar (ou texto livre); "-" = nenhum
//   condição    dor, febre, nausea, colica, prurido, falta_ar (ou texto livre, ex.: "se enxaqueca"); "-" = nenhuma
//   alerta      lembrete ao médico; "-" = nenhum
const VIAS = { oral: 'oral', sl: 'sublingual', im: 'intramuscular', ev: 'intravenosa', sc: 'subcutanea', top: 'topica', oft: 'oftalmica', oto: 'otologica', nasal: 'nasal', inal: 'inalatoria', retal: 'retal', vag: 'vaginal', transd: 'transdermica' };
const MOMENTOS = { jejum: 'jejum', antes: 'antes_refeicoes', apos: 'apos_refeicoes', manha: 'manha', noite: 'noite', deitar: 'ao_deitar' };
const FONTE = 'Posologia usual da bula do medicamento de referência e do Formulário Terapêutico Nacional (RENAME); trecho ainda não copiado';

const vazio = (s) => !s || s === '-';

function dose(texto) {
    const t = texto.trim();
    if (t.startsWith('ml/kg:')) {
        const [, x, conc, max] = t.split(':');
        return { qty: '${' + `piso(arredondar(min(${x}*peso, ${max})/${conc}*10, 6))/10` + '}', unit: 'mL', formula_meta: { template: 'ml_conc', params: { x, max, conc } } };
    }
    const m = t.match(/^([\d.,]+)\s+(.+)$/);
    if (!m) throw new Error(`dose inválida: ${texto}`);
    return { qty: m[1], unit: m[2] };
}

function frequencia(t) {
    if (t === 'unica') return { kind: 'once', value: '' };
    if (t === 'prn') return { kind: 'prn', value: '' };
    let m = t.match(/^(\d+)h$/); if (m) return { kind: 'interval', value: m[1] };
    m = t.match(/^(\d+)x$/); if (m) return { kind: 'daily', value: m[1] };
    m = t.match(/^(\d+)x\/sem$/); if (m) return { kind: 'weekly', value: m[1] };
    m = t.match(/^(\d+)x\/mes$/); if (m) return { kind: 'monthly', value: m[1] };
    throw new Error(`frequência inválida: ${t}`);
}

function duracao(t) {
    if (vazio(t)) return null;
    if (t === 'c') return { value: '', unit: 'continuo' };
    const m = t.match(/^(\d+)([dsm])$/);
    if (!m) throw new Error(`duração inválida: ${t}`);
    return { value: m[1], unit: { d: 'dias', s: 'semanas', m: 'meses' }[m[2]] };
}

/** Converte linhas em modelos. `publico`: 'adulto' | 'pediatrico'. Os ids seguem "ativo.publico.n". */
export function expandirLinhas(linhas, publico, contagem = {}, lote = 3) {
    return linhas.map((linha) => {
        const c = linha.split('|').map((s) => s.trim());
        if (c.length !== 11) throw new Error(`linha com ${c.length} campos (esperado 11): ${linha}`);
        const [ativo, titulo, indicacao, apresentacao, d, via, freq, dur, mom, cond, alerta] = c;
        if (!VIAS[via]) throw new Error(`via desconhecida "${via}" em ${ativo}`);
        const key = `${ativo}.${publico}`;
        contagem[key] = (contagem[key] || 0) + 1;
        const posology = { dose: dose(d), route: VIAS[via], frequency: frequencia(freq) };
        const du = duracao(dur); if (du) posology.duration = du;
        if (!vazio(mom)) posology.timing = MOMENTOS[mom] || mom;
        if (!vazio(cond)) posology.condition = cond;
        const m = { id: `${key}.${contagem[key]}`, lote, ativo, titulo, publico, indicacao, apresentacao, posology };
        if (!vazio(alerta)) m.alerta = alerta;
        return { ...m, fonte: FONTE, trecho: null, status: 'a_conferir' };
    });
}
