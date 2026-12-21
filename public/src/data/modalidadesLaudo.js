// `rotulo` = texto da sub-aba; `nome` = título completo; `sigla` = como o médico costuma chamar (aparece na dica e nas listas).
// Categorias de laudo da aba "Laudos de exames" (sub-abas). Acrescentar uma categoria = uma linha aqui.
// `us` tem modelos prontos (a conferir); as demais começam só com "Meus modelos" do médico, até haver fonte lida para modelos prontos.
export const MODALIDADES_LAUDO = [
    { id: 'us', semAlteracoes: 'Exame ultrassonográfico sem alterações significativas nas estruturas avaliadas.', sigla: 'US', rotulo: 'Ultrassonografia', nome: 'Ultrassonografia', plural: 'ultrassonografia' },
    { id: 'tc', semAlteracoes: 'Exame tomográfico sem alterações significativas nas estruturas avaliadas.', sigla: 'TC', rotulo: 'Tomografia', nome: 'Tomografia computadorizada', plural: 'tomografia computadorizada' },
    { id: 'rnm', semAlteracoes: 'Exame de ressonância magnética sem alterações significativas nas estruturas avaliadas.', sigla: 'RNM', rotulo: 'Ressonância', nome: 'Ressonância magnética', plural: 'ressonância magnética' },
    { id: 'rx', semAlteracoes: 'Exame radiográfico sem alterações significativas nas estruturas avaliadas.', sigla: 'RX', rotulo: 'Radiografia', nome: 'Radiografia', plural: 'radiografia' },
    { id: 'ecg', semAlteracoes: 'Exame eletrocardiográfico sem alterações significativas.', sigla: 'ECG', rotulo: 'Eletrocardiograma', nome: 'Eletrocardiograma', plural: 'eletrocardiograma' },
    { id: 'eco', sigla: 'Eco', rotulo: 'Ecocardiograma', nome: 'Ecocardiograma', plural: 'ecocardiograma' },
    { id: 'outros', sigla: 'Outros', rotulo: 'Outros exames', nome: 'Outros exames', plural: 'outros exames' },
];
export const MODALIDADE_PADRAO = 'us';
export const modalidadeValida = (id) => MODALIDADES_LAUDO.some((m) => m.id === id);
/** Modalidade de um modelo ou laudo gravado (registros antigos não têm o campo: eram todos US). */
export const modalidadeDe = (x) => (modalidadeValida(x?.modalidade) ? x.modalidade : MODALIDADE_PADRAO);
export const acharModalidade = (id) => MODALIDADES_LAUDO.find((m) => m.id === id) || MODALIDADES_LAUDO[0];

// Especialidade: filtro dentro de cada categoria (o MÉTODO continua sendo a sub-aba). Cada modelo tem uma; modelos prontos recebem a padrão abaixo.
export const ESPECIALIDADES_LAUDO = [
    { id: 'radiologia', nome: 'Radiologia e diagnóstico por imagem' },
    { id: 'gineco_obst', nome: 'Ginecologia e obstetrícia' },
    { id: 'mastologia', nome: 'Mastologia' },
    { id: 'urologia', nome: 'Urologia' },
    { id: 'vascular', nome: 'Angiologia e cirurgia vascular' },
    { id: 'cabeca_pescoco', nome: 'Endocrinologia e cabeça e pescoço' },
    { id: 'pediatria', nome: 'Pediatria e neonatologia' },
    { id: 'ortopedia', nome: 'Ortopedia e reumatologia' },
    { id: 'cardiologia', nome: 'Cardiologia' },
    { id: 'gastro', nome: 'Gastroenterologia e endoscopia' },
    { id: 'pneumo', nome: 'Pneumologia e sono' },
    { id: 'neuro', nome: 'Neurologia' },
    { id: 'oftalmo_orl', nome: 'Oftalmologia e otorrinolaringologia' },
    { id: 'patologia', nome: 'Patologia' },
    { id: 'outra', nome: 'Outra especialidade' },
];
const ESPECIALIDADE_PADRAO = {
    'rx-ombro': 'ortopedia', 'rx-cotovelo': 'ortopedia', 'rx-punho-mao': 'ortopedia', 'rx-bacia-quadris': 'ortopedia', 'rx-joelho': 'ortopedia', 'rx-tornozelo-pe': 'ortopedia', 'rx-coluna-cervical': 'ortopedia', 'rx-coluna-toracica': 'ortopedia', 'rx-coluna-lombar': 'ortopedia',
    'abdome-total': 'radiologia', 'abdome-superior': 'radiologia', 'fossa-iliaca-direita': 'radiologia', 'parede-abdominal': 'radiologia', inguinal: 'radiologia', 'partes-moles': 'radiologia', 'torax-pleura': 'radiologia',
    'vias-urinarias': 'urologia', 'pelve-masculina': 'urologia', 'bolsa-escrotal': 'urologia',
    'pelve-feminina': 'gineco_obst', 'transvaginal-seriada': 'gineco_obst', 'obstetrico-1-trimestre': 'gineco_obst', 'obstetrico-2-3-trimestre': 'gineco_obst', 'doppler-obstetrico': 'gineco_obst', 'obstetrico-morfologico': 'gineco_obst',
    mamas: 'mastologia', tireoide: 'cabeca_pescoco', cervical: 'cabeca_pescoco',
    'doppler-venoso-mi': 'vascular', 'doppler-carotidas': 'vascular', 'doppler-arterial-mi': 'vascular',
    'us-ombro': 'ortopedia', 'us-cotovelo': 'ortopedia', 'us-punho-mao': 'ortopedia', 'us-quadril': 'ortopedia', 'us-joelho': 'ortopedia', 'us-tornozelo-pe': 'ortopedia', atm: 'cabeca_pescoco',
    penis: 'urologia', fast: 'radiologia', 'elastografia-hepatica': 'radiologia', diu: 'gineco_obst', translabial: 'gineco_obst', 'doppler-renal': 'vascular', 'ecg-repouso': 'cardiologia', 'eco-transtoracico': 'cardiologia', 'doppler-porta': 'vascular',
    transfontanela: 'pediatria', 'quadril-lactente': 'pediatria', musculoesqueletico: 'ortopedia',
};
export const especialidadeValida = (id) => ESPECIALIDADES_LAUDO.some((e) => e.id === id);
/** Especialidade de um modelo: a escolhida pelo médico, ou a padrão do modelo pronto, ou "Outra". */
export const especialidadeDe = (m) => (especialidadeValida(m?.especialidade) ? m.especialidade : (ESPECIALIDADE_PADRAO[m?.baseId] || ESPECIALIDADE_PADRAO[m?.id] || 'outra'));
export const nomeEspecialidade = (id) => (ESPECIALIDADES_LAUDO.find((e) => e.id === id) || ESPECIALIDADES_LAUDO[ESPECIALIDADES_LAUDO.length - 1]).nome;
