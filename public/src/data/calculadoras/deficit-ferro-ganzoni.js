// Déficit total de ferro pela fórmula de Ganzoni, com apoio à suplementação oral. Só aritmética; texto próprio. Status: a conferir.
const f = (n, c = 0) => Number(n.toFixed(c)).toLocaleString('pt-BR', { maximumFractionDigits: c });
const reserva = (peso) => (peso >= 35 ? 500 : 15 * peso);
const deficit = (v) => v.peso * (v.hbAlvo - v.hb) * 2.4 + reserva(v.peso);
const erroHb = (v) => (v.hbAlvo <= v.hb ? 'A hemoglobina alvo precisa ser maior que a atual' : '');
export default {
    id: 'deficit-ferro-ganzoni',
    nome: 'Déficit de ferro (Ganzoni) e suplementação',
    tipo: 'formula',
    especialidades: ['clinica_medica', 'pediatria'],
    finalidade: 'Estimar o déficit total de ferro (mg) pela fórmula de Ganzoni e converter em número de ampolas ou doses; para ferro oral, calcular a faixa diária por kg e o número de unidades do produto escolhido.',
    populacao: 'Adultos e crianças com anemia por deficiência de ferro já confirmada.',
    naoUsarSe: [
        'Não confirma o diagnóstico: use só depois de definida a deficiência de ferro e investigada a causa.',
        'Anemia inflamatória, talassemia e sobrecarga de ferro não se tratam com esta conta.',
        'O ferro endovenoso tem dose máxima por infusão e regras próprias na bula de cada produto (alguns, como o carboximaltose, usam tabela em vez de Ganzoni): confira a bula.',
    ],
    campos: [
        { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 3, max: 250, passo: 0.1 },
        { id: 'hb', rotulo: 'Hemoglobina atual', tipo: 'numero', unidade: 'g/dL', min: 2, max: 20, passo: 0.1 },
        { id: 'hbAlvo', rotulo: 'Hemoglobina alvo', tipo: 'numero', unidade: 'g/dL', min: 8, max: 20, passo: 0.1 },
        { id: 'feUnidade', rotulo: 'Ferro elementar por unidade do produto oral escolhido (opcional)', tipo: 'numero', unidade: 'mg', min: 0.5, max: 500, passo: 0.5, opcional: true },
    ],
    faltaDados: (v) => erroHb(v),
    avisosPopulacao: [
        { quando: (v) => !erroHb(v) && v.hb >= 12, texto: 'Hemoglobina atual já próxima do normal: confira se há mesmo déficit a repor.' },
        { quando: (v) => !erroHb(v) && deficit(v) > 3000, texto: 'Déficit total acima de 3 g: confira os dados (peso, hemoglobina) e considere dividir em várias infusões.' },
    ],
    calcular: (v) => deficit(v),
    casasDecimais: 0,
    unidadeResultado: 'mg de ferro',
    formatarValor: (x) => `${f(x)} mg`,
    extras: (v) => {
        const d = deficit(v), res = reserva(v.peso);
        const out = [
            { rotulo: 'Como foi calculado', texto: `${f(v.peso, 1)} kg × (${f(v.hbAlvo, 1)} − ${f(v.hb, 1)}) g/dL × 2,4 + reserva de ${f(res)} mg (${v.peso >= 35 ? '500 mg, peso ≥ 35 kg' : '15 mg/kg, peso < 35 kg'}) = ${f(d)} mg.` },
            { rotulo: 'Em ampolas de 100 mg', texto: `${f(d / 100, 1)} ampolas (ex.: sacarato de hidróxido férrico 100 mg/5 mL); a dose por infusão e o intervalo seguem a bula.` },
            { rotulo: 'Ferro oral (referência pediátrica)', texto: `3 a 6 mg/kg/dia de ferro elementar = ${f(3 * v.peso)} a ${f(6 * v.peso)} mg/dia (fonte secundária; confira o protocolo do serviço).` },
        ];
        if (v.feUnidade) out.push({ rotulo: 'Unidades do seu produto oral', texto: `${f((3 * v.peso) / v.feUnidade, 1)} a ${f((6 * v.peso) / v.feUnidade, 1)} unidades por dia (com ${f(v.feUnidade, 1)} mg de ferro elementar cada).` });
        return out;
    },
    faixas: [],
    cid10Sugeridos: ['D50'],
    fontes: [
        { citacao: 'Fórmula de Ganzoni (déficit = peso × (Hb alvo − Hb atual) × 2,4 + reservas). Descrição em Norma DGS, ferropenia no adulto (Portugal).', link: 'https://ordemdosmedicos.pt/files/pdfs/Ggjp-Norma-DGS-ferropenia-no-adulto.pdf' },
        { citacao: 'Ministério da Saúde. Protocolo Clínico e Diretrizes Terapêuticas: anemia por deficiência de ferro (2014).', link: 'https://www.gov.br/saude/pt-br/assuntos/pcdt/arquivos/2014/pcdt_anemia_deficienciaferro_2014.pdf' },
    ],
    versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmula de domínio público; texto escrito com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'ganzoni', rotulo: 'Fórmula e reservas', descricao: 'Conferir a constante 2,4, a reserva (500 mg com 35 kg ou mais; 15 mg/kg abaixo) e a hemoglobina alvo (a bula do produto pode usar outra, ex.: 13 a 15 g/dL).' },
        { id: 'oral', rotulo: 'Ferro oral', descricao: 'A faixa 3 a 6 mg/kg/dia veio de fonte secundária (documento municipal). O texto do PCDT do Ministério da Saúde não foi lido; conferir também a dose de adulto, que não foi incluída.' },
    ],
    casosTeste: [
        { valores: { peso: '70', hb: '8', hbAlvo: '13' }, valor: 1340, avisos: 0 },
        { valores: { peso: '20', hb: '8', hbAlvo: '12' }, valor: 492, avisos: 0 },
        { valores: { peso: '70', hb: '12.5', hbAlvo: '13' }, valor: 584, avisos: 1 },
        { valores: { peso: '70', hb: '8', hbAlvo: '8' }, faltando: ['A hemoglobina alvo precisa ser maior que a atual'] },
    ],
};
