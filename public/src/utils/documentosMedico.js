// Tipos de documento do médico sem unidade que usam o editor do atestado (CertificateModal, soloMode).
// Cada tipo traz o TÍTULO impresso e um texto inicial com as variáveis @{...} e lacunas "____" para o médico preencher.
// Só estrutura: nada de conteúdo clínico pronto. Sem Firebase aqui, para ter teste (documentosMedico.test.mjs).

export const TITULO_ATESTADO = 'ATESTADO MÉDICO';

/** Tipos extras do menu "Tipo de Documento" (Atestado, Declaração, Laudo e Relatório já existem no menu). */
export const TIPOS_EXTRAS = [
    { titulo: 'DECLARAÇÃO DE COMPARECIMENTO', rotulo: 'Declaração de comparecimento' },
    { titulo: 'ENCAMINHAMENTO MÉDICO', rotulo: 'Encaminhamento' },
];

const TEXTOS = {
    'DECLARAÇÃO MÉDICA': 'DECLARO, PARA OS DEVIDOS FINS, QUE @{Nome do paciente}, CPF @{CPF}, ____________________________________.',
    'DECLARAÇÃO DE COMPARECIMENTO': 'DECLARO, PARA OS DEVIDOS FINS, QUE @{Nome do paciente}, CPF @{CPF}, COMPARECEU A ATENDIMENTO MÉDICO NO DIA @{Dia de início do afastamento}, NO PERÍODO DAS ____ ÀS ____ HORAS.',
    'ENCAMINHAMENTO MÉDICO': 'ENCAMINHO @{Nome do paciente} (@{Idade}) PARA AVALIAÇÃO E CONDUTA EM ____________________ (ESPECIALIDADE OU SERVIÇO), PELO MOTIVO: ____________________.\n\nHIPÓTESE DIAGNÓSTICA / CID-10: @{CID10}\n\nRESUMO CLÍNICO: ____________________________________.',
    'LAUDO MÉDICO': 'LAUDO MÉDICO DE @{Nome do paciente} (@{Idade}), CPF @{CPF}.\n\nHISTÓRIA / EXAME: ____________________________________.\n\nCONCLUSÃO: ____________________________________.',
    'RELATÓRIO MÉDICO': 'RELATÓRIO MÉDICO DE @{Nome do paciente} (@{Idade}), CPF @{CPF}.\n\nRELATO: ____________________________________.\n\nCONDUTA: ____________________________________.',
};

const norm = (t) => String(t ?? '').trim().toUpperCase();

/** Texto inicial do tipo (pelo título). null = é atestado (ou título livre): vale o texto padrão do atestado. */
export function textoInicialDoTipo(titulo) {
    return TEXTOS[norm(titulo)] ?? null;
}

/** O título é de um tipo que tem texto inicial próprio? */
export const temTextoProprio = (titulo) => norm(titulo) in TEXTOS;
