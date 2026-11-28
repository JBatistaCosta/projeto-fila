// Índice de Apgar. Texto próprio. Status: a conferir.
import { FIG } from './figuras.js';
const opcoes = (lista, figs) => lista.map(([valor, rotulo, pontos], i) => ({ valor, rotulo, pontos, ...(figs ? { figura: figs[i] } : {}) }));
export default {
    id: 'apgar',
    nome: 'Índice de Apgar',
    tipo: 'escore',
    especialidades: ['pediatria', 'urgencia'],
    finalidade: 'Avaliar a vitalidade do recém-nascido ao 1º e ao 5º minuto de vida.',
    populacao: 'Recém-nascidos, logo após o nascimento.',
    naoUsarSe: [
        'Aplicar ao 1º e ao 5º minuto. Se o valor ao 5º minuto for menor que 7, repetir a cada 5 minutos até 20 minutos.',
        'Não deve guiar sozinho a reanimação: as manobras começam antes do 1º minuto, pela avaliação clínica.',
        'Prematuros e uso de medicamentos pela mãe podem baixar a nota sem asfixia.',
    ],
    campos: [
        { id: 'fc', rotulo: 'Frequência cardíaca', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Menor que 100 bpm', 1], ['2', '100 bpm ou mais', 2]], FIG.apgar.fc) },
        { id: 'resp', rotulo: 'Respiração', tipo: 'escolha', opcoes: opcoes([['0', 'Ausente', 0], ['1', 'Fraca ou irregular', 1], ['2', 'Forte, choro', 2]], FIG.apgar.resp) },
        { id: 'tonus', rotulo: 'Tônus muscular', tipo: 'escolha', opcoes: opcoes([['0', 'Flácido', 0], ['1', 'Alguma flexão das extremidades', 1], ['2', 'Movimentos ativos', 2]], FIG.apgar.tonus) },
        { id: 'irrit', rotulo: 'Irritabilidade reflexa (resposta ao estímulo)', tipo: 'escolha', opcoes: opcoes([['0', 'Sem resposta', 0], ['1', 'Careta ou choro fraco', 1], ['2', 'Choro forte, tosse ou espirro', 2]], FIG.apgar.irrit) },
        { id: 'cor', rotulo: 'Cor da pele', tipo: 'escolha', opcoes: opcoes([['0', 'Cianose ou palidez em todo o corpo', 0], ['1', 'Corpo rosado, extremidades azuladas', 1], ['2', 'Todo o corpo rosado', 2]], FIG.apgar.cor) },
    ],
    pontuacaoMinima: 0,
    pontuacaoMaxima: 10,
    faixas: [
        { de: 0, rotulo: 'Depressão grave (0 a 3)', interpretacao: 'Nota de 0 a 3: vitalidade muito baixa.' },
        { de: 4, rotulo: 'Depressão moderada (4 a 6)', interpretacao: 'Nota de 4 a 6: vitalidade moderadamente baixa.' },
        { de: 7, rotulo: 'Normal (7 a 10)', interpretacao: 'Nota de 7 a 10: considerada normal.' },
    ],
    cid10Sugeridos: [],
    versao: '1', atualizadoEm: '2026-11-27',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [{ id: 'figuras', rotulo: 'Figuras dos cartões', descricao: 'Desenhos esquemáticos originais; conferir se representam bem cada opção.' }],
    status: 'a_conferir',
    fontes: [
        { citacao: 'Apgar V. A proposal for a new method of evaluation of the newborn infant. Curr Res Anesth Analg 1953;32(4):260-267.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Apgar+A+proposal+for+a+new+method+of+evaluation+of+the+newborn+infant+1953' },
        { citacao: 'American Academy of Pediatrics, ACOG. The Apgar Score. Committee Opinion No. 644. Obstet Gynecol 2015;126(4):e52-e55.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=The+Apgar+Score+Committee+Opinion+644+2015' },
    ],
    licenca: 'Escala publicada; rótulos e textos escritos com palavras próprias.',
    casosTeste: [
        { valores: { fc: '2', resp: '2', tonus: '2', irrit: '2', cor: '2' }, total: 10, faixa: 'Normal (7 a 10)' },
        { valores: { fc: '0', resp: '0', tonus: '0', irrit: '0', cor: '0' }, total: 0, faixa: 'Depressão grave (0 a 3)' },
        { valores: { fc: '1', resp: '1', tonus: '1', irrit: '1', cor: '1' }, total: 5, faixa: 'Depressão moderada (4 a 6)' },
        { valores: { fc: '2', resp: '1', tonus: '1', irrit: '2', cor: '1' }, total: 7, faixa: 'Normal (7 a 10)' },
        { valores: { fc: '2' }, faltando: ['Respiração', 'Tônus muscular', 'Irritabilidade reflexa (resposta ao estímulo)', 'Cor da pele'] },
    ],
};
