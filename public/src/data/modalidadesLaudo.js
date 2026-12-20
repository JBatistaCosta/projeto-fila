// `rotulo` = texto da sub-aba; `nome` = título completo; `sigla` = como o médico costuma chamar (aparece na dica e nas listas).
// Categorias de laudo da aba "Laudos de exames" (sub-abas). Acrescentar uma categoria = uma linha aqui.
// `us` tem modelos prontos (a conferir); as demais começam só com "Meus modelos" do médico, até haver fonte lida para modelos prontos.
export const MODALIDADES_LAUDO = [
    { id: 'us', sigla: 'US', rotulo: 'Ultrassonografia', nome: 'Ultrassonografia', plural: 'ultrassonografia' },
    { id: 'tc', sigla: 'TC', rotulo: 'Tomografia', nome: 'Tomografia computadorizada', plural: 'tomografia computadorizada' },
    { id: 'rnm', sigla: 'RNM', rotulo: 'Ressonância', nome: 'Ressonância magnética', plural: 'ressonância magnética' },
    { id: 'rx', sigla: 'RX', rotulo: 'Radiografia', nome: 'Radiografia', plural: 'radiografia' },
    { id: 'ecg', sigla: 'ECG', rotulo: 'Eletrocardiograma', nome: 'Eletrocardiograma', plural: 'eletrocardiograma' },
    { id: 'eco', sigla: 'Eco', rotulo: 'Ecocardiograma', nome: 'Ecocardiograma', plural: 'ecocardiograma' },
    { id: 'outros', sigla: 'Outros', rotulo: 'Outros exames', nome: 'Outros exames', plural: 'outros exames' },
];
export const MODALIDADE_PADRAO = 'us';
export const modalidadeValida = (id) => MODALIDADES_LAUDO.some((m) => m.id === id);
/** Modalidade de um modelo ou laudo gravado (registros antigos não têm o campo: eram todos US). */
export const modalidadeDe = (x) => (modalidadeValida(x?.modalidade) ? x.modalidade : MODALIDADE_PADRAO);
export const acharModalidade = (id) => MODALIDADES_LAUDO.find((m) => m.id === id) || MODALIDADES_LAUDO[0];
