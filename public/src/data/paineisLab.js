// Painéis de exames (conjuntos para lançar de uma vez) do módulo Resultados. Só a LISTA de exames: sem referência e sem conduta.
// Tudo "a conferir": a lista de cada painel de especialidade é proposta pela thread e revisada pelo João. Docs: docs/resultados-laboratoriais-plano.md.
export const STATUS_PAINEIS = 'a_conferir';

const P = (id, nome, grupo, exames) => ({ id, nome, grupo, exames: exames.split(' ') });

export const PAINEIS = [
    // Básicos
    P('hemograma', 'Hemograma completo', 'Básicos', 'hb ht hm vcm hcm chcm rdw leuco bast seg eos baso linf mono plaq'),
    P('glicemia-hba1c', 'Glicemia e HbA1c', 'Básicos', 'glicemia hba1c'),
    P('lipidico', 'Perfil lipídico', 'Básicos', 'col-total hdl ldl nao-hdl tg'),
    P('renal-eletrolitos', 'Função renal e eletrólitos', 'Básicos', 'ureia creatinina tfg na k cl ca mg fosforo'),
    P('hepatico', 'Função hepática', 'Básicos', 'tgo tgp fa ggt bt bd bi albumina inr'),
    P('tireoide', 'Tireoide', 'Básicos', 'tsh t4l'),
    P('urina', 'Urina tipo 1 (EAS)', 'Básicos', 'urina-aspecto urina-cor urina-densidade urina-ph urina-proteina urina-glicose urina-cetonas urina-bilirrubina urina-urobilinogenio urina-sangue urina-nitrito urina-leuco urina-hemacias urina-celulas urina-cilindros urina-cristais urina-bacterias urina-muco'),
    P('vitaminas-ferro', 'Vitaminas e ferro', 'Básicos', 'ferro ferritina sat-transf b12 folato vitd'),
    P('gasometria', 'Gasometria', 'Básicos', 'ph pco2 po2 hco3 be sato2 pf lactato'),
    // Especialidades
    P('reumato', 'Reumatologia: inflamação e autoimunidade', 'Reumatologia', 'hb leuco plaq vhs pcr creatinina acido-urico fan fr anti-ccp c3 c4 anti-dna urina-proteina'),
    P('ped', 'Pediatria: rotina', 'Pediatria', 'hb ht leuco plaq pcr vhs na k ureia creatinina glicemia bt bd bi ferritina'),
    P('cardio', 'Cardiologia: dor torácica e insuficiência cardíaca', 'Cardiologia', 'troponina ck-mb bnp nt-probnp creatinina na k mg glicemia inr ttpa ddimero'),
    P('cardio-risco', 'Cardiologia: risco cardiovascular', 'Cardiologia', 'col-total hdl ldl nao-hdl tg glicemia hba1c creatinina tfg rac acido-urico'),
    P('endocrino', 'Endocrinologia: diabetes e metabolismo', 'Endocrinologia', 'glicemia hba1c insulina col-total hdl ldl tg creatinina tfg rac tsh t4l'),
    P('endocrino-osseo', 'Endocrinologia: cálcio e osso', 'Endocrinologia', 'ca cai fosforo pth vitd creatinina'),
    P('pneumo', 'Pneumologia: infecção e gasometria', 'Pneumologia', 'hb leuco eos plaq pcr procalcitonina ph pco2 po2 hco3 be sato2 pf lactato ddimero ige'),
    P('gastro-figado', 'Gastroenterologia: fígado e vias biliares', 'Gastroenterologia', 'tgo tgp fa ggt bt bd bi albumina inr plaq hbsag anti-hcv'),
    P('gastro-pancreas', 'Gastroenterologia: pâncreas', 'Gastroenterologia', 'amilase lipase tgo tgp fa ggt bt tg ca pcr leuco'),
    P('gastro-intestino', 'Gastroenterologia: intestino e absorção', 'Gastroenterologia', 'hb ferritina b12 folato albumina pcr vhs iga antitg-iga calprotectina'),
    P('obstetricia', 'Obstetrícia: pré-natal, 1º trimestre', 'Obstetrícia', 'tipagem coombs-ind hb ht leuco plaq glicemia vdrl hiv hbsag anti-hcv toxo-igg toxo-igm rubeola-igg rubeola-igm eas urocultura'),
    P('obstetricia-risco', 'Obstetrícia: pré-eclâmpsia', 'Obstetrícia', 'hb plaq creatinina acido-urico tgo tgp ldh proteinuria-24h'),
];

const POR_ID = new Map(PAINEIS.map((p) => [p.id, p]));
export const acharPainel = (id) => POR_ID.get(id) || null;
