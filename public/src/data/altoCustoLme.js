// Lista de princípios ativos de medicamentos do Componente Especializado (CEAF / "alto custo" SUS, exigem LME).
// Fonte: SES-SP, "Relação estadual de medicamentos do CEAF - Consulta por medicamento", copiada à mão pelo João em 2026-11-25.
// STATUS: a conferir. É a lista ESTADUAL de SP; o Ministério (gov.br/saude/.../ceaf) é a fonte nacional.
// Para atualizar: editar a lista abaixo e rodar `node --test public/src/utils/altoCusto.test.mjs`.
// `grupo`: itens que são classes (não dá para casar com um ativo só); ficam listados, sem selo automático até o João escolher os ativos.
// `descontinuado`: aparece na lista da SES-SP como descontinuado; sem selo.

export const ALTO_CUSTO_FONTE = {
    nome: 'SES-SP, Relação estadual de medicamentos do CEAF',
    url: 'https://saude.sp.gov.br/ses/perfil/gestor/assistencia-farmaceutica/medicamentos-dos-componentes-da-assistencia-farmaceutica/links-do-componente-especializado-da-assistencia-farmaceutica/relacao-estadual-de-medicamentos-do-componente-especializado-da-assistencia-farmaceutica/consulta-por-medicamento',
    data: '2026-11-25',
    status: 'a_conferir',
};

export const ALTO_CUSTO_LME = [
    'abatacepte', 'acetazolamida', 'ácido nicotínico', 'ácido ursodesoxicólico', 'ácido zoledrônico', 'acitretina',
    'adalimumabe', 'alentuzumabe', 'alfagalsidase', 'alfataliglicerase', 'alfaglicosidase', 'alfadornase',
    'alfaelosulfase', 'alfaepoetina', 'alfainterferona 2b', 'alfavelaglicerase', 'alfavestronidase', 'amantadina',
    'ambrisentana', 'atorvastatina', 'azatioprina',
    'baricitinibe', 'beclometasona + formoterol + glicopirrônio', 'benralizumabe', 'betainterferona', 'bezafibrato',
    'bimatoprosta', 'biotina', 'bosentana', 'brimonidina', 'brinzolamida', 'budesonida', 'burosumabe',
    'cabergolina', 'calcipotriol', 'calcitonina', 'calcitriol', 'certolizumabe pegol', 'ciclofosfamida', 'ciclosporina',
    'cinacalcete', 'ciprofibrato', 'ciproterona', 'cladribina', 'clobazam', 'clobetasol', 'clopidogrel', 'cloroquina',
    'clozapina', 'codeína',
    'danazol', 'dapagliflozina', 'deferasirox', 'deferiprona', 'desferroxamina', 'desmopressina', 'donepezila', 'dorzolamida',
    'eculizumabe', 'eltrombopague olamina', 'enoxaparina sódica', 'entacapona', 'etanercepte', 'etossuximida', 'everolimo',
    'fenofibrato', 'fenoterol', 'filgrastim', 'fingolimode', 'fludrocortisona', 'formoterol', 'formoterol + budesonida',
    'fumarato de dimetila', 'furoato de fluticasona + brometo de umeclidínio + trifenato de vilanterol', 'furoato de mometasona',
    'gabapentina', 'galantamina', 'galsulfase', 'genfibrozila', 'glatiramer', 'golimumabe', 'gosserrelina',
    'hidroxicloroquina', 'hidroxiuréia',
    'idursulfase alfa', 'iloprosta', 'imiglucerase', 'imunoglobulina humana', 'infliximabe', 'isotretinoína',
    'ivacaftor', 'ivacaftor + elexacaftor + tezacaftor',
    'lamotrigina', 'lanreotida', 'laronidase', 'latanoprosta', 'leflunomida', 'leuprorrelina', 'levetiracetam',
    'memantina', 'mesalazina', 'mepolizumabe', 'metadona', 'metilprednisolona', 'metotrexato', 'micofenolato de mofetila',
    'micofenolato de sódio', 'miglustate', 'morfina',
    'naproxeno', 'natalizumabe', 'nusinersena',
    'octreotida', 'olanzapina', 'omalizumabe',
    'pamidronato', 'pancreatina', 'paricalcitol', 'penicilamina', 'pilocarpina', 'piridostigmina', 'pramipexol', 'pravastatina', 'primidona',
    'quetiapina',
    'raloxifeno', 'rasagilina', 'risanquizumabe', 'riluzol', 'risdiplam', 'risedronato', 'risperidona', 'rituximabe',
    'rivastigmina', 'romiplostim', 'romosozumabe',
    'sacarato de hidróxido férrico', 'sacubitril + valsartana', 'sapropterina', 'secuquinumabe', 'selexipague', 'sevelamer',
    'sildenafila', 'sirolimo', 'somatropina', 'sulfassalazina',
    'tafamidis', 'tacrolimo', 'teriflunomida', 'timolol', 'tiotrópio + olodaterol', 'tobramicina', 'tocilizumabe', 'tofacitinibe',
    'topiramato', 'toxina botulínica tipo a', 'travoprosta', 'trientina', 'triexifenidil', 'triptorrelina',
    'umeclidínio + vilanterol', 'upadacitinibe', 'ustequinumabe',
    'vedolizumabe', 'vigabatrina',
    'ziprasidona',
];

export const ALTO_CUSTO_GRUPOS = [
    'Insulina Análoga de Ação Prolongada',
    'Insulina Análoga de Ação Rápida',
    'Complemento alimentar para paciente fenilcetonúrico (fórmula de aminoácidos isenta de fenilalanina)',
];

export const ALTO_CUSTO_DESCONTINUADOS = ['selegilina'];
