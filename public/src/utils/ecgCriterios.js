// ECG de repouso: valores medidos no traçado (em quadradinhos/mm ou em ms e mV) → conversão e CRITÉRIOS NUMÉRICOS da
// Diretriz SBC sobre a Análise e Emissão de Laudos Eletrocardiográficos, 2022 (Arq Bras Cardiol 2022;119(4):638-680, PMC9563889).
// Cada critério cita a seção da diretriz. O resultado é SUGESTÃO "a conferir": o médico escolhe o que aplicar e escreve a impressão.
// Sem conduta. Sem Firebase. Limites ainda não lidos na fonte (p. ex. bloqueio de ramo incompleto, Brugada) ficam de fora.

export const PADRAO_ECG = { papel: true, vel: '25', ganho: '10', sexo: '', idade: '', delta: '', morf: [], v: {} };
/** Morfologia do QRS marcada pelo médico no traçado (bloqueios de ramo, SBC 2022, seções 7.1.1 e 7.1.2). */
export const MORFOLOGIAS_ECG = [
    { id: 'sem_q', grupo: 'BRE', rotulo: 'Ausência de onda q em D1, aVL, V5 e V6' },
    { id: 'r_entalhada', grupo: 'BRE', rotulo: 'Ondas R alargadas, com entalhes ou empastamento, em D1, aVL, V5 e V6' },
    { id: 'r_lenta', grupo: 'BRE', rotulo: 'Onda r de crescimento lento de V1 a V3 (pode haver QS)' },
    { id: 'rsr_v1', grupo: 'BRD', rotulo: 'rSR\' ou rsR\' em V1, com R\' espessada' },
    { id: 's_empastada', grupo: 'BRD', rotulo: 'Onda S empastada em D1, aVL, V5 e V6' },
];
export const VELOCIDADES = ['25', '50'];       // mm/s
export const GANHOS = ['5', '10', '20'];       // mm/mV

/** t: tempo (ms ou quadradinhos), amp: amplitude (mV ou mm), bpm, grau. */
export const CAMPOS_ECG = [
    { id: 'fc', rotulo: 'Frequência cardíaca', t: 'bpm', grupo: 'Ritmo e condução' },
    { id: 'p_dur', rotulo: 'Duração da onda P (D2)', t: 'tempo', grupo: 'Ritmo e condução' },
    { id: 'p_amp', rotulo: 'Amplitude da onda P (a maior)', t: 'amp', grupo: 'Ritmo e condução' },
    { id: 'pr', rotulo: 'Intervalo PR', t: 'tempo', grupo: 'Ritmo e condução' },
    { id: 'eixo_qrs', rotulo: 'Eixo do QRS', t: 'grau', grupo: 'QRS' },
    { id: 'qrs_dur', rotulo: 'Duração do QRS', t: 'tempo', grupo: 'QRS' },
    { id: 'intrin', rotulo: 'Deflexão intrinsecoide em V5 ou V6', t: 'tempo', grupo: 'QRS' },
    { id: 'q_dur', rotulo: 'Maior duração de onda Q', t: 'tempo', grupo: 'QRS' },
    { id: 's_d3', rotulo: 'Onda S em D3', t: 'amp', grupo: 'QRS' },
    { id: 'r_d3', rotulo: 'Onda R em D3', t: 'amp', grupo: 'QRS' },
    { id: 'r_v23', rotulo: 'Maior onda R em V2 ou V3', t: 'amp', grupo: 'QRS' },
    { id: 'qrs_per', rotulo: 'Maior QRS pico a pico (derivações periféricas)', t: 'amp', grupo: 'Voltagem' },
    { id: 'qrs_pre', rotulo: 'Maior QRS pico a pico (precordiais)', t: 'amp', grupo: 'Voltagem' },
    { id: 'r_avl', rotulo: 'Onda R em aVL', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 's_v1', rotulo: 'Onda S em V1', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 'r_v1', rotulo: 'Onda R em V1', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 's_v3', rotulo: 'Onda S em V3', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 's_v4', rotulo: 'Onda S em V4', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 'r_v56', rotulo: 'Maior onda R em V5 ou V6', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 's_v56', rotulo: 'Maior onda S em V5 ou V6', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 's_max', rotulo: 'Maior onda S entre as 12 derivações', t: 'amp', grupo: 'Sobrecarga ventricular' },
    { id: 'qt', rotulo: 'Intervalo QT', t: 'tempo', grupo: 'Repolarização' },
    { id: 'st_supra', rotulo: 'Maior supradesnivelamento de ST (fora de V1-V3)', t: 'amp', grupo: 'Repolarização' },
    { id: 'st_supra_v13', rotulo: 'Maior supradesnivelamento de ST em V1-V3', t: 'amp', grupo: 'Repolarização' },
    { id: 'st_infra', rotulo: 'Maior infradesnivelamento de ST (horizontal ou descendente)', t: 'amp', grupo: 'Repolarização' },
];

