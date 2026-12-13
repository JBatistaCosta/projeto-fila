// src/utils/clinicaFinanceiro.js
// Recibo e caixa simples da clínica particular (etapa 5). Ver docs/clinica-particular-plano.md, seção 31.
// Valores SEMPRE em centavos inteiros (nunca número com vírgula). Recibo não é nota fiscal e não tem
// validade fiscal por si só: "a conferir" com contador/advogado antes de usar como comprovante de imposto.

export const FORMAS = ['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'transferencia', 'outro'];
export const ROTULO_FORMA = {
    dinheiro: 'Dinheiro', pix: 'Pix', cartao_credito: 'Cartão de crédito', cartao_debito: 'Cartão de débito', transferencia: 'Transferência', outro: 'Outra forma',
};
export const PAPEIS_FINANCEIRO = ['admin', 'atendente'];   // quem emite e vê o caixa (espelhado nas regras do Firestore)
export const VALOR_MAXIMO = 100000000;                      // R$ 1.000.000,00: teto de sanidade (espelhado nas regras)

const so = (v) => String(v == null ? '' : v).trim();

/** "150", "150,5", "1.234,56", "R$ 80" → centavos inteiros; texto inválido ou ≤ 0 → null. */
export function parseValor(texto) {
    let t = so(texto).replace(/^R\$\s*/i, '').replace(/\s/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');   // 1.234 = mil duzentos e trinta e quatro
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    const c = Math.round(Number(t) * 100);
    return c > 0 && c <= VALOR_MAXIMO ? c : null;
}

/** 15050 → "R$ 150,50". */
export function fmtReais(centavos) {
    const n = Math.round(Number(centavos) || 0), sinal = n < 0 ? '-' : '';
    const abs = Math.abs(n), reais = Math.floor(abs / 100), cent = String(abs % 100).padStart(2, '0');
    return `${sinal}R$ ${String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cent}`;
}

// ── Valor por extenso (recibo) ──
const UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n) {
    if (n === 0) return '';
    if (n === 100) return 'cem';
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(CEN[c]);
    if (r) p.push(r < 20 ? UN[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UN[r % 10] : ''));
    return p.join(' e ');
}
function inteiroExtenso(n) {
    if (n === 0) return 'zero';
    const milhoes = Math.floor(n / 1000000), mil = Math.floor((n % 1000000) / 1000), resto = n % 1000, p = [];
    if (milhoes) p.push(ate999(milhoes) + (milhoes === 1 ? ' milhão' : ' milhões'));
    if (mil) p.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
    if (resto) p.push(ate999(resto));
    // "e" entre as partes só quando a última parte é < 100 ou centena exata (regra usual do português)
    return p.length < 2 ? p[0] : p.slice(0, -1).join(', ') + (resto < 100 || resto % 100 === 0 ? ' e ' : ', ') + p[p.length - 1];
}
/** 15050 → "cento e cinquenta reais e cinquenta centavos". */
export function valorPorExtenso(centavos) {
    const n = Math.round(Number(centavos) || 0), reais = Math.floor(n / 100), cent = n % 100, p = [];
    if (reais || !cent) {
        const ext = inteiroExtenso(reais);
        p.push(`${ext}${reais >= 1000000 && reais % 1000000 === 0 ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`);
    }
    if (cent) p.push(`${inteiroExtenso(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`);
    return p.join(' e ');
}

/** Nº da nota fiscal (registro fiscal simples; o sistema NÃO emite nota): 1 a 30 letras, números, . / - _ ou espaço. */
export const notaFiscalValida = (t) => /^[\p{L}\p{N}.\/\-_ ]{1,30}$/u.test(so(t));

/** Confere o que a pessoa preencheu. Devolve { ok, erros: {campo: mensagem} }. */
export function validarRecibo(e = {}) {
    const erros = {};
    if (!so(e.pacienteNome)) erros.paciente = 'Escolha o paciente.';
    if (parseValor(e.valor) == null) erros.valor = 'Informe o valor (ex.: 150 ou 150,50).';
    if (!FORMAS.includes(e.forma)) erros.forma = 'Escolha a forma de pagamento.';
    if (!so(e.descricao)) erros.descricao = 'Descreva o que foi pago (ex.: Consulta médica).';
    else if (so(e.descricao).length > 120) erros.descricao = 'No máximo 120 letras.';
    if (so(e.pagadorNome).length > 120) erros.pagadorNome = 'No máximo 120 letras.';
    if (so(e.notaFiscal) && !notaFiscalValida(e.notaFiscal)) erros.notaFiscal = 'Nota fiscal: use letras, números, ponto, barra ou traço (até 30).';
    const cpf = so(e.pagadorCpf).replace(/\D/g, '');
    if (cpf && cpf.length !== 11) erros.pagadorCpf = 'O CPF tem 11 números.';
    return { ok: Object.keys(erros).length === 0, erros };
}

/** Documento do recibo, como o Firestore guarda (só campos aceitos pela regra). `numero` vem do contador. */
export function montarRecibo(e, { numero, uid, dia, agora } = {}) {
    const d = {
        numero, dia, valorCentavos: parseValor(e.valor), forma: e.forma,
        pacienteId: so(e.pacienteId).slice(0, 60), pacienteNome: so(e.pacienteNome).slice(0, 120),
        descricao: so(e.descricao).slice(0, 120), situacao: 'emitido', criadoPor: uid, criadoEm: agora,
    };
    const opc = { pagadorNome: so(e.pagadorNome).slice(0, 120), pagadorCpf: so(e.pagadorCpf).replace(/\D/g, '').slice(0, 11), agendamentoId: so(e.agendamentoId).slice(0, 60), notaFiscal: notaFiscalValida(e.notaFiscal) ? so(e.notaFiscal) : '', profissionalUid: so(e.profissionalUid).slice(0, 60), profissionalNome: so(e.profissionalNome).slice(0, 120) };
    Object.entries(opc).forEach(([k, v]) => { if (v) d[k] = v; });
    return d;
}

/** Número com zeros à esquerda: 7 → "000007". */
export const numeroRecibo = (n) => String(Number(n) || 0).padStart(6, '0');

/** "12345678901" → "123.456.789-01". */
export const fmtCpf = (c) => { const n = so(c).replace(/\D/g, ''); return n.length === 11 ? `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}` : so(c); };

/** Recibos de um dia (ISO). */
export const recibosDoDia = (lista, dia) => (lista || []).filter((r) => r.dia === dia);

/**
 * Resumo do caixa: cancelados NÃO entram no total (aparecem à parte). `porForma` na ordem de FORMAS,
 * sem as formas zeradas. `porProfissional` só com recibos que têm profissional.
 */
export function resumoCaixa(recibos) {
    const ok = (recibos || []).filter((r) => r.situacao !== 'cancelado'), canc = (recibos || []).filter((r) => r.situacao === 'cancelado');
    const soma = (l) => l.reduce((t, r) => t + (Number(r.valorCentavos) || 0), 0);
    const porForma = FORMAS.map((f) => { const l = ok.filter((r) => r.forma === f); return { forma: f, qtd: l.length, total: soma(l) }; }).filter((x) => x.qtd);
    const mapa = new Map();
    ok.forEach((r) => { if (!r.profissionalUid) return; const x = mapa.get(r.profissionalUid) || { uid: r.profissionalUid, nome: r.profissionalNome || '', qtd: 0, total: 0 }; x.qtd += 1; x.total += Number(r.valorCentavos) || 0; mapa.set(r.profissionalUid, x); });
    const total = soma(ok);
    return {
        total, qtd: ok.length, ticketMedio: ok.length ? Math.round(total / ok.length) : 0, porForma,
        porProfissional: [...mapa.values()].sort((a, b) => b.total - a.total), cancelados: { qtd: canc.length, total: soma(canc) },
    };
}

/** Dia ISO "2026-12-13" → "13/12/2026". */
export const diaBR = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(so(iso)); return m ? `${m[3]}/${m[2]}/${m[1]}` : so(iso); };

