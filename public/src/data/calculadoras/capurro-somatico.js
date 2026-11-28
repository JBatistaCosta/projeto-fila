// Idade gestacional pelo método de Capurro somático (cinco sinais físicos). Texto próprio; desenhos esquemáticos próprios. Status: a conferir.
import { FIG } from './figuras.js';
const opcoes = (lista, figs) => lista.map(([valor, rotulo, pontos], i) => ({ valor, rotulo, pontos, figura: figs[i] }));
const sd = (d) => `${Math.floor(d / 7)} semanas e ${d % 7} ${d % 7 === 1 ? 'dia' : 'dias'}`;
const soma = (v) => ['pele', 'orelha', 'mama', 'mamilo', 'pregas'].reduce((s, k) => s + Number(v[k]), 0);
export default {
    id: 'capurro-somatico',
    nome: 'Idade gestacional pelo Capurro somático',
    tipo: 'formula',
    especialidades: ['pediatria'],
    finalidade: 'Estimar a idade gestacional do recém-nascido por cinco sinais físicos: textura da pele, forma da orelha, glândula mamária, formação do mamilo e pregas plantares. IG em dias = soma dos pontos + 204.',
    populacao: 'Recém-nascidos, principalmente quando a DUM e o ultrassom precoce não estão disponíveis.',
    naoUsarSe: [
        'Quando há ultrassom precoce confiável, ele tem prioridade sobre o exame físico do recém-nascido.',
        'É uma estimativa, com margem de cerca de 2 semanas. Tende a superestimar a idade em prematuros muito pequenos; confirmar com outro método.',
        'As figuras são esquemas simples feitos para ajudar a reconhecer o sinal. Não substituem o atlas nem o exame do bebê.',
    ],
    campos: [
        { id: 'pele', rotulo: 'Textura da pele', tipo: 'escolha', opcoes: opcoes([['0', 'Muito fina, gelatinosa', 0], ['5', 'Fina e lisa', 5], ['10', 'Um pouco mais grossa, descamação superficial', 10], ['15', 'Grossa, rachaduras superficiais', 15], ['20', 'Grossa, apergaminhada, rachaduras profundas', 20]], FIG.capurro.pele) },
        { id: 'orelha', rotulo: 'Forma da orelha', tipo: 'escolha', opcoes: opcoes([['0', 'Chata, sem forma, borda pouco dobrada', 0], ['8', 'Borda parcialmente dobrada', 8], ['16', 'Dobrada em toda a parte de cima', 16], ['24', 'Totalmente dobrada, bem formada', 24]], FIG.capurro.orelha) },
        { id: 'mama', rotulo: 'Glândula mamária (tecido palpável)', tipo: 'escolha', opcoes: opcoes([['0', 'Não palpável', 0], ['5', 'Palpável, menor que 5 mm', 5], ['10', 'De 5 a 10 mm', 10], ['15', 'Maior que 10 mm', 15]], FIG.capurro.mama) },
        { id: 'mamilo', rotulo: 'Formação do mamilo e aréola', tipo: 'escolha', opcoes: opcoes([['0', 'Mamilo visível, sem aréola', 0], ['5', 'Aréola lisa e chata, menor que 7,5 mm', 5], ['10', 'Aréola pontilhada, maior que 7,5 mm, borda não elevada', 10], ['15', 'Aréola pontilhada, maior que 7,5 mm, borda elevada', 15]], FIG.capurro.mamilo) },
        { id: 'pregas', rotulo: 'Pregas plantares', tipo: 'escolha', opcoes: opcoes([['0', 'Sem pregas', 0], ['5', 'Marcas mal definidas na metade da frente', 5], ['10', 'Marcas bem definidas na metade da frente, sulcos no terço da frente', 10], ['15', 'Sulcos na metade da frente', 15], ['20', 'Sulcos em mais da metade da frente', 20]], FIG.capurro.pregas) },
    ],
    calcular: (v) => soma(v) + 204,
    formatarValor: (d) => sd(d),
    extras: (v) => {
        const d = soma(v) + 204;
        return [{ rotulo: 'Soma dos pontos', texto: String(soma(v)) }, { rotulo: 'Idade gestacional em dias', texto: String(d) },
            { rotulo: 'Classificação pela idade gestacional', texto: d < 259 ? 'pré-termo (menos de 37 semanas)' : d < 294 ? 'termo (37 a 41 semanas e 6 dias)' : 'pós-termo (42 semanas ou mais)' }];
    },
    casasDecimais: 0,
    unidadeResultado: '',
    faixas: [],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Capurro H, Konichezky S, Fonseca D, Caldeyro-Barcia R. A simplified method for diagnosis of gestational age in the newborn infant. J Pediatr 1978;93(1):120-122.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Capurro+simplified+method+for+diagnosis+of+gestational+age+in+the+newborn+infant+1978' },
    ],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Método publicado; textos e desenhos próprios.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'cortes', rotulo: 'Constante 204 e cortes pré-termo/termo/pós-termo', descricao: 'Escritos de memória; comparar com Capurro 1978.' }, { id: 'figuras', rotulo: 'Figuras dos cartões', descricao: 'Desenhos esquemáticos originais.' }],
    status: 'a_conferir',
    casosTeste: [
        { valores: { pele: '20', orelha: '24', mama: '15', mamilo: '15', pregas: '20' }, valor: 298 },
        { valores: { pele: '5', orelha: '8', mama: '5', mamilo: '5', pregas: '5' }, valor: 232 },
        { valores: { pele: '10', orelha: '16', mama: '10', mamilo: '10', pregas: '10' }, valor: 260 },
        { valores: { pele: '10' }, faltando: ['Forma da orelha', 'Glândula mamária (tecido palpável)', 'Formação do mamilo e aréola', 'Pregas plantares'] },
    ],
};
