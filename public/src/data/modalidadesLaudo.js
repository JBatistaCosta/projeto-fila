// Categorias de laudo da aba "Laudos de exames" (sub-abas). Acrescentar uma categoria = uma linha aqui.
// `us` tem modelos prontos (a conferir); as demais começam só com "Meus modelos" do médico, até haver fonte lida para modelos prontos.
export const MODALIDADES_LAUDO = [
    { id: 'us', sigla: 'US', nome: 'Ultrassonografia', plural: 'ultrassonografia' },
    { id: 'tc', sigla: 'TC', nome: 'Tomografia computadorizada', plural: 'tomografia computadorizada' },
    { id: 'rnm', sigla: 'RNM', nome: 'Ressonância magnética', plural: 'ressonância magnética' },
    { id: 'rx', sigla: 'RX', nome: 'Radiografia', plural: 'radiografia' },
    { id: 'ecg', sigla: 'ECG', nome: 'Eletrocardiograma', plural: 'eletrocardiograma' },
    { id: 'eco', sigla: 'Eco', nome: 'Ecocardiograma', plural: 'ecocardiograma' },
    { id: 'outros', sigla: 'Outros', nome: 'Outros exames', plural: 'outros exames' },
];
export const MODALIDADE_PADRAO = 'us';
export const modalidadeValida = (id) => MODALIDADES_LAUDO.some((m) => m.id === id);
/** Modalidade de um modelo ou laudo gravado (registros antigos não têm o campo: eram todos US). */
export const modalidadeDe = (x) => (modalidadeValida(x?.modalidade) ? x.modalidade : MODALIDADE_PADRAO);
export const acharModalidade = (id) => MODALIDADES_LAUDO.find((m) => m.id === id) || MODALIDADES_LAUDO[0];