// ── Exportação para o contador (CSV) ──
const celula = (v) => {
    let t = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;                 // evita fórmula ao abrir na planilha
    return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
/**
 * CSV do período (separador `;`, vírgula decimal, abre direto no Excel/Planilhas em português). Inclui cancelados, marcados na coluna
 * "Situação". Não leva CPF nem dado clínico; leva o nome do paciente (uso interno/contador: LGPD, enviar com cuidado).
 */
export function csvCaixa(recibos) {
    const cab = ['Número', 'Data', 'Paciente', 'Referente a', 'Forma', 'Valor (R$)', 'Situação', 'Nota fiscal', 'Profissional'];
    const linhas = [...(recibos || [])].sort((a, b) => (a.numero || 0) - (b.numero || 0)).map((r) => [
        numeroRecibo(r.numero), diaBR(r.dia), r.pacienteNome, r.descricao, ROTULO_FORMA[r.forma] || r.forma,
        (Math.round(Number(r.valorCentavos) || 0) / 100).toFixed(2).replace('.', ','), r.situacao === 'cancelado' ? 'Cancelado' : 'Emitido', r.notaFiscal || '', r.profissionalNome || '',
    ]);
    return '\ufeff' + [cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
}

// ── Despesas (saídas) e resultado do período. Só o administrador lança e vê (valores sensíveis). ──
export const CATEGORIAS_DESPESA = ['aluguel', 'salarios', 'materiais', 'impostos', 'servicos', 'equipamentos', 'marketing', 'outros'];
export const ROTULO_CATEGORIA = {
    aluguel: 'Aluguel e condomínio', salarios: 'Salários e repasses', materiais: 'Materiais e medicamentos', impostos: 'Impostos e taxas', servicos: 'Serviços (contador, limpeza, internet…)',
    equipamentos: 'Equipamentos e manutenção', marketing: 'Marketing', outros: 'Outras despesas',
};

/** Confere o formulário da despesa. */
export function validarDespesa(e = {}) {
    const erros = {};
    if (parseValor(e.valor) == null) erros.valor = 'Informe o valor (ex.: 1200 ou 89,90).';
    if (!CATEGORIAS_DESPESA.includes(e.categoria)) erros.categoria = 'Escolha a categoria.';
    if (!so(e.descricao)) erros.descricao = 'Descreva a despesa (ex.: Aluguel de dezembro).';
    else if (so(e.descricao).length > 120) erros.descricao = 'No máximo 120 letras.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(so(e.dia))) erros.dia = 'Informe a data.';
    return { ok: Object.keys(erros).length === 0, erros };
}

/** Documento da despesa, como o Firestore guarda (só campos aceitos pela regra). */
export const montarDespesa = (e, { uid, agora } = {}) => ({
    dia: so(e.dia), valorCentavos: parseValor(e.valor), categoria: e.categoria, descricao: so(e.descricao).slice(0, 120),
    situacao: 'lancada', criadoPor: uid, criadoEm: agora,
});

/** Resumo das despesas (canceladas ficam fora do total) e o resultado do período (recebido − despesas). */
export function resumoDespesas(despesas, recebidoCentavos = 0) {
    const ok = (despesas || []).filter((d) => d.situacao !== 'cancelada'), canc = (despesas || []).length - ok.length;
    const total = ok.reduce((t, d) => t + (Number(d.valorCentavos) || 0), 0);
    const porCategoria = CATEGORIAS_DESPESA.map((c) => { const l = ok.filter((d) => d.categoria === c); return { categoria: c, qtd: l.length, total: l.reduce((t, d) => t + (Number(d.valorCentavos) || 0), 0) }; }).filter((x) => x.qtd);
    return { total, qtd: ok.length, canceladas: canc, porCategoria, resultado: Math.round(Number(recebidoCentavos) || 0) - total };
}

/** CSV das despesas (mesmo formato do CSV do caixa). */
export function csvDespesas(despesas) {
    const cab = ['Data', 'Categoria', 'Descrição', 'Valor (R$)', 'Situação'];
    const linhas = [...(despesas || [])].sort((a, b) => String(a.dia).localeCompare(String(b.dia))).map((d) => [
        diaBR(d.dia), ROTULO_CATEGORIA[d.categoria] || d.categoria, d.descricao, (Math.round(Number(d.valorCentavos) || 0) / 100).toFixed(2).replace('.', ','), d.situacao === 'cancelada' ? 'Cancelada' : 'Lançada',
    ]);
    return '\ufeff' + [cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
}
