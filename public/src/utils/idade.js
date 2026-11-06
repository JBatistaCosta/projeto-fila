// Idade para receitas, exames e atestados, com concordância e a precisão que a clínica usa:
// menos de 1 mês em dias; menos de 1 ano em meses (e dias); até 4 anos em anos e meses; depois só anos.
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Hoje (ano, mês, dia) no fuso de São Paulo. */
export function hojeSaoPaulo(agora = new Date()) {
    const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora).split('-').map(Number);
    return { year, month, day };
}

/**
 * Idade por extenso a partir do nascimento (AAAA-MM-DD). Vazio se a data for inválida ou futura.
 * Ex.: "5 dias", "1 mês", "1 mês e 5 dias", "11 meses", "1 ano e 6 meses", "2 anos", "6 anos".
 */
export function idadeParaTexto(nascimento, hoje = hojeSaoPaulo()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(nascimento || ''));
    if (!m) return '';
    const [by, bm, bd] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (!by || !bm || !bd) return '';
    let totalMeses = (hoje.year - by) * 12 + (hoje.month - bm);
    if (hoje.day < bd) totalMeses--;
    if (totalMeses < 0) return '';
    // Âncora: nascimento + meses completos (dia limitado ao fim do mês); os dias são o que sobra até hoje
    const ancora = new Date(Date.UTC(by, bm - 1 + totalMeses, 1));
    const fimDoMes = new Date(Date.UTC(ancora.getUTCFullYear(), ancora.getUTCMonth() + 1, 0)).getUTCDate();
    ancora.setUTCDate(Math.min(bd, fimDoMes));
    const dias = Math.round((Date.UTC(hoje.year, hoje.month - 1, hoje.day) - ancora.getTime()) / 86400000);
    const anos = Math.floor(totalMeses / 12);
    const meses = totalMeses % 12;
    if (anos < 0) return '';
    if (anos === 0 && meses === 0) return plural(dias, 'dia', 'dias');
    if (anos === 0) return plural(meses, 'mês', 'meses') + (dias ? ` e ${plural(dias, 'dia', 'dias')}` : '');
    if (anos < 5 && meses) return `${plural(anos, 'ano', 'anos')} e ${plural(meses, 'mês', 'meses')}`;
    return plural(anos, 'ano', 'anos');
}