const num = (v) => {
    const s = String(v ?? '').trim().replace(',', '.');
    if (!s || !/^\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
};
const numG = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };   // eixo aceita sinal negativo
const arred = (n, c = 1) => { const f = 10 ** c; return Math.round(n * f) / f; };
const virg = (n, c = 1) => String(arred(n, c)).replace('.', ',');

/** Estado do traçado completo e válido. */
export function normalizarEcg(ecg = {}) {
    const e = { ...PADRAO_ECG, v: {} };
    if (ecg.papel === false) e.papel = false;
    if (VELOCIDADES.includes(String(ecg.vel))) e.vel = String(ecg.vel);
    if (GANHOS.includes(String(ecg.ganho))) e.ganho = String(ecg.ganho);
    if (ecg.sexo === 'M' || ecg.sexo === 'F') e.sexo = ecg.sexo;
    if (ecg.delta === 'presente' || ecg.delta === 'ausente') e.delta = ecg.delta;
    if (Array.isArray(ecg.morf)) e.morf = MORFOLOGIAS_ECG.map((x) => x.id).filter((id) => ecg.morf.includes(id));
    const idade = num(ecg.idade); if (idade !== null && idade <= 120) e.idade = String(Math.floor(idade));
    for (const c of CAMPOS_ECG) { const s = String(ecg.v?.[c.id] ?? '').trim().slice(0, 6); if ((c.t === 'grau' ? numG(s) : num(s)) !== null) e.v[c.id] = s; }
    return e;
}

export const temValores = (ecg) => Object.keys(ecg?.v || {}).length > 0;

/** Unidade em que cada tipo de campo é digitado. */
export const unidadeCampo = (ecg, campo) => (campo.t === 'bpm' ? 'bpm' : campo.t === 'grau' ? '°' : campo.t === 'tempo' ? (ecg.papel ? 'quadradinhos' : 'ms') : (ecg.papel ? 'mm' : 'mV'));

/** Quadradinhos de 1 mm → ms (25 mm/s: 40 ms; 50 mm/s: 20 ms). */
export const mmParaMs = (mm, vel = 25) => (mm * 1000) / Number(vel);
/** mm do papel → mV (10 mm/mV: 0,1 mV por mm). */
export const mmParaMv = (mm, ganho = 10) => mm / Number(ganho);

/** Valores convertidos: tempo em ms, amplitude em mV (os demais, como digitados). */
export function valoresPadrao(ecg) {
    const e = normalizarEcg(ecg); const out = {};
    for (const c of CAMPOS_ECG) {
        const n = c.t === 'grau' ? numG(e.v[c.id]) : num(e.v[c.id]); if (n === null) continue;
        if (c.t === 'tempo') out[c.id] = e.papel ? mmParaMs(n, e.vel) : n;
        else if (c.t === 'amp') out[c.id] = e.papel ? mmParaMv(n, e.ganho) : n;
        else out[c.id] = n;
    }
    return out;
}

/** Troca a unidade de entrada convertendo o que já foi digitado. */
export function trocarUnidade(ecg, papel) {
    const e = normalizarEcg(ecg);
    if (e.papel === !!papel) return e;
    const p = valoresPadrao(e);
    const v = {};
    for (const c of CAMPOS_ECG) {
        if (p[c.id] === undefined) continue;
        if (c.t === 'tempo') v[c.id] = String(arred(papel ? (p[c.id] * Number(e.vel)) / 1000 : p[c.id], 2));
        else if (c.t === 'amp') v[c.id] = String(arred(papel ? p[c.id] * Number(e.ganho) : p[c.id], 2));
        else v[c.id] = String(p[c.id]);
    }
    return { ...e, papel: !!papel, v };
}

