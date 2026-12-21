// ECG de repouso: valores medidos no traçado (em mm do papel ou em ms e mV) → conversão e CRITÉRIOS NUMÉRICOS da
// Diretriz SBC sobre a Análise e Emissão de Laudos Eletrocardiográficos, 2022 (Arq Bras Cardiol 2022;119(4):638-680, PMC9563889).
// Cada critério cita a seção da diretriz. O resultado é SUGESTÃO "a conferir": o médico escolhe o que aplicar e escreve a impressão.
// Sem conduta. Sem Firebase. Limites ainda não lidos na fonte (p. ex. bloqueio de ramo incompleto, Brugada) ficam de fora.

export const PADRAO_ECG = { papel: true, vel: '25', ganho: '10', sexo: '', idade: '', idadeDias: '', delta: '', morf: [], v: {} };
/** Morfologia do QRS marcada pelo médico no traçado (bloqueios de ramo, SBC 2022, seções 7.1.1 e 7.1.2). */
export const MORFOLOGIAS_ECG = [
    { id: 'sem_q', grupo: 'BRE', rotulo: 'Ausência de onda q em D1, aVL, V5 e V6' },
    { id: 'r_entalhada', grupo: 'BRE', rotulo: 'Ondas R alargadas, com entalhes ou empastamento, em D1, aVL, V5 e V6' },
    { id: 'r_lenta', grupo: 'BRE', rotulo: 'Onda r de crescimento lento de V1 a V3 (pode haver QS)' },
    { id: 'rsr_v1', grupo: 'BRD', rotulo: 'rSR\' ou rsR\' em V1, com R\' espessada' },
    { id: 's_empastada', grupo: 'BRD', rotulo: 'Onda S empastada em D1, aVL, V5 e V6' },
    { id: 'strain', grupo: 'Sobrecarga e contexto', rotulo: 'Padrão strain (ST infradesnivelado e T assimétrica)' },
    { id: 'digital', grupo: 'Sobrecarga e contexto', rotulo: 'Em uso de digital' },
    { id: 'atleta', grupo: 'Sobrecarga e contexto', rotulo: 'Atleta' },
    { id: 'coved', grupo: 'Brugada', rotulo: 'Descida convexa (coved) com T negativa em V1-V2' },
    { id: 'sela', grupo: 'Brugada', rotulo: 'Aspecto em sela (saddleback) em V1-V2' },
];
export const GRUPOS_MORFOLOGIA = [['BRE', 'Ramo esquerdo'], ['BRD', 'Ramo direito'], ['Sobrecarga e contexto', 'Sobrecarga e contexto'], ['Brugada', 'Brugada']];
export const VELOCIDADES = ['25', '50'];       // mm/s
export const GANHOS = ['5', '10', '20'];       // mm/mV

