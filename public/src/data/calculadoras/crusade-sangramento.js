// Escore CRUSADE de risco de sangramento maior intra-hospitalar na síndrome coronariana aguda sem supra de ST. Texto próprio. Status: a conferir.
// Fonte lida no texto original (XML): Diretrizes da SBC sobre Angina Instável e IAM sem Supradesnível do ST, 2021, seção 5.3.2, Tabela 1.6.
// A diretriz traz a tabela de pontos, mas NÃO os cortes de categoria de risco: por isso só a soma é mostrada.
// Leitura dos intervalos: a tabela da diretriz deixa lacunas entre faixas (ex.: clearance "< 15" e "16-30"; hematócrito "37-39,9" e "> 40"); aqui os valores
// intermediários seguem para a faixa de cima (o limite inferior da faixa seguinte fecha a lacuna). Conferir no PDF.
export default {
    id: 'crusade-sangramento',
    nome: 'Escore CRUSADE (risco de sangramento na SCASSST)',
    tipo: 'escore',
    especialidades: ['cardiologia', 'clinica_medica', 'emergencia'],
    finalidade: 'Somar o escore CRUSADE de risco de sangramento maior durante a internação por síndrome coronariana aguda sem supradesnível do ST.',
    populacao: 'Adultos internados com angina instável ou infarto sem supradesnível do ST.',
    naoUsarSe: [
        'Não substitui a avaliação clínica do risco de sangramento. A diretriz cita que o escore foi derivado em coortes com acesso femoral predominante.',
    ],
    campos: [
        { id: 'hct', rotulo: 'Hematócrito basal', tipo: 'numero', unidade: '%', min: 5, max: 70, passo: 0.1, dica: '< 31 = 9; 31 a 33,9 = 7; 34 a 36,9 = 3; 37 a 39,9 = 2; 40 ou mais = 0.',
            regras: [{ cmp: '<', valor: 31, pontos: 9 }, { cmp: '<', valor: 34, pontos: 7 }, { cmp: '<', valor: 37, pontos: 3 }, { cmp: '<', valor: 40, pontos: 2 }, { cmp: '>=', valor: 40, pontos: 0 }] },
        { id: 'cl', rotulo: 'Clearance de creatinina', tipo: 'numero', unidade: 'mL/min', min: 0, max: 300, passo: 1, dica: '< 16 = 39; 16 a 30 = 35; 31 a 60 = 28; 61 a 90 = 17; 91 a 120 = 7; acima de 120 = 0.',
            regras: [{ cmp: '<', valor: 16, pontos: 39 }, { cmp: '<', valor: 31, pontos: 35 }, { cmp: '<', valor: 61, pontos: 28 }, { cmp: '<', valor: 91, pontos: 17 }, { cmp: '<=', valor: 120, pontos: 7 }, { cmp: '>', valor: 120, pontos: 0 }] },
        { id: 'fc', rotulo: 'Frequência cardíaca', tipo: 'numero', unidade: 'bpm', min: 20, max: 250, passo: 1, dica: 'Até 70 = 0; 71 a 80 = 1; 81 a 90 = 3; 91 a 100 = 6; 101 a 110 = 8; 111 a 120 = 10; acima de 120 = 11.',
            regras: [{ cmp: '<=', valor: 70, pontos: 0 }, { cmp: '<=', valor: 80, pontos: 1 }, { cmp: '<=', valor: 90, pontos: 3 }, { cmp: '<=', valor: 100, pontos: 6 }, { cmp: '<=', valor: 110, pontos: 8 }, { cmp: '<=', valor: 120, pontos: 10 }, { cmp: '>', valor: 120, pontos: 11 }] },
        { id: 'sexo', rotulo: 'Sexo ao nascimento', tipo: 'escolha', doPaciente: 'sexo', dica: 'Sexo feminino soma 8 pontos.', opcoes: [{ valor: 'M', rotulo: 'Masculino', pontos: 0 }, { valor: 'F', rotulo: 'Feminino', pontos: 8 }] },
        { id: 'ic', rotulo: 'Sinais de insuficiência cardíaca na apresentação', tipo: 'sim_nao', pontos: 7 },
        { id: 'vasc', rotulo: 'Doença vascular prévia', tipo: 'sim_nao', pontos: 6 },
        { id: 'dm', rotulo: 'Diabetes mellitus', tipo: 'sim_nao', pontos: 6 },
        { id: 'pas', rotulo: 'Pressão arterial sistólica', tipo: 'numero', unidade: 'mmHg', min: 40, max: 300, passo: 1, dica: 'Até 90 = 10; 91 a 100 = 8; 101 a 120 = 5; 121 a 180 = 1; 181 a 200 = 3; acima de 200 = 5.',
            regras: [{ cmp: '<=', valor: 90, pontos: 10 }, { cmp: '<=', valor: 100, pontos: 8 }, { cmp: '<=', valor: 120, pontos: 5 }, { cmp: '<=', valor: 180, pontos: 1 }, { cmp: '<=', valor: 200, pontos: 3 }, { cmp: '>', valor: 200, pontos: 5 }] },
    ],
    pontuacaoMaxima: 96,
    faixas: [
        { de: 0, rotulo: 'Soma do escore CRUSADE', interpretacao: 'A diretriz traz a tabela de pontos, mas não os cortes de categoria de risco; compare com a tabela de risco do escore original e com o julgamento clínico.' },
    ],
    notas: ['Na diretriz, a idade não é item do escore: ela entra no cálculo do clearance de creatinina. Intervalos entre faixas (por exemplo, clearance 15 a 16) seguem a leitura descrita no código do escore; conferir no PDF.'],
    cid10Sugeridos: ['I20.0', 'I21.4'],
    fontes: [
        { citacao: 'Sociedade Brasileira de Cardiologia. Diretrizes sobre Angina Instável e Infarto Agudo do Miocárdio sem Supradesnível do Segmento ST, 2021. Arq Bras Cardiol 2021;117(1):181-264, seção 5.3.2 e Tabela 1.6.', link: 'https://doi.org/10.36660/abc.20210180' },
    ],
    versao: '1', atualizadoEm: '2026-12-21',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Pontos publicados na diretriz; rótulos e textos escritos com palavras próprias.',
    status: 'a_conferir',
    casosTeste: [
        { valores: { hct: '42', cl: '130', fc: '60', sexo: 'M', pas: '150' }, total: 1 },
        { valores: { hct: '30', cl: '14', fc: '125', sexo: 'F', ic: true, vasc: true, dm: true, pas: '85' }, total: 9 + 39 + 11 + 8 + 7 + 6 + 6 + 10 },
        { valores: { hct: '35', cl: '45', fc: '85', sexo: 'F', pas: '110' }, total: 3 + 28 + 3 + 8 + 5 },
        { valores: { hct: '38', cl: '95', fc: '105', sexo: 'M', dm: true, pas: '190' }, total: 2 + 7 + 8 + 6 + 3 },
    ],
};