/** QTc de Bazett (QT / raiz do intervalo RR). A diretriz avisa que Bazett erra abaixo de 60 e acima de 90 bpm. */
export const qtcBazett = (qtMs, fc) => (qtMs > 0 && fc > 0 ? qtMs / Math.sqrt(60 / fc) : null);

const S = (id, orgao, opcao, texto, motivo, fonte) => ({ id, orgao, opcao, texto, motivo, fonte });

/**
 * Aplica os critérios. Devolve:
 *  medidas: valores (ms, mV→ já em unidade do laudo) a gravar nas medidas das estruturas { orgaoId: { medidaId: 'valor' } }
 *  sugestoes: [{ id, orgao, opcao|null, texto, motivo, fonte }]  (opcao null = só informação)
 *  avisos: [texto]
 */
export function analisarEcg(ecgBruto) {
    const ecg = normalizarEcg(ecgBruto);
    const p = valoresPadrao(ecg);
    const mm = (id) => (p[id] === undefined ? null : p[id] * 10);   // mV → mm no padrão de 10 mm/mV, como as tabelas da diretriz
    const sug = []; const avisos = [];
    const medidas = { ritmo: {}, onda_p_pr: {}, eixo: {}, qrs: {}, repolarizacao: {} };
    const ms = (id) => (p[id] === undefined ? null : Math.round(p[id]));
    if (p.fc !== undefined) medidas.ritmo.fc = String(Math.round(p.fc));
    if (ms('p_dur') !== null) medidas.onda_p_pr.p_dur = String(ms('p_dur'));
    if (ms('pr') !== null) medidas.onda_p_pr.pr = String(ms('pr'));
    if (p.eixo_qrs !== undefined && p.eixo_qrs >= 0) medidas.eixo.eixo_qrs = String(Math.round(p.eixo_qrs));
    if (ms('qrs_dur') !== null) medidas.qrs.qrs_dur = String(ms('qrs_dur'));
    if (ms('qt') !== null) medidas.repolarizacao.qt = String(ms('qt'));

    const fc = p.fc;
    if (fc !== undefined) {
        if (fc < 50) sug.push(S('bradi', 'ritmo', 'bradicardia_sinusal', 'Bradicardia sinusal', `FC ${virg(fc, 0)} bpm (< 50 bpm). Confirme que o ritmo é sinusal.`, 'SBC 2022, seção 3.2.3.2'));
        if (fc >= 100) sug.push(S('taqui', 'ritmo', 'taquicardia_sinusal', 'Taquicardia sinusal', `FC ${virg(fc, 0)} bpm (≥ 100 bpm). Confirme que o ritmo é sinusal.`, 'SBC 2022, seção 3.2.3.5'));
    }
    if (p.p_dur !== undefined && p.p_dur >= 120) sug.push(S('bia', 'onda_p_pr', 'bloqueio_interatrial', 'Bloqueio interatrial', `Onda P de ${virg(p.p_dur, 0)} ms (≥ 120 ms). A sobrecarga atrial esquerda também pede intervalo ≥ 40 ms entre os componentes da P, que você avalia no traçado.`, 'SBC 2022, seções 3.2.3.4 e 6.1.1'));
    if (p.p_amp !== undefined && mm('p_amp') > 2.5) sug.push(S('sad', 'onda_p_pr', 'sobrecarga_ad', 'Sobrecarga atrial direita', `Onda P de ${virg(mm('p_amp'))} mm (> 2,5 mm, ou > 0,25 mV).`, 'SBC 2022, seção 6.1.2'));
    if (p.pr !== undefined) {
        if (p.pr > 200) sug.push(S('bav1', 'onda_p_pr', 'bav_1', 'Bloqueio atrioventricular de 1º grau', `PR de ${virg(p.pr, 0)} ms (> 200 ms em adultos, com FC entre 50 e 90 bpm).`, 'SBC 2022, seção 4.1.1.1'));
    }
    // Pré-excitação: PR curto (< 120 ms em adultos, < 90 ms em crianças) com onda delta.
    if (ecg.delta === 'presente') sug.push(S('preex', 'onda_p_pr', 'pre_excitacao', 'Pré-excitação ventricular', `Onda delta presente${p.pr !== undefined ? `, PR de ${virg(p.pr, 0)} ms (< 120 ms em adultos; < 90 ms em crianças)` : ''}.`, 'SBC 2022, seção 4.1.2'));
    else if (ecg.delta === '' && p.pr !== undefined && p.pr < 120) sug.push(S('preex_delta', 'onda_p_pr', null, 'PR curto: avalie a onda delta', `PR de ${virg(p.pr, 0)} ms (< 120 ms em adultos; < 90 ms em crianças). Marque se a onda delta está presente ou ausente para decidir sobre pré-excitação.`, 'SBC 2022, seção 4.1.2'));
    if (p.qrs_dur !== undefined && p.qrs_dur >= 120) {
        // Bloqueios de ramo: QRS ≥ 120 ms mais a morfologia marcada pelo médico (seções 7.1.1 e 7.1.2).
        const mo = new Set(ecg.morf);
        const bre = mo.has('sem_q') && mo.has('r_entalhada'); const brd = mo.has('rsr_v1') && mo.has('s_empastada');
        if (bre) {
            const classico = ecg.sexo && p.qrs_dur >= (ecg.sexo === 'F' ? 130 : 140) && p.intrin !== undefined && p.intrin >= 50;
            sug.push(S('bre', 'qrs', 'bre', 'Bloqueio de ramo esquerdo', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms) sem onda q e com R alargada/entalhada${p.intrin !== undefined ? `; deflexão intrinsecoide de ${virg(p.intrin, 0)} ms (≥ 50 ms em V5-V6)` : ''}${classico ? '. Critérios clássicos atendidos (QRS ≥ 130 ms em mulheres, ≥ 140 ms em homens, e intrinsecoide ≥ 50 ms)' : ''}.`, 'SBC 2022, seção 7.1.1'));
        }
        if (brd) sug.push(S('brd', 'qrs', 'brd', 'Bloqueio de ramo direito', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms) com rSR' em V1 e S empastada em D1, aVL, V5 e V6.`, 'SBC 2022, seção 7.1.2'));
        if (bre && brd) avisos.push('Foram marcadas morfologias de bloqueio de ramo esquerdo e direito ao mesmo tempo: confira o traçado.');
        if (!bre && !brd) sug.push(S('qrs_largo', 'qrs', null, 'QRS alargado', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms). Marque a morfologia vista no traçado (sem q e R entalhada = esquerdo; rSR' em V1 e S empastada = direito) ou escolha o achado à mão.`, 'SBC 2022, seções 7.1.1 e 7.1.2'));
    }
    if (p.eixo_qrs !== undefined && (p.eixo_qrs < -30 || p.eixo_qrs > 90)) sug.push(S('eixo', 'eixo', 'desvio_eixo', 'Desvio do eixo', `Eixo do QRS em ${virg(p.eixo_qrs, 0)}° (faixa normal de −30° a +90°).`, 'SBC 2022, seção 5.1.2'));
    if (p.qrs_per !== undefined && p.qrs_pre !== undefined && p.qrs_per < 0.5 && p.qrs_pre < 1.0) sug.push(S('baixa_v', 'qrs', 'baixa_voltagem', 'Baixa voltagem do QRS', `QRS de ${virg(p.qrs_per * 10)} mm nas periféricas (< 0,5 mV) e de ${virg(p.qrs_pre * 10)} mm nas precordiais (< 1,0 mV).`, 'SBC 2022, seção 11.1.14'));
    if (p.q_dur !== undefined && p.q_dur >= 40) sug.push(S('q', 'qrs', 'q_patologica', 'Onda Q patológica', `Onda Q de ${virg(p.q_dur, 0)} ms (≥ 40 ms). O critério pede 2 derivações contíguas: confirme no traçado.`, 'SBC 2022, seção 8.3'));

    // Bloqueios divisionais do ramo esquerdo (QRS < 120 ms).
    const qrsEstreito = p.qrs_dur === undefined || p.qrs_dur < 120;
    if (p.qrs_dur === undefined && (mm('s_d3') !== null || mm('r_v23') !== null)) avisos.push('Informe a duração do QRS: os bloqueios divisionais exigem QRS < 120 ms.');
    if (qrsEstreito && p.eixo_qrs !== undefined && p.eixo_qrs <= -45 && mm('s_d3') !== null && mm('s_d3') >= 15) sug.push(S('bdas', 'qrs', 'bdas', 'Bloqueio divisional anterossuperior esquerdo', `Eixo em ${virg(p.eixo_qrs, 0)}° (≤ −45°) e S em D3 de ${virg(mm('s_d3'))} mm (≥ 15 mm).`, 'SBC 2022, seção 7.1.3.1'));
    if (qrsEstreito && p.eixo_qrs !== undefined && p.eixo_qrs > 90 && mm('r_d3') !== null && mm('r_d3') > 15) sug.push(S('bdpi', 'qrs', 'bdpi', 'Bloqueio divisional posteroinferior esquerdo', `Eixo em ${virg(p.eixo_qrs, 0)}° (> +90°) e R em D3 de ${virg(mm('r_d3'))} mm (> 15 mm). Confira a deflexão intrinsecoide ≥ 50 ms em aVF, V5 e V6 e afaste sobrecarga ventricular direita.`, 'SBC 2022, seção 7.1.3.3'));
    if (qrsEstreito && mm('r_v23') !== null && mm('r_v23') >= 15) sug.push(S('bdam', 'qrs', 'bdam', 'Bloqueio divisional ântero-medial esquerdo', `R de ${virg(mm('r_v23'))} mm em V2 ou V3 (≥ 15 mm). É um diagnóstico de exclusão: afaste outras causas de R alta em V2-V3.`, 'SBC 2022, seção 7.1.3.2'));
    // Sobrecarga ventricular esquerda: Sokolow-Lyon, Cornell e Peguero-Lo Presti.
    const ve = [];
    if (mm('s_v1') !== null && mm('r_v56') !== null && mm('s_v1') + mm('r_v56') > 35) ve.push(`Sokolow-Lyon: S em V1 + R em V5/V6 = ${virg(mm('s_v1') + mm('r_v56'))} mm (> 35 mm; não usar em atletas)`);
    if (mm('r_avl') !== null && mm('s_v3') !== null) {
        if (!ecg.sexo) avisos.push('Informe o sexo para avaliar o critério de Cornell e o de Peguero-Lo Presti.');
        else { const lim = ecg.sexo === 'M' ? 28 : 20; const soma = mm('r_avl') + mm('s_v3'); if (soma > lim) ve.push(`Cornell: R em aVL + S em V3 = ${virg(soma)} mm (> ${lim} mm)`); }
    }
    if (mm('s_max') !== null && mm('s_v4') !== null && ecg.sexo) { const lim = ecg.sexo === 'M' ? 28 : 23; const soma = mm('s_max') + mm('s_v4'); if (soma >= lim) ve.push(`Peguero-Lo Presti: maior S + S em V4 = ${virg(soma)} mm (≥ ${lim} mm)`); }
    if (ve.length) sug.push(S('sve', 'qrs', 'sobrecarga_ve', 'Sobrecarga ventricular esquerda', ve.join('; ') + '.', 'SBC 2022, seções 6.1.4.2 a 6.1.4.4'));
    if (mm('r_v1') !== null && mm('s_v56') !== null && p.eixo_qrs !== undefined && mm('r_v1') + mm('s_v56') > 10.5 && p.eixo_qrs > 120) sug.push(S('svd', 'qrs', 'sobrecarga_vd', 'Sobrecarga ventricular direita', `R em V1 + S em V5/V6 = ${virg(mm('r_v1') + mm('s_v56'))} mm (> 10,5 mm) com eixo em ${virg(p.eixo_qrs, 0)}° (> +120°).`, 'SBC 2022, seção 6.1.5.6 (critério SEATTLE)'));

    // QT: usa o QTc de Bazett calculado a partir do QT e da FC.
    if (p.qt !== undefined && fc !== undefined) {
        const q = qtcBazett(p.qt, fc);
        if (q !== null) {
            medidas.repolarizacao.qtc = String(Math.round(q));
            if (fc < 60 || fc > 90) avisos.push(`QTc de Bazett com FC de ${virg(fc, 0)} bpm: a diretriz avisa que a fórmula é pouco confiável abaixo de 60 e acima de 90 bpm.`);
            if (q > 460) sug.push(S('qtl', 'repolarizacao', 'qt_longo', 'QTc prolongado', `QTc de Bazett = ${Math.round(q)} ms (> 460 ms).`, 'SBC 2022, seção 10.1.1.1'));
            if (p.qt < 340 || q < 370) sug.push(S('qtc', 'repolarizacao', 'qt_curto', 'QT curto', `QT de ${virg(p.qt, 0)} ms e QTc de Bazett de ${Math.round(q)} ms (QT < 340 ms, ou QTc < 370 ms com J-Tpeak < 120 ms: a segunda parte você confere).`, 'SBC 2022, seções 9.1.1.5 e 10.1.1.2'));
        }
    } else if (p.qt !== undefined) avisos.push('Informe a frequência cardíaca para calcular o QTc.');
    // ST
    if (mm('st_supra') !== null && mm('st_supra') >= 1) sug.push(S('sup', 'repolarizacao', 'lesao_subepi', 'Supradesnivelamento de ST', `ST elevado em ${virg(mm('st_supra'))} mm (≥ 1 mm em 2 derivações contíguas: confirme).`, 'SBC 2022, seção 8.2'));
    if (mm('st_supra_v13') !== null) {
        if (!ecg.sexo || !ecg.idade) avisos.push('Informe sexo e idade para avaliar o supradesnivelamento de ST em V1-V3.');
        else {
            const lim = ecg.sexo === 'F' ? 1.5 : (Number(ecg.idade) > 40 ? 2.0 : 2.5);
            if (mm('st_supra_v13') >= lim) sug.push(S('sup13', 'repolarizacao', 'lesao_subepi', 'Supradesnivelamento de ST em V1-V3', `ST elevado em ${virg(mm('st_supra_v13'))} mm em V1-V3 (limite ${String(lim).replace('.', ',')} mm para ${ecg.sexo === 'F' ? 'mulheres' : (Number(ecg.idade) > 40 ? 'homens acima de 40 anos' : 'homens até 40 anos')}).`, 'SBC 2022, seção 8.2'));
        }
    }
    if (mm('st_infra') !== null && mm('st_infra') >= 0.5) sug.push(S('inf', 'repolarizacao', 'lesao_subendo', 'Infradesnivelamento de ST', `ST deprimido em ${virg(mm('st_infra'))} mm (≥ 0,5 mm, horizontal ou descendente, 60 ms após o ponto J, em 2 derivações contíguas: confirme).`, 'SBC 2022, seção 8.2'));
    for (const k of Object.keys(medidas)) if (!Object.keys(medidas[k]).length) delete medidas[k];
    return { medidas, sugestoes: sug, avisos };
}

/** Aplica ao estado do laudo as medidas e as sugestões escolhidas (ids). Devolve um estado novo. */
export function aplicarSugestoes(modelo, estado, ids = null) {
    const est = JSON.parse(JSON.stringify(estado));
    const r = analisarEcg(est.ecg);
    for (const [oid, ms] of Object.entries(r.medidas)) if (est.orgaos[oid]) est.orgaos[oid].medidas = { ...est.orgaos[oid].medidas, ...ms };
    for (const s of r.sugestoes) {
        if (!s.opcao || (ids && !ids.includes(s.id)) || !est.orgaos[s.orgao]) continue;
        const o = est.orgaos[s.orgao];
        o.estado = 'alterado';
        if (!o.opcoes.includes(s.opcao)) {
            const def = modelo.orgaos.find((x) => x.id === s.orgao)?.opcoes?.find((x) => x.id === s.opcao);
            const grupo = def?.grupo;
            o.opcoes = o.opcoes.filter((id) => !grupo || modelo.orgaos.find((x) => x.id === s.orgao).opcoes.find((x) => x.id === id)?.grupo !== grupo);
            o.opcoes.push(s.opcao);
        }
    }
    return est;
}