/** t: tempo (ms ou mm do papel), amp: amplitude (mV ou mm), bpm, grau. */
export const CAMPOS_ECG = [
    { id: 'fc', rotulo: 'Frequência cardíaca', t: 'bpm', grupo: 'Ritmo e condução' },
    { id: 'f_freq', rotulo: 'Frequência das ondas atriais (F ou f), se visíveis', t: 'bpm', grupo: 'Ritmo e condução' },
    { id: 'p_dur', rotulo: 'Duração da onda P (D2)', t: 'tempo', grupo: 'Ritmo e condução' },
    { id: 'p_int', rotulo: 'Intervalo entre os componentes da onda P em D2', t: 'tempo', grupo: 'Ritmo e condução' },
    { id: 'morris', rotulo: 'Índice de Morris (área da fase negativa da P em V1)', t: 'area', grupo: 'Ritmo e condução' },
    { id: 'p_amp', rotulo: 'Amplitude da onda P (a maior)', t: 'amp', grupo: 'Ritmo e condução' },
    { id: 'p_v1', rotulo: 'Porção positiva inicial da onda P em V1', t: 'amp', grupo: 'Ritmo e condução' },
    { id: 'pr', rotulo: 'Intervalo PR', t: 'tempo', grupo: 'Ritmo e condução' },
    { id: 'eixo_qrs', rotulo: 'Eixo do QRS', t: 'grau', grupo: 'QRS' },
    { id: 'qrs_dur', rotulo: 'Duração do QRS', t: 'tempo', grupo: 'QRS' },
    { id: 'qrs_v56', rotulo: 'Duração do QRS em V5 ou V6', t: 'tempo', grupo: 'QRS' },
    { id: 'intrin', rotulo: 'Deflexão intrinsecoide em V5 ou V6', t: 'tempo', grupo: 'QRS' },
    { id: 'q_dur', rotulo: 'Maior duração de onda Q', t: 'tempo', grupo: 'QRS' },
    { id: 's_d3', rotulo: 'Onda S em D3', t: 'amp', grupo: 'QRS' },
    { id: 'r_d3', rotulo: 'Onda R em D3', t: 'amp', grupo: 'QRS' },
    { id: 'r_v23', rotulo: 'Menor onda R entre V2 e V3 (o critério pede R ≥ 15 mm nas duas)', t: 'amp', grupo: 'QRS' },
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
    { id: 'j_v12', rotulo: 'Elevação do ponto J em V1-V2', t: 'amp', grupo: 'Repolarização' },
    { id: 'st_v4r', rotulo: 'Supradesnivelamento de ST em V4R', t: 'amp', grupo: 'Repolarização' },
    { id: 'pr_desvio', rotulo: 'Desvio do segmento PR', t: 'amp', grupo: 'Repolarização' },
    { id: 'n_infra', rotulo: 'Número de derivações com infradesnível de ST', t: 'n', grupo: 'Repolarização' },
    { id: 'st_avr', rotulo: 'Supradesnivelamento de ST em aVR', t: 'amp', grupo: 'Repolarização' },
    { id: 'sg_conc', rotulo: 'Sgarbossa: supra de ST concordante com o QRS (no BRE)', t: 'amp', grupo: 'Infarto com bloqueio de ramo esquerdo' },
    { id: 'sg_depr', rotulo: 'Sgarbossa: infra de ST em V1, V2 ou V3', t: 'amp', grupo: 'Infarto com bloqueio de ramo esquerdo' },
    { id: 'sg_disc', rotulo: 'Sgarbossa: supra de ST discordante do QRS', t: 'amp', grupo: 'Infarto com bloqueio de ramo esquerdo' },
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
    const dias = num(ecg.idadeDias); if (dias !== null && dias < 365) e.idadeDias = String(Math.floor(dias));
    // Entradas das ajudas (eixo do QRS e frequência cardíaca) ficam guardadas com o laudo
    const aux = (o, chaves) => Object.fromEntries(chaves.map((k) => [k, String(o?.[k] ?? '').trim().slice(0, 6)]).filter(([, v]) => /^[+-]?\d+([.,]\d+)?$/.test(v)));
    e.aux = { eixo: aux(ecg.aux?.eixo, ['di', 'avf']), fc: aux(ecg.aux?.fc, ['rrmm', 'rrms', 'n', 'tira']) };
    for (const c of CAMPOS_ECG) { const s = String(ecg.v?.[c.id] ?? '').trim().slice(0, 6); if ((c.t === 'grau' ? numG(s) : num(s)) !== null) e.v[c.id] = s; }
    return e;
}

export const temValores = (ecg) => Object.keys(ecg?.v || {}).length > 0;

/** Unidade em que cada tipo de campo é digitado. */
export const unidadeCampo = (ecg, campo) => (campo.t === 'bpm' ? 'bpm' : campo.t === 'grau' ? '°' : campo.t === 'area' ? 'mm²' : campo.t === 'n' ? 'nº' : campo.t === 'tempo' ? (ecg.papel ? 'mm' : 'ms') : (ecg.papel ? 'mm' : 'mV'));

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

/**
 * Tabela 13.2 da Diretriz SBC 2022 (faixas de normalidade por idade; dados de Davignon et al.).
 * Cada faixa: limites de idade em dias [de, até) e pares [mín, máx] de FC (bpm), P (mV), PR em D2 (s), QRS (s) e eixo do QRS (°).
 */
export const FAIXAS_PEDIATRICAS = [
    { rotulo: '0 a 1 dia', de: 0, ate: 1, fc: [94, 155], p: [0.01, 0.28], pr: [0.08, 0.20], qrs: [0.02, 0.10], eixo: [59, 189] },
    { rotulo: '1 a 3 dias', de: 1, ate: 3, fc: [91, 158], p: [0.03, 0.28], pr: [0.08, 0.14], qrs: [0.02, 0.07], eixo: [64, 197] },
    { rotulo: '3 a 7 dias', de: 3, ate: 7, fc: [90, 166], p: [0.07, 0.29], pr: [0.07, 0.15], qrs: [0.02, 0.07], eixo: [76, 191] },
    { rotulo: '7 a 30 dias', de: 7, ate: 30, fc: [106, 182], p: [0.07, 0.30], pr: [0.07, 0.14], qrs: [0.02, 0.08], eixo: [70, 160] },
    { rotulo: '1 a 3 meses', de: 30, ate: 91, fc: [120, 179], p: [0.07, 0.26], pr: [0.07, 0.13], qrs: [0.02, 0.08], eixo: [30, 115] },
    { rotulo: '3 a 6 meses', de: 91, ate: 183, fc: [105, 185], p: [0.04, 0.27], pr: [0.07, 0.15], qrs: [0.02, 0.08], eixo: [7, 105] },
    { rotulo: '6 a 12 meses', de: 183, ate: 365, fc: [108, 169], p: [0.06, 0.25], pr: [0.07, 0.16], qrs: [0.03, 0.08], eixo: [6, 98] },
    { rotulo: '1 a 3 anos', de: 365, ate: 1096, fc: [89, 152], p: [0.07, 0.25], pr: [0.08, 0.15], qrs: [0.03, 0.08], eixo: [7, 102] },
    { rotulo: '3 a 5 anos', de: 1096, ate: 1826, fc: [73, 137], p: [0.03, 0.25], pr: [0.08, 0.16], qrs: [0.03, 0.07], eixo: [6, 104] },
    { rotulo: '5 a 8 anos', de: 1826, ate: 2922, fc: [65, 133], p: [0.04, 0.25], pr: [0.09, 0.16], qrs: [0.03, 0.08], eixo: [10, 139] },
    { rotulo: '8 a 12 anos', de: 2922, ate: 4383, fc: [62, 160], p: [0.03, 0.25], pr: [0.09, 0.17], qrs: [0.04, 0.09], eixo: [6, 116] },
    { rotulo: '12 a 16 anos', de: 4383, ate: 5844, fc: [60, 120], p: [0.03, 0.25], pr: [0.09, 0.18], qrs: [0.04, 0.09], eixo: [9, 128] },
];

