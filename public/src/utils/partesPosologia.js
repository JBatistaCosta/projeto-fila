// Partes de uma posologia composta (fases em sequência, ciclo, dias do mês, doses por horário): o que mostrar na lista de
// partes do editor estruturado e como refazer o texto e o total quando uma parte é editada nos blocos. Só texto e conta.
// Estado: { tipo: 'fases'|'ciclo'|'dias'|'horarios', fases: posologia[], ciclo, diasMes, horarios: {doses, rota, duracao, notas} }
import { composePosology, durationText, TIMINGS } from './posology.js';
import { fraseFases, totalFases, ehPausa } from './fasesPosologia.js';
import { aplicarCiclo, aplicarDiasMes } from './cicloDiasMes.js';
import { fraseHorarios } from './dosesPorHorario.js';

/** Monta o estado a partir do que a barra de comando devolveu (ou do que o item guardou). Null se não é composta. */
export function estadoDePartes({ fases, ciclo, diasMes, horarios }) {
    if (horarios?.doses?.length) return { tipo: 'horarios', fases: fases || [], horarios };
    if (ciclo) return { tipo: 'ciclo', fases, ciclo };
    if (diasMes) return { tipo: 'dias', fases, diasMes };
    if (Array.isArray(fases) && fases.length > 1) return { tipo: 'fases', fases };
    return null;
}

/** Linhas da lista de partes: [{ rotulo, texto }]; cada linha pode ser editada nos blocos (índice = posição). */
export function descreverPartes(e) {
    if (!e) return [];
    if (e.tipo === 'horarios') return e.horarios.doses.map((d, i) => ({ rotulo: `Dose ${i + 1}`, texto: `${d.dose.qty} ${d.dose.unit} · ${d.frase}` }));
    if (e.tipo === 'ciclo') return [{ rotulo: `Ciclo ${e.ciclo.com} com / ${e.ciclo.sem} sem × ${e.ciclo.vezes}`, texto: composePosology(e.fases[0]) }];
    if (e.tipo === 'dias') return [{ rotulo: `Dias ${e.diasMes.dias.join(', ')} de cada mês`, texto: composePosology(e.fases[0]) }];
    return e.fases.map((p, i) => ({ rotulo: ehPausa(p) ? `Fase ${i + 1} (pausa)` : `Fase ${i + 1}`, texto: ehPausa(p) ? `Não tomar ${durationText(p.duration)} (pausa)` : composePosology(p) }));
}

/** Posologia que vai para os blocos quando se edita a parte `i`. */
export function parteParaBlocos(e, i) {
    if (e.tipo === 'horarios') {
        const d = e.horarios.doses[i];
        return { dose: d.dose, route: e.horarios.rota, frequency: { kind: 'daily', value: '1' }, duration: e.horarios.duracao, timing: d.horario };
    }
    return e.fases[e.tipo === 'fases' ? i : 0];
}

const frasePeloValor = (v) => (TIMINGS.find((t) => t.value === v)?.phrase ?? v ?? '');

/**
 * Troca a parte `i` pelo que está nos blocos (`p`) e refaz o texto e o total.
 * @returns {{ estado: object, frase: string, total: {qty:string,unit:string}|null, erro?: string }}
 */
export function substituirParte(e, i, p) {
    if (!p?.dose) return { estado: e, frase: '', total: null, erro: 'Preencha a dose do bloco antes de salvar a parte.' };
    if (e.tipo === 'horarios') {
        if (!p.timing) return { estado: e, frase: '', total: null, erro: 'Preencha o bloco Momento (horário) desta dose.' };
        const doses = e.horarios.doses.map((d, k) => (k === i ? { ...d, dose: p.dose, horario: p.timing, frase: frasePeloValor(p.timing) } : d));
        const rota = p.route || e.horarios.rota, duracao = p.duration || e.horarios.duracao;
        const r = fraseHorarios({ doses, rota, duracao, notas: e.horarios.notas || [] });
        return { estado: { ...e, fases: [r.posology], horarios: { ...e.horarios, doses, rota, duracao } }, frase: r.frase, total: r.total };
    }
    if (e.tipo === 'ciclo') {
        const r = aplicarCiclo(p, e.ciclo);
        return { estado: { ...e, fases: [r.posology] }, frase: r.frase, total: r.total };
    }
    if (e.tipo === 'dias') {
        if (!p.duration || p.duration.unit === 'continuo') return { estado: e, frase: '', total: null, erro: 'Com dias do mês, informe por quanto tempo no bloco Duração.' };
        const r = aplicarDiasMes(p, e.diasMes);
        return { estado: { ...e, fases: [r.posology] }, frase: r.frase, total: r.total };
    }
    const fases = e.fases.map((x, k) => (k === i ? p : x));
    return { estado: { ...e, fases }, frase: fraseFases(fases), total: totalFases(fases) };
}
