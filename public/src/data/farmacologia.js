// public/src/data/farmacologia.js
// Dados farmacológicos de referência por princípio ativo (farmacocinética), extraídos de bulas profissionais por
// scripts/farmacologiaPdf.mjs e selecionados à mão. Cada linha traz o trecho copiado da bula em `trecho` e fica
// `status: 'a_conferir'` até alguém conferir com a bula oficial da Anvisa. Não altera nenhuma conta nem bloqueia nada.
// `ativo` = slug do nome do ativo (mesmo formato de doseMaxima.js). `populacao`: 'geral' ou o subgrupo da bula.
// `parametro`: meia_vida | clearance | volume_distribuicao | biodisponibilidade | ligacao_proteica | excrecao | metabolismo.
// `valor` é texto (pode ser faixa ou limite, ex.: '1,5–2,5', '>90'); `unidade` descreve o que o valor mede.

export const FARMACOLOGIA = [
    {
        ativo: 'meropenem', parametro: 'meia_vida', populacao: 'geral',
        valor: '1', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Meronem IV, Pfizer (item 3, Características farmacológicas; baixada de pfizer.com.br em 18/10/2026)',
        trecho: 'Em pacientes saudáveis a meia-vida de eliminação de meropeném é de aproximadamente 1 hora; o volume de distribuição médio é de aproximadamente 0,25 L/kg e o clearance médio é de 239 mL/min a 500 mg, caindo para 205 mL/min a 2g.',
        status: 'a_conferir',
    },
    {
        ativo: 'meropenem', parametro: 'volume_distribuicao', populacao: 'geral',
        valor: '0,25', unidade: 'L/kg',
        fonte: 'Bula para o profissional de saúde · Meronem IV, Pfizer (item 3, Características farmacológicas; baixada de pfizer.com.br em 18/10/2026)',
        trecho: 'Em pacientes saudáveis a meia-vida de eliminação de meropeném é de aproximadamente 1 hora; o volume de distribuição médio é de aproximadamente 0,25 L/kg e o clearance médio é de 239 mL/min a 500 mg, caindo para 205 mL/min a 2g.',
        status: 'a_conferir',
    },
    {
        ativo: 'meropenem', parametro: 'excrecao', populacao: 'geral',
        valor: '70 (50–75)', unidade: '% inalterado em 12 h',
        fonte: 'Bula para o profissional de saúde · Meronem IV, Pfizer (item 3, Características farmacológicas; baixada de pfizer.com.br em 18/10/2026)',
        trecho: 'Eliminação Meropeném é primariamente excretado inalterado pelos rins; aproximadamente 70% (50-75%) da dose é excretada inalterada em 12 horas.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', parametro: 'meia_vida', populacao: 'geral',
        valor: '2', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'Eliminação A meia-vida média de eliminação da cefepima é de aproximadamente 2 horas e não varia com relação à dose entre 250 mg a 2 g.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', parametro: 'clearance', populacao: 'geral',
        valor: '120', unidade: 'mL/min',
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'O clearance corpóreo total médio é de 120 mL/min.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', parametro: 'excrecao', populacao: 'geral',
        valor: '85', unidade: '% inalterado na urina',
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A recuperação urinária da cefepima inalterada representa aproximadamente 85% da dose administrada; altas concentrações de cefepima inalterada são encontradas na urina.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', parametro: 'biodisponibilidade', populacao: 'crianças',
        valor: '82', unidade: '% (IM)',
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A biodisponibilidade média foi de 82% após injeção IM.',
        status: 'a_conferir',
    },
    {
        ativo: 'vancomicina', parametro: 'volume_distribuicao', populacao: 'geral',
        valor: '0,5–1 (0,7 usado em cálculos)', unidade: 'L/kg',
        fonte: 'Bula para o profissional de saúde · Cloridrato de vancomicina 500 mg e 1 g (item 3, Farmacocinética; PDF enviado em 18/10/2026)',
        trecho: 'Distribuição: o volume de distribuição está entre 0,5 e 1 L/kg, sendo 0,7 L/kg o valor mais utilizado em cálculos.',
        status: 'a_conferir',
    },
    {
        ativo: 'vancomicina', parametro: 'meia_vida', populacao: 'geral',
        valor: '6 (4–11); ~7 dias se oligúria/anúria', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Cloridrato de vancomicina 500 mg e 1 g (item 3, Farmacocinética; PDF enviado em 18/10/2026)',
        trecho: '1 Eliminação: a meia-vida plasmática média é de aproximadamente 6 horas (faixa de 4 a 11 horas) para pacientes com função renal normal, porém em pacientes com função renal diminuída (oligúria ou anúria) a meia-vida plasmática é de aproximadamente 7 dias (faixa de 6 a 10 dias).',
        status: 'a_conferir',
    },
    {
        ativo: 'vancomicina', parametro: 'metabolismo', populacao: 'geral',
        valor: '75–90', unidade: '% renal (≈5% metabolizado)',
        fonte: 'Bula para o profissional de saúde · Cloridrato de vancomicina 500 mg e 1 g (item 3, Farmacocinética; PDF enviado em 18/10/2026)',
        trecho: 'A vancomicina é eliminada de 75-90% pela via renal por filtração glomerular, apenas cerca de 5% da dose é metabolizada.',
        status: 'a_conferir',
    },
    {
        ativo: 'linezolida', parametro: 'ligacao_proteica', populacao: 'geral',
        valor: '31', unidade: '%',
        fonte: 'Bula para o profissional de saúde · Linezolida, ABL Brasil (propriedades farmacocinéticas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A ligação às proteínas plasmáticas é de aproximadamente 31% e não é dependente da concentração plasmática.',
        status: 'a_conferir',
    },
    {
        ativo: 'metronidazol', parametro: 'meia_vida', populacao: 'geral',
        valor: '8–10', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Metronidazol, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A meia-vida plasmática é de 8 a 10 horas.',
        status: 'a_conferir',
    },
    {
        ativo: 'metronidazol', parametro: 'ligacao_proteica', populacao: 'geral',
        valor: '<10', unidade: '%',
        fonte: 'Bula para o profissional de saúde · Metronidazol, ABL Brasil (item 3, Características farmacológicas; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A ligação às proteínas plasmáticas é baixa: menor que 10%.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'biodisponibilidade', populacao: 'geral',
        valor: '>90', unidade: '% (IM)',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'A biodisponibilidade após administração I.M. é superior a 90%.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'ligacao_proteica', populacao: 'geral',
        valor: '96–98', unidade: '%',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'De 96% a 98% de midazolam é ligado às proteínas plasmáticas, principalmente à albumina.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'volume_distribuicao', populacao: 'geral',
        valor: '0,7–1,2', unidade: 'L/kg',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'O volume de distribuição em equilíbrio dinâmico é de 0,7 – 1,2 L/kg.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'meia_vida', populacao: 'geral',
        valor: '1,5–2,5', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'Eliminação Em voluntários jovens e sadios, a meia-vida de eliminação de midazolam varia de 1,5 a 2,5 horas.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'clearance', populacao: 'geral',
        valor: '300–500', unidade: 'mL/min',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'O clearance plasmático é de 300 a 500 mL/min.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', parametro: 'meia_vida', populacao: 'crianças',
        valor: '6–12 (pré-termo e neonatos)', unidade: 'h',
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 5 mg/mL, União Química (item 3, Características farmacológicas; PDF enviado em 18/10/2026)',
        trecho: 'Em crianças pré-termo e neonatos: a meia-vida de eliminação é, em média, de 6 a 12 horas, e o clearance é reduzido provavelmente por causa da imaturidade hepática.',
        status: 'a_conferir',
    },
];

/** Linhas de um ativo (slug). */
export function farmacologiaDoAtivo(slug) {
    return FARMACOLOGIA.filter((r) => r.ativo === slug);
}