/** Faixa pediátrica pela idade (dias, se informados e < 1 ano; senão anos). Fora de 0 a 16 anos: null. */
export function faixaPediatrica(ecg) {
    let dias = null;
    if (ecg.idadeDias !== '' && ecg.idadeDias !== undefined) dias = Number(ecg.idadeDias);
    else if (ecg.idade !== '' && ecg.idade !== undefined && Number(ecg.idade) >= 1) dias = Number(ecg.idade) * 365.25;
    if (dias === null || !(dias >= 0)) return null;
    return FAIXAS_PEDIATRICAS.find((x) => dias >= x.de && dias < x.ate) || null;
}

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
    const mo = new Set(ecg.morf);
    const medidas = { ritmo: {}, onda_p_pr: {}, eixo: {}, qrs: {}, repolarizacao: {} };
    const ms = (id) => (p[id] === undefined ? null : Math.round(p[id]));
    if (p.fc !== undefined) medidas.ritmo.fc = String(Math.round(p.fc));
    if (ms('p_dur') !== null) medidas.onda_p_pr.p_dur = String(ms('p_dur'));
    if (ms('pr') !== null) medidas.onda_p_pr.pr = String(ms('pr'));
    if (p.eixo_qrs !== undefined && p.eixo_qrs >= 0) medidas.eixo.eixo_qrs = String(Math.round(p.eixo_qrs));
    if (ms('qrs_dur') !== null) medidas.qrs.qrs_dur = String(ms('qrs_dur'));
    if (ms('qt') !== null) medidas.repolarizacao.qt = String(ms('qt'));

    const fc = p.fc;
    if (p.f_freq !== undefined) {
        if (p.f_freq >= 240 && p.f_freq <= 340) sug.push(S('flut', 'ritmo', 'flutter_atrial', 'Flutter atrial típico', `Ondas atriais a ${virg(p.f_freq, 0)} por minuto (faixa de 240 a 340).`, 'SBC 2022, seção 3.2.4'));
        else if (p.f_freq > 340 && p.f_freq <= 430) sug.push(S('flut', 'ritmo', 'flutter_atrial', 'Flutter atrial (reverso)', `Ondas atriais a ${virg(p.f_freq, 0)} por minuto (faixa de 340 a 430, flutter reverso).`, 'SBC 2022, seção 3.2.4'));
        else if (p.f_freq >= 450 && p.f_freq <= 700) sug.push(S('fa', 'ritmo', 'fibrilacao_atrial', 'Fibrilação atrial', `Atividade atrial a ${virg(p.f_freq, 0)} por minuto (faixa de 450 a 700). Confirme a irregularidade dos intervalos R-R.`, 'SBC 2022, seção 3.2.4'));
    }
    const ped = faixaPediatrica(ecg);
    const crianca16 = ecg.idade !== '' && Number(ecg.idade) < 16;
    if (crianca16 && !ped) avisos.push('Paciente com menos de 1 ano: informe a idade em dias para usar as faixas pediátricas da diretriz (Tabela 13.2).');
    else if (ped) {
        avisos.push(`Faixa pediátrica usada: ${ped.rotulo} (Tabela 13.2 da SBC 2022, dados de Davignon). Os limites de adulto de FC, PR e eixo ficam desligados.`);
        const fora = (id, rotulo, v, [mi, ma], un, fmt) => (v === undefined ? null : v < mi ? `${rotulo} ${fmt(v)} ${un}, abaixo da faixa de ${fmt(mi)} a ${fmt(ma)} ${un}` : v > ma ? `${rotulo} ${fmt(v)} ${un}, acima da faixa de ${fmt(mi)} a ${fmt(ma)} ${un}` : null);
        const f0 = (n) => virg(n, 0); const f2 = (n) => virg(n, 2);
        const lista = [
            fora('fc', 'FC', p.fc, ped.fc, 'bpm', f0), fora('p', 'Onda P', p.p_amp !== undefined ? mm('p_amp') / 10 : undefined, ped.p, 'mV', f2),
            fora('pr', 'PR', p.pr !== undefined ? p.pr / 1000 : undefined, ped.pr, 's', f2), fora('qrs', 'QRS', p.qrs_dur !== undefined ? p.qrs_dur / 1000 : undefined, ped.qrs, 's', f2),
            fora('eixo', 'Eixo do QRS', p.eixo_qrs, ped.eixo, '°', f0),
        ].filter(Boolean);
        if (lista.length) sug.push(S('ped_fora', 'ritmo', null, 'Valores fora da faixa pediátrica', `${lista.join('; ')}. Faixa de ${ped.rotulo}.`, 'SBC 2022, Tabela 13.2'));
        else if (['fc', 'p_amp', 'pr', 'qrs_dur', 'eixo_qrs'].some((id) => p[id] !== undefined)) avisos.push(`Os valores digitados estão dentro da faixa de ${ped.rotulo} (Tabela 13.2).`);
    }
    if (fc !== undefined) {
        if (!ped && fc < 50) sug.push(S('bradi', 'ritmo', 'bradicardia_sinusal', 'Bradicardia sinusal', `FC ${virg(fc, 0)} bpm (< 50 bpm). Confirme que o ritmo é sinusal.`, 'SBC 2022, seção 3.2.3.2'));
        if (!ped && fc >= 100) sug.push(S('taqui', 'ritmo', 'taquicardia_sinusal', 'Taquicardia sinusal', `FC ${virg(fc, 0)} bpm (≥ 100 bpm). Confirme que o ritmo é sinusal.`, 'SBC 2022, seção 3.2.3.5'));
    }
    if (p.f_freq !== undefined && p.f_freq >= 450 && p.f_freq <= 700 && fc !== undefined) {
        // Resposta ventricular na FA (seção 3.2.4): FC = QRS em 6 s × 10; entre 50 e 60 e entre 80 e 90 a diretriz não nomeia faixa.
        const cls = fc <= 50 ? 'baixa resposta ventricular' : fc > 110 ? 'resposta ventricular elevada' : fc >= 90 ? 'controle leniente (ou inadequado) da frequência, em repouso' : fc >= 60 && fc <= 80 ? 'controle adequado da frequência, em repouso' : null;
        sug.push(S('fa_resp', 'ritmo', null, 'Resposta ventricular na fibrilação atrial', cls ? `FC de ${virg(fc, 0)} bpm: ritmo de FA com ${cls}. (Use a FC contada em 6 s de traçado, número de QRS × 10.)` : `FC de ${virg(fc, 0)} bpm: entre as faixas que a diretriz nomeia (≤ 50, 60 a 80, 90 a 110 e > 110 bpm).`, 'SBC 2022, seção 3.2.4'));
    }
    const aeDur = p.p_dur !== undefined && p.p_dur >= 120 && p.p_int !== undefined && p.p_int >= 40;
    const aeMorris = p.morris !== undefined && p.morris >= 1;
    if (aeDur || aeMorris) sug.push(S('sae', 'onda_p_pr', 'sobrecarga_ae', 'Sobrecarga atrial esquerda', [aeDur ? `P de ${virg(p.p_dur, 0)} ms (≥ 120 ms) em D2 com intervalo de ${virg(p.p_int, 0)} ms (≥ 40 ms) entre os componentes` : '', aeMorris ? `índice de Morris de ${virg(p.morris, 2)} mm² (≥ 1 mm²)` : ''].filter(Boolean).join('; ') + '.', 'SBC 2022, seção 6.1.1'));
    else if (p.p_dur !== undefined && p.p_dur >= 120) sug.push(S('bia', 'onda_p_pr', 'bloqueio_interatrial', 'Bloqueio interatrial', `Onda P de ${virg(p.p_dur, 0)} ms (≥ 120 ms). Para sobrecarga atrial esquerda informe também o intervalo entre os componentes da P (≥ 40 ms) ou o índice de Morris (≥ 1 mm²).`, 'SBC 2022, seções 3.2.3.4 e 6.1.1'));
    {
        const sad = [];
        if (p.p_amp !== undefined && mm('p_amp') > 2.5) sad.push(`onda P de ${virg(mm('p_amp'))} mm (> 2,5 mm, ou > 0,25 mV)`);
        if (p.p_v1 !== undefined && mm('p_v1') > 1.5) sad.push(`porção positiva inicial da P em V1 de ${virg(mm('p_v1'))} mm (> 1,5 mm, ou > 0,15 mV)`);
        if (sad.length) sug.push(S('sad', 'onda_p_pr', 'sobrecarga_ad', 'Sobrecarga atrial direita', sad.join('; ') + '.', 'SBC 2022, seção 6.1.2'));
    }
    if (p.pr !== undefined) {
        if (!ped && p.pr > 200) sug.push(S('bav1', 'onda_p_pr', 'bav_1', 'Bloqueio atrioventricular de 1º grau', `PR de ${virg(p.pr, 0)} ms (> 200 ms em adultos, com FC entre 50 e 90 bpm).`, 'SBC 2022, seção 4.1.1.1'));
    }
    // Pré-excitação: PR curto (< 120 ms em adultos, < 90 ms em crianças) com onda delta.
    if (ecg.delta === 'presente') sug.push(S('preex', 'onda_p_pr', 'pre_excitacao', 'Pré-excitação ventricular', `Onda delta presente${p.pr !== undefined ? `, PR de ${virg(p.pr, 0)} ms (< 120 ms em adultos; < 90 ms em crianças)` : ''}.`, 'SBC 2022, seção 4.1.2'));
    else if (ecg.delta === '' && p.pr !== undefined && p.pr < 120) sug.push(S('preex_delta', 'onda_p_pr', null, 'PR curto: avalie a onda delta', `PR de ${virg(p.pr, 0)} ms (< 120 ms em adultos; < 90 ms em crianças). Marque se a onda delta está presente ou ausente para decidir sobre pré-excitação.`, 'SBC 2022, seção 4.1.2'));
    if (p.qrs_dur !== undefined && p.qrs_dur >= 120) {
        // Bloqueios de ramo: QRS ≥ 120 ms mais a morfologia marcada pelo médico (seções 7.1.1 e 7.1.2).
        const bre = mo.has('sem_q') && mo.has('r_entalhada'); const brd = mo.has('rsr_v1') && mo.has('s_empastada');
        if (bre) {
            const classico = ecg.sexo && p.qrs_dur >= (ecg.sexo === 'F' ? 130 : 140) && p.intrin !== undefined && p.intrin >= 50;
            sug.push(S('bre', 'qrs', 'bre', 'Bloqueio de ramo esquerdo', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms) sem onda q e com R alargada/entalhada${p.intrin !== undefined ? `; deflexão intrinsecoide de ${virg(p.intrin, 0)} ms (≥ 50 ms em V5-V6)` : ''}${classico ? '. Critérios clássicos atendidos (QRS ≥ 130 ms em mulheres, ≥ 140 ms em homens, e intrinsecoide ≥ 50 ms)' : ''}.`, 'SBC 2022, seção 7.1.1'));
        }
        if (brd) sug.push(S('brd', 'qrs', 'brd', 'Bloqueio de ramo direito', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms) com rSR' em V1 e S empastada em D1, aVL, V5 e V6.`, 'SBC 2022, seção 7.1.2'));
        if (bre && brd) avisos.push('Foram marcadas morfologias de bloqueio de ramo esquerdo e direito ao mesmo tempo: confira o traçado.');
        if (!bre && !brd) sug.push(S('qrs_largo', 'qrs', null, 'QRS alargado', `QRS de ${virg(p.qrs_dur, 0)} ms (≥ 120 ms). Marque a morfologia vista no traçado (sem q e R entalhada = esquerdo; rSR' em V1 e S empastada = direito) ou escolha o achado à mão.`, 'SBC 2022, seções 7.1.1 e 7.1.2'));
    }
    if (!ped && p.eixo_qrs !== undefined && (p.eixo_qrs < -30 || p.eixo_qrs > 90)) sug.push(S('eixo', 'eixo', 'desvio_eixo', 'Desvio do eixo', `Eixo do QRS em ${virg(p.eixo_qrs, 0)}° (faixa normal de −30° a +90°).`, 'SBC 2022, seção 5.1.2'));
    if (p.qrs_per !== undefined && p.qrs_pre !== undefined && p.qrs_per < 0.5 && p.qrs_pre < 1.0) sug.push(S('baixa_v', 'qrs', 'baixa_voltagem', 'Baixa voltagem do QRS', `QRS de ${virg(p.qrs_per * 10)} mm nas periféricas (< 0,5 mV) e de ${virg(p.qrs_pre * 10)} mm nas precordiais (< 1,0 mV).`, 'SBC 2022, seção 11.1.14'));
    if (p.q_dur !== undefined && p.q_dur >= 40) sug.push(S('q', 'qrs', 'q_patologica', 'Onda Q patológica', `Onda Q de ${virg(p.q_dur, 0)} ms (≥ 40 ms). O critério pede 2 derivações contíguas: confirme no traçado.`, 'SBC 2022, seção 8.3'));

    // Bloqueios divisionais do ramo esquerdo (QRS < 120 ms).
    const qrsEstreito = p.qrs_dur === undefined || p.qrs_dur < 120;
    if (p.qrs_dur === undefined && (mm('s_d3') !== null || mm('r_v23') !== null)) avisos.push('Informe a duração do QRS: os bloqueios divisionais exigem QRS < 120 ms.');
    if (qrsEstreito && p.eixo_qrs !== undefined && p.eixo_qrs <= -45 && mm('s_d3') !== null && mm('s_d3') >= 15) sug.push(S('bdas', 'qrs', 'bdas', 'Bloqueio divisional anterossuperior esquerdo', `Eixo em ${virg(p.eixo_qrs, 0)}° (−45° ou mais negativo) e S em D3 de ${virg(mm('s_d3'))} mm (≥ 15 mm).`, 'SBC 2022, seção 7.1.3.1'));
    if (qrsEstreito && p.eixo_qrs !== undefined && p.eixo_qrs > 90 && mm('r_d3') !== null && mm('r_d3') > 15) sug.push(S('bdpi', 'qrs', 'bdpi', 'Bloqueio divisional posteroinferior esquerdo', `Eixo em ${virg(p.eixo_qrs, 0)}° (> +90°) e R em D3 de ${virg(mm('r_d3'))} mm (> 15 mm). Confira a deflexão intrinsecoide ≥ 50 ms em aVF, V5 e V6 e afaste sobrecarga ventricular direita.`, 'SBC 2022, seção 7.1.3.3'));
    if (qrsEstreito && mm('r_v23') !== null && mm('r_v23') >= 15 && !(p.eixo_qrs !== undefined && (p.eixo_qrs < -30 || p.eixo_qrs > 90))) sug.push(S('bdam', 'qrs', 'bdam', 'Bloqueio divisional ântero-medial esquerdo', `R de ${virg(mm('r_v23'))} mm (≥ 15 mm) em V2 e V3, QRS estreito${p.eixo_qrs === undefined ? ' (informe o eixo: o critério pede eixo sem desvio)' : ' e eixo sem desvio'}. Válido na ausência de sobrecarga ventricular direita, hipertrofia septal ou infarto lateral.`, 'SBC 2022, seção 7.1.3.2'));
    // Sobrecarga ventricular esquerda: Sokolow-Lyon, Cornell e Peguero-Lo Presti.
    const ve = [];
    if (mm('s_v1') !== null && mm('r_v56') !== null && mm('s_v1') + mm('r_v56') > 35) ve.push(`Sokolow-Lyon: S em V1 + R em V5/V6 = ${virg(mm('s_v1') + mm('r_v56'))} mm (> 35 mm; não usar em atletas)`);
    if (mm('r_avl') !== null && mm('s_v3') !== null) {
        if (!ecg.sexo) avisos.push('Informe o sexo para avaliar o critério de Cornell e o de Peguero-Lo Presti.');
        else { const lim = ecg.sexo === 'M' ? 28 : 20; const soma = mm('r_avl') + mm('s_v3'); if (soma > lim) ve.push(`Cornell: R em aVL + S em V3 = ${virg(soma)} mm (> ${lim} mm)`); }
    }
    if (mm('s_max') !== null && mm('s_v4') !== null && ecg.sexo) { const lim = ecg.sexo === 'M' ? 28 : 23; const soma = mm('s_max') + mm('s_v4'); if (soma >= lim) ve.push(`Peguero-Lo Presti: maior S + S em V4 = ${virg(soma)} mm (≥ ${lim} mm)`); }
    {   // Romhilt-Estes (6.1.4.1): ≥ 5 pontos. Itens: voltagem 3, strain sem digital 3 (com digital 1), eixo além de −30° 2, intrinsecoide > 40 ms 1, QRS > 90 ms em V5-V6 1, Morris 3.
        const itens = [];
        if ((p.qrs_per !== undefined && p.qrs_per * 10 >= 20) || (p.qrs_pre !== undefined && p.qrs_pre * 10 >= 30)) itens.push(['QRS ≥ 20 mm no plano frontal e/ou ≥ 30 mm no horizontal', 3]);
        if (mo.has('strain')) itens.push([mo.has('digital') ? 'padrão strain com digital' : 'padrão strain', mo.has('digital') ? 1 : 3]);
        if (p.eixo_qrs !== undefined && p.eixo_qrs < -30) itens.push(['eixo além de −30°', 2]);
        if (p.intrin !== undefined && p.intrin > 40) itens.push(['deflexão intrinsecoide > 40 ms', 1]);
        if (p.qrs_v56 !== undefined && p.qrs_v56 > 90) itens.push(['QRS > 90 ms em V5-V6', 1]);
        if (p.morris !== undefined && p.morris >= 1) itens.push(['índice de Morris ≥ 1 mm²', 3]);
        const total = itens.reduce((a, [, n]) => a + n, 0);
        if (total >= 5) ve.push(`Romhilt-Estes: ${total} pontos (≥ 5): ${itens.map(([t, n]) => `${t} (${n})`).join(', ')}. Limitado em BRE, BRD, fibrilação e flutter atrial`);
    }
    if (ve.length) sug.push(S('sve', 'qrs', 'sobrecarga_ve', 'Sobrecarga ventricular esquerda', ve.join('; ') + '.', 'SBC 2022, seções 6.1.4.2 a 6.1.4.4'));
    if (mm('r_v1') !== null && mm('s_v56') !== null && p.eixo_qrs !== undefined && mm('r_v1') + mm('s_v56') > 10.5 && p.eixo_qrs > 120) sug.push(S('svd', 'qrs', 'sobrecarga_vd', 'Sobrecarga ventricular direita', `R em V1 + S em V5/V6 = ${virg(mm('r_v1') + mm('s_v56'))} mm (> 10,5 mm) com eixo em ${virg(p.eixo_qrs, 0)}° (> +120°).`, 'SBC 2022, seção 6.1.5.6 (critério SEATTLE)'));

    // QT: usa o QTc de Bazett calculado a partir do QT e da FC.
    if (p.qt !== undefined && fc !== undefined) {
        const q = qtcBazett(p.qt, fc);
        if (q !== null) {
            medidas.repolarizacao.qtc = String(Math.round(q));
            if (fc < 60 || fc > 90) avisos.push(`QTc de Bazett com FC de ${virg(fc, 0)} bpm: a diretriz avisa que a fórmula é pouco confiável abaixo de 60 e acima de 90 bpm.`);
            const crianca = ecg.idade !== '' && Number(ecg.idade) < 16;
            const lim = crianca ? 440 : 460;
            if (q > lim) sug.push(S('qtl', 'repolarizacao', 'qt_longo', 'QTc prolongado', `QTc de Bazett = ${Math.round(q)} ms (> ${lim} ms${crianca ? ', limite pediátrico' : ''}).`, crianca ? 'SBC 2022, seção 13.3.5.1' : 'SBC 2022, seção 10.1.1.1'));
            else if (!crianca && ecg.sexo && q > (ecg.sexo === 'M' ? 450 : 470)) sug.push(S('qtl_lim', 'repolarizacao', null, 'QTc acima do limite superior da normalidade', `QTc de Bazett = ${Math.round(q)} ms (limite superior normal: ${ecg.sexo === 'M' ? '450 ms em homens' : '470 ms em mulheres'}; QT longo é > 460 ms).`, 'SBC 2022, seção 9.1.1.5'));
            if (p.qt < 340 || q < 370) sug.push(S('qtc', 'repolarizacao', 'qt_curto', 'QT curto', `QT de ${virg(p.qt, 0)} ms e QTc de Bazett de ${Math.round(q)} ms (QT < 340 ms, ou QTc < 370 ms com J-Tpeak < 120 ms: a segunda parte você confere).`, 'SBC 2022, seções 9.1.1.5 e 10.1.1.2'));
        }
    } else if (p.qt !== undefined) avisos.push('Informe a frequência cardíaca para calcular o QTc.');
    // ST
    if (mm('st_supra') !== null && mm('st_supra') >= 1) sug.push(S('sup', 'repolarizacao', 'lesao_subepi', 'Supradesnivelamento de ST', `ST elevado em ${virg(mm('st_supra'))} mm (≥ 1 mm em 2 derivações contíguas: confirme).`, 'SBC 2022, seção 8.2'));
    if (mm('st_supra_v13') !== null) {
        if (!ecg.sexo || !ecg.idade) avisos.push('Informe sexo e idade para avaliar o supradesnivelamento de ST em V1-V3.');
        else {
            const lim = ecg.sexo === 'F' ? 1.5 : (Number(ecg.idade) > 40 ? 2.0 : 2.5);
            if (Number(ecg.idade) === 40 && ecg.sexo === 'M') avisos.push('Aos 40 anos exatos a diretriz não define o limite de ST em V1-V3 (diz "acima" e "abaixo" de 40 anos): usei 2,5 mm; confira.');
            if (mm('st_supra_v13') >= lim) sug.push(S('sup13', 'repolarizacao', 'lesao_subepi', 'Supradesnivelamento de ST em V1-V3', `ST elevado em ${virg(mm('st_supra_v13'))} mm em V1-V3 (limite ${String(lim).replace('.', ',')} mm para ${ecg.sexo === 'F' ? 'mulheres' : (Number(ecg.idade) > 40 ? 'homens acima de 40 anos' : 'homens até 40 anos')}).`, 'SBC 2022, seção 8.2'));
        }
    }
    if (mm('st_infra') !== null && mm('st_infra') >= 0.5) sug.push(S('inf', 'repolarizacao', 'lesao_subendo', 'Infradesnivelamento de ST', `ST deprimido em ${virg(mm('st_infra'))} mm (≥ 0,5 mm, horizontal ou descendente, 60 ms após o ponto J, em 2 derivações contíguas: confirme).`, 'SBC 2022, seção 8.2'));
    // Brugada: elevação do ponto J ≥ 2 mm em V1-V2 com descida convexa (tipo 1); < 2 mm em sela (tipo 2, sugestivo, não diagnóstico).
    if (mm('j_v12') !== null) {
        if (mm('j_v12') >= 2 && mo.has('coved')) sug.push(S('brug', 'repolarizacao', 'brugada', 'Padrão de Brugada tipo 1', `Ponto J elevado em ${virg(mm('j_v12'))} mm (≥ 2 mm) em V1-V2, com descida convexa e T negativa.`, 'SBC 2022, seção 10.1.1.3'));
        else if (mm('j_v12') > 0 && mm('j_v12') < 2 && mo.has('sela')) sug.push(S('brug2', 'repolarizacao', null, 'Padrão de Brugada tipo 2 (sugestivo, não diagnóstico)', `Ponto J elevado em ${virg(mm('j_v12'))} mm (< 2 mm) com aspecto em sela em V1-V2.`, 'SBC 2022, seção 10.1.1.3'));
        else if (mm('j_v12') >= 2) sug.push(S('brug_m', 'repolarizacao', null, 'Ponto J elevado ≥ 2 mm em V1-V2', 'Marque a morfologia (descida convexa com T negativa = tipo 1) para o padrão de Brugada ser sugerido.', 'SBC 2022, seção 10.1.1.3'));
    }
    // Sgarbossa (infarto com BRE): supra concordante ≥ 1 mm = 5; infra ≥ 1 mm em V1-V3 = 3; supra discordante ≥ 5 mm = 2.
    {
        const pts = [];
        if (mm('sg_conc') !== null && mm('sg_conc') >= 1) pts.push(['supra concordante ≥ 1 mm', 5]);
        if (mm('sg_depr') !== null && mm('sg_depr') >= 1) pts.push(['infra em V1-V3 ≥ 1 mm', 3]);
        if (mm('sg_disc') !== null && mm('sg_disc') >= 5) pts.push(['supra discordante ≥ 5 mm', 2]);
        if (pts.length) { const t = pts.reduce((a, [, n]) => a + n, 0); sug.push(S('sgar', 'repolarizacao', null, `Escore de Sgarbossa: ${t} ponto${t > 1 ? 's' : ''}`, `${pts.map(([x, n]) => `${x} (${n})`).join(', ')}.${t >= 5 ? ' Cinco pontos ou mais têm elevada acurácia para infarto.' : ''}`, 'SBC 2022, seção 8.7.2')); }
    }
    if (mm('st_v4r') !== null && mm('st_v4r') > 1) sug.push(S('vd', 'repolarizacao', null, 'Supradesnivelamento de ST em V4R', `ST elevado em ${virg(mm('st_v4r'))} mm (> 1 mm em V4R: acometimento do ventrículo direito).`, 'SBC 2022, seção 8.5.1'));
    if (mm('pr_desvio') !== null && mm('pr_desvio') > 0.5) sug.push(S('atrial', 'repolarizacao', null, 'Desvio do segmento PR', `Desvio do PR de ${virg(mm('pr_desvio'))} mm (> 0,5 mm: sugere lesão atrial).`, 'SBC 2022, seção 8.5.2'));
    if (p.n_infra !== undefined && p.n_infra >= 6 && mm('st_avr') !== null && mm('st_avr') > 0.5) sug.push(S('global', 'repolarizacao', null, 'Padrão de isquemia circunferencial', `Infradesnível em ${virg(p.n_infra, 0)} derivações (≥ 6) com supra de ST em aVR de ${virg(mm('st_avr'))} mm (> 0,5 mm).`, 'SBC 2022, seção 8.1.2'));
    // Atletas (12.1): achados do grupo 2 (anormais).
    if (mo.has('atleta')) {
        const ach = [];
        if (p.qrs_dur !== undefined && p.qrs_dur >= 160) ach.push(`QRS de ${virg(p.qrs_dur, 0)} ms (≥ 160 ms)`);
        if (p.pr !== undefined && p.pr >= 400) ach.push(`PR de ${virg(p.pr, 0)} ms (≥ 400 ms)`);
        if (fc !== undefined && fc < 30) ach.push(`FC de ${virg(fc, 0)} bpm (< 30 bpm)`);
        if (ach.length) sug.push(S('atl', 'repolarizacao', null, 'Achado anormal em atleta', ach.join('; ') + '.', 'SBC 2022, seção 12.1'));
        avisos.push('Atleta: o critério de Sokolow-Lyon não deve ser usado e a repolarização tem variantes próprias (seção 12).');
    }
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
