// Modelos de exemplo da aba Documentos › Meus modelos. SÓ ADMINISTRATIVOS: nenhum texto clínico, valor de referência ou conduta.
// O médico copia para a própria lista e edita à vontade. Formato = o de `normalizarModelo` (utils/modelosDocumento.js).
// Conteúdo e redação são decisão do João ("a conferir"): o texto é um ponto de partida, não padrão oficial.

export const MODELOS_INICIAIS = [
    {
        nome: 'Declaração de comparecimento',
        titulo: 'DECLARAÇÃO DE COMPARECIMENTO',
        campos: [
            { rotulo: 'Data', tipo: 'data' },
            { rotulo: 'Horário de chegada', tipo: 'texto' },
            { rotulo: 'Horário de saída', tipo: 'texto' },
        ],
        corpo: 'Declaro, para os devidos fins, que @{Nome do paciente}, CPF @{CPF}, compareceu a atendimento médico em {{data}}, no período das {{horario_de_chegada}} às {{horario_de_saida}}.',
    },
    {
        nome: 'Declaração de acompanhante',
        titulo: 'DECLARAÇÃO DE ACOMPANHANTE',
        campos: [
            { rotulo: 'Nome do acompanhante', tipo: 'texto' },
            { rotulo: 'Parentesco ou vínculo', tipo: 'texto' },
            { rotulo: 'Data', tipo: 'data' },
        ],
        corpo: 'Declaro, para os devidos fins, que {{nome_do_acompanhante}} ({{parentesco_ou_vinculo}}) acompanhou @{Nome do paciente} em atendimento médico em {{data}}.',
    },
    {
        nome: 'Recebimento de documentos',
        titulo: 'DECLARAÇÃO DE RECEBIMENTO DE DOCUMENTOS',
        campos: [
            { rotulo: 'Documentos entregues', tipo: 'longo' },
            { rotulo: 'Data', tipo: 'data' },
        ],
        corpo: 'Declaro que @{Nome do paciente}, CPF @{CPF}, recebeu em {{data}} os seguintes documentos:\n\n{{documentos_entregues}}',
    },
    {
        nome: 'Orientações ao paciente (texto livre)',
        titulo: 'ORIENTAÇÕES',
        campos: [{ rotulo: 'Orientações', tipo: 'longo' }],
        corpo: 'Paciente: @{Nome do paciente} (@{Idade})\nData: @{Data de hoje}\n\n{{orientacoes}}',
    },
];
