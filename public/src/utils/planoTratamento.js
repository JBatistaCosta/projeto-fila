// "Seu tratamento": esquema gráfico para o paciente, montado só com o que a receita já guarda
// (posologia em blocos: dose, via, frequência, momento, duração, condição). Aqui só a lógica; o desenho está em ui/PlanoTratamentoView.js.
import { doseText, durationText, frequencyText, parseWeekdays, WEEKDAYS, TIMINGS, CONDITIONS, DURATION_UNITS } from './posology.js';

/** Colunas do quadro do dia (hora cheia, 0 a 23). */
export const PERIODOS = [
    { id: 'manha', nome: 'Manhã', faixa: '5h às 11h', icone: '☀️', de: 5, ate: 11 },
    { id: 'tarde', nome: 'Tarde', faixa: '12h às 17h', icone: '🌤️', de: 12, ate: 17 },
    { id: 'noite', nome: 'Noite', faixa: '18h às 21h', icone: '🌙', de: 18, ate: 21 },
    { id: 'madrugada', nome: 'Ao deitar / madrugada', faixa: '22h às 4h', icone: '🛏️', de: 22, ate: 4 },
];

const periodoDaHora = (h) => PERIODOS.find((p) => (p.de <= p.ate ? h >= p.de && h <= p.ate : h >= p.de || h <= p.ate)) || PERIODOS[0];
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const hh = (h) => `${String(h).padStart(2, '0')}h`;

/** Horários sugeridos (hora cheia) para um intervalo em horas. Horários usuais; o médico/paciente ajusta à rotina. */
export function horariosDoIntervalo(x) {
    const n = num(x);
    if (!n || n <= 0 || n > 24) return [];
    const tabela = { 4: [6, 10, 14, 18, 22, 2], 6: [6, 12, 18, 0], 8: [6, 14, 22], 12: [8, 20], 24: [8] };
    if (tabela[n]) return tabela[n];
    const doses = Math.floor(24 / n);
    return Array.from({ length: doses }, (_, i) => Math.round(8 + i * n) % 24);
}

/** Horas (ou períodos) de "X vezes ao dia". Devolve lista de { periodo, hora? }. */
function vezesAoDia(n, timing) {
    if (n === 1) return [{ periodo: timing === 'noite' || timing === 'ao_deitar' ? (timing === 'ao_deitar' ? 'madrugada' : 'noite') : 'manha' }];
    if (n === 2) return [{ periodo: 'manha' }, { periodo: 'noite' }];
    if (n === 3) return [{ periodo: 'manha' }, { periodo: 'tarde' }, { periodo: 'noite' }];
    if (n === 4) return [{ periodo: 'manha' }, { periodo: 'tarde' }, { periodo: 'noite' }, { periodo: 'madrugada' }];
    return horariosDoIntervalo(24 / n).map((h) => ({ periodo: periodoDaHora(h).id, hora: h }));
}

const rotuloMomento = (t) => (t ? (TIMINGS.find((x) => x.value === t)?.label || t) : '');
const rotuloCondicao = (c) => (c ? (CONDITIONS.find((x) => x.value === c)?.label || c) : '');

/** Dias de duração (null = não se aplica/contínuo). */
export function diasDeDuracao(d) {
    if (!d) return null;
    const u = DURATION_UNITS.find((x) => x.value === d.unit);
    const n = num(d.value);
    return u?.days && n ? Math.round(n * u.days) : null;
}

/**
 * Um medicamento da receita → linha do plano.
 * @returns {{ nome, dose, via, freq, momento, condicao, quando: Array<{periodo, hora?}>, tipo, dias, continuo, diasSemana, texto, semEstrutura }}
 */
export function linhaDoPlano(item, nome) {
    const p = item?.posology || null;
    const base = { nome, finalidade: String(item?.finalidade || '').replace(/\s+/g, ' ').trim().slice(0, 80), cuidados: String(item?.cuidados || '').replace(/\s+/g, ' ').trim().slice(0, 120), dose: '', momento: '', condicao: '', freq: '', quando: [], tipo: 'fixo', dias: null, continuo: false, diasSemana: [], texto: String(item?.usage || '').trim(), semEstrutura: false, avisoDia: '' };
    if (!p?.frequency) return { ...base, semEstrutura: true, tipo: 'livre' };
    const f = p.frequency;
    const linha = {
        ...base,
        dose: doseText(p.dose),
        freq: frequencyText(f),
        momento: rotuloMomento(p.timing),
        condicao: rotuloCondicao(p.condition),
        dias: diasDeDuracao(p.duration),
        continuo: p.duration?.unit === 'continuo',
        duracao: durationText(p.duration),
    };
    const n = num(f.value);
    if (f.kind === 'prn') return { ...linha, tipo: 'sob_demanda' };
    if (f.kind === 'once') return { ...linha, tipo: 'unica', dias: 1, quando: [{ periodo: p.timing === 'noite' ? 'noite' : p.timing === 'ao_deitar' ? 'madrugada' : 'manha' }] };
    if (f.kind === 'interval' && n) return { ...linha, quando: horariosDoIntervalo(n).map((h) => ({ periodo: periodoDaHora(h).id, hora: h })) };
    if (f.kind === 'daily' && n) return { ...linha, quando: vezesAoDia(n, p.timing) };
    const um = [{ periodo: p.timing === 'noite' ? 'noite' : p.timing === 'ao_deitar' ? 'madrugada' : 'manha' }];
    if (f.kind === 'weekdays') {
        const dias = parseWeekdays(f.value) || [];
        return { ...linha, tipo: 'periodico', quando: um, diasSemana: dias, avisoDia: dias.map((d) => WEEKDAYS[d - 1].short).join(', ') };
    }
    if (f.kind === 'days' && n) return { ...linha, tipo: 'periodico', quando: um, passo: n, avisoDia: `1 vez a cada ${n} dias` };
    if (f.kind === 'weekly' && n) return { ...linha, tipo: 'periodico', quando: um, avisoDia: `${n} ${n === 1 ? 'vez' : 'vezes'} por semana` };
    if (f.kind === 'monthly' && n) return { ...linha, tipo: 'periodico', quando: um, avisoDia: `${n} ${n === 1 ? 'vez' : 'vezes'} por mês` };
    return { ...linha, semEstrutura: true, tipo: 'livre' };
}

/** Receita inteira → plano. `nomeDe(item)` devolve o nome para mostrar. */
export function montarPlano(items = [], { nomeDe = (i) => i.name } = {}) {
    const linhas = items.filter((i) => i && !i.isObs && String(i.name || '').trim()).map((i) => linhaDoPlano(i, nomeDe(i)));
    const comDias = linhas.filter((l) => l.dias).map((l) => l.dias);
    const maxDias = comDias.length ? Math.max(...comDias) : 0;
    return {
        linhas,
        maxDias,
        temContinuo: linhas.some((l) => l.continuo),
        diaria: linhas.filter((l) => l.quando.length && l.tipo !== 'unica'),
        horariosFixos: linhas.some((l) => l.quando.some((q) => q.hora != null)),
    };
}

export { hh, periodoDaHora };
