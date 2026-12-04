// Critérios ACR/EULAR 2019 para doença relacionada à IgG4. Pesos conferidos na Tabela 4 do artigo oficial (PDF do ACR). Texto próprio. Status: a conferir.
const op = (valor, rotulo, pontos) => ({ valor, rotulo, pontos });
export default {
    id: 'igg4-2019',
    nome: 'Doença relacionada à IgG4: critérios ACR/EULAR 2019',
    tipo: 'escore',
    especialidades: ['reumatologia', 'clinica_medica'],
    finalidade: 'Classificar doença relacionada à IgG4 em três passos: entrada (órgão típico acometido), exclusão (itens que afastam a doença) e soma dos pontos de inclusão (20 ou mais).',
    populacao: 'Pessoas com suspeita de doença relacionada à IgG4 e acometimento de um órgão típico (pâncreas, glândulas salivares, vias biliares, órbitas, rim, pulmão, aorta, retroperitônio, paquimeninge ou tireoide de Riedel).',
    naoUsarSe: [
        'São critérios de classificação para estudos, não de diagnóstico. O diagnóstico é do médico, com o conjunto clínico, laboratorial, de imagem e de biópsia.',
        'Só avalie a inclusão se a entrada for atendida e nenhum critério de exclusão estiver presente.',
        'Biópsia de linfonodo, de mucosa do trato digestivo e de pele não vale para a imunocoloração.',
        'Sem biópsia ou sem IgG4 sérica a sensibilidade cai muito (o artigo relata cerca de 49% sem dados de patologia e 75% sem IgG4 sérica).',
    ],
    campos: [
        { id: 'entrada', rotulo: 'Passo 1, entrada: acometimento clínico ou de imagem característico de órgão típico, OU inflamação com infiltrado linfoplasmocitário de causa incerta nesses órgãos', tipo: 'sim_nao', pontos: 0 },
        { id: 'exclusao', rotulo: 'Passo 2, exclusão: há algum item de exclusão?', tipo: 'sim_nao', pontos: 0, dica: 'Em resumo (confira a lista completa no artigo, Tabela 4): febre; sem resposta a glicocorticoide; leucopenia com plaquetopenia sem explicação; eosinofilia periférica; ANCA (PR3 ou MPO) positivo; anti-SSA/Ro ou anti-SSB/La; anti-DNA, RNP ou Sm; outro autoanticorpo específico de doença; crioglobulinemia; imagem suspeita de câncer ou infecção não investigada; progressão rápida na imagem; alterações de ossos longos de Erdheim-Chester; esplenomegalia; biópsia com infiltrado sugestivo de neoplasia, tumor miofibroblástico inflamatório, neutrófilos proeminentes, vasculite necrosante, necrose proeminente, inflamação granulomatosa predominante ou doença histiocitária; doença de Castleman multicêntrica; Crohn ou retocolite se só há doença pancreatobiliar; Hashimoto se só a tireoide está acometida.' },
        { id: 'histologia', rotulo: 'Histopatologia (conta só o maior item)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Biópsia não feita ou sem informação útil', 0),
            op('denso', 'Infiltrado linfocitário denso', 4),
            op('flebite', 'Infiltrado linfocitário denso e flebite obliterativa', 6),
            op('estoriforme', 'Infiltrado denso e fibrose estoriforme, com ou sem flebite obliterativa', 13),
        ] },
        { id: 'imuno', rotulo: 'Imunocoloração (razão IgG4+/IgG+ e IgG4+ por campo de grande aumento)', tipo: 'escolha', padrao: 'nada', dica: 'Pesos do artigo: 0 se razão 0 a 40% (ou indeterminada) e menos de 10 células/campo; 7 se razão ≥41% com 0 a 9 células/campo (ou indeterminado), ou razão 0 a 40% (ou indeterminada) com ≥10 células/campo (ou indeterminado); 14 se razão 41 a 70% com ≥10 células/campo, ou razão ≥71% com 10 a 50 células/campo; 16 se razão ≥71% e ≥51 células/campo.', opcoes: [
            op('nada', 'Não feita, ou razão 0 a 40% com 0 a 9 células/campo', 0),
            op('7', 'Peso 7 (ver a regra acima)', 7),
            op('14', 'Peso 14 (razão 41 a 70% com ≥10/campo, ou razão ≥71% com 10 a 50/campo)', 14),
            op('16', 'Peso 16 (razão ≥71% e ≥51 células/campo)', 16),
        ] },
        { id: 'igg4', rotulo: 'IgG4 sérica', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Normal ou não dosada', 0),
            op('menos2', 'Acima do normal e abaixo de 2 vezes o limite superior', 4),
            op('2a5', '2 a 5 vezes o limite superior', 6),
            op('mais5', 'Mais de 5 vezes o limite superior', 11),
        ] },
        { id: 'glandulas', rotulo: 'Glândulas lacrimais, parótidas, sublinguais e submandibulares (bilaterais)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Nenhum conjunto acometido', 0),
            op('um', 'Um conjunto de glândulas acometido', 6),
            op('dois', 'Dois ou mais conjuntos acometidos', 14),
        ] },
        { id: 'torax', rotulo: 'Tórax (conta só o maior item)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Não avaliado ou nenhum dos itens abaixo', 0),
            op('peribronco', 'Espessamento peribroncovascular e septal', 4),
            op('paravertebral', 'Massa de partes moles paravertebral em faixa no tórax', 10),
        ] },
        { id: 'pancreas', rotulo: 'Pâncreas e vias biliares (conta só o maior item)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Não avaliado ou nenhum dos itens abaixo', 0),
            op('difuso', 'Aumento difuso do pâncreas (perda das lobulações)', 8),
            op('capsula', 'Aumento difuso do pâncreas com halo em cápsula e menor realce', 11),
            op('biliar', 'Pâncreas (qualquer um dos dois) e acometimento da via biliar', 19),
        ] },
        { id: 'rim', rotulo: 'Rim (conta só o maior item)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Não avaliado ou nenhum dos itens abaixo', 0),
            op('complemento', 'Hipocomplementemia', 6),
            op('pelve', 'Espessamento ou partes moles na pelve renal', 8),
            op('cortex', 'Áreas de baixa densidade bilaterais no córtex renal', 10),
        ] },
        { id: 'retro', rotulo: 'Retroperitônio (conta só o maior item)', tipo: 'escolha', padrao: 'nada', opcoes: [
            op('nada', 'Não avaliado ou nenhum dos itens abaixo', 0),
            op('aorta', 'Espessamento difuso da parede da aorta abdominal', 4),
            op('periaortico', 'Partes moles circunferenciais ou anterolaterais ao redor da aorta infrarrenal ou das ilíacas', 8),
        ] },
    ],
    pontuacaoMaxima: 101,
    desvios: [
        { quando: (v) => !v.entrada, ocultarTotal: true, faixa: { rotulo: 'Entrada não atendida', interpretacao: 'Sem acometimento característico de órgão típico (ou infiltrado linfoplasmocitário de causa incerta nesses órgãos), o caso não pode ser considerado para classificação.' } },
        { quando: (v) => !!v.exclusao, ocultarTotal: true, faixa: { rotulo: 'Excluído por critério de exclusão', interpretacao: 'Qualquer item de exclusão afasta a classificação como doença relacionada à IgG4.' } },
        { quando: (v, p, t) => t >= 20, faixa: { rotulo: 'Classificado como doença relacionada à IgG4 (20 pontos ou mais)', interpretacao: 'Entrada atendida, sem critério de exclusão e com 20 pontos ou mais na inclusão. No artigo, o corte de 20 deu especificidade de 99,2% e sensibilidade de 85,5% na primeira coorte de validação.' } },
        { quando: () => true, faixa: { rotulo: 'Não classificado como doença relacionada à IgG4 (abaixo de 20 pontos)', interpretacao: 'Os pontos de inclusão não chegam a 20.' } },
    ],
    faixas: [
        { de: 0, rotulo: 'Não classificado (abaixo de 20 pontos)', interpretacao: 'Os pontos de inclusão não chegam a 20.' },
        { de: 20, rotulo: 'Classificado (20 pontos ou mais)', interpretacao: 'Atinge o corte de 20 pontos da inclusão.' },
    ],
    cid10Sugeridos: ['D89.8'],
    fontes: [
        { citacao: 'Wallace ZS et al. The 2019 ACR/EULAR classification criteria for IgG4-related disease. Arthritis Rheumatol 2020;72(1):7-19.', link: 'https://doi.org/10.1002/art.41120' },
    ],
    versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Critérios de classificação publicados pelo ACR/EULAR; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    revisao: [
        { id: 'pesos', rotulo: 'Pesos da inclusão', descricao: 'Pesos lidos na Tabela 4 do artigo oficial (PDF do ACR). Conferir cada nível contra a tabela.' },
        { id: 'exclusao-lista', rotulo: 'Lista de exclusão', descricao: 'A exclusão é um único interruptor com a lista resumida na dica; a lista oficial tem mais detalhes (Tabela 1 do artigo).' },
    ],
    casosTeste: [
        { valores: { exclusao: true, histologia: 'estoriforme' }, total: 13, faixa: 'Entrada não atendida' },
        { valores: { entrada: true, exclusao: true, histologia: 'estoriforme', igg4: 'mais5' }, total: 24, faixa: 'Excluído por critério de exclusão' },
        { valores: { entrada: true, histologia: 'denso', igg4: 'menos2', glandulas: 'um' }, total: 14, faixa: 'Não classificado como doença relacionada à IgG4 (abaixo de 20 pontos)' },
        { valores: { entrada: true, histologia: 'estoriforme', imuno: '16', glandulas: 'dois' }, total: 43, faixa: 'Classificado como doença relacionada à IgG4 (20 pontos ou mais)' },
        { valores: { entrada: true, pancreas: 'biliar', igg4: '2a5' }, total: 25, faixa: 'Classificado como doença relacionada à IgG4 (20 pontos ou mais)' },
    ],
};
