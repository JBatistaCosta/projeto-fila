// Catálogo de calculadoras clínicas (módulo do médico). Uma calculadora por arquivo; ver docs/calculadoras-clinicas-plano.md.
import alvarado from './alvarado.js';
import curb65 from './curb65.js';
import ckdepi2021 from './ckdepi2021.js';
import gota from './gota.js';
import wellsTep from './wells-tep.js';
import chadsVasc from './chads-vasc.js';
import qsofa from './qsofa.js';
import glasgow from './glasgow.js';
import imc from './imc.js';
import superficieCorporal from './superficie-corporal.js';
import centorMcisaac from './centor-mcisaac.js';
import wellsTvp from './wells-tvp.js';
import ar2010 from './ar-2010.js';
import behcetIcbd from './behcet-icbd.js';
import behcetIsg from './behcet-isg.js';
import les2019 from './les-2019.js';
import ssc2013 from './ssc-2013.js';
import sjogren2016 from './sjogren-2016.js';
import pmr2012 from './pmr-2012.js';
import gca2022 from './gca-2022.js';
import takayasu2022 from './takayasu-2022.js';
import gpa2022 from './gpa-2022.js';
import mpa2022 from './mpa-2022.js';
import egpa2022 from './egpa-2022.js';
import saf2023 from './saf-2023.js';
import slicc2012 from './slicc-2012.js';
import caspar2006 from './caspar-2006.js';
import asasAxial2009 from './asas-axial-2009.js';
import asasPeriferica2011 from './asas-periferica-2011.js';
import ldlFriedewald from './ldl-friedewald.js';
import ldlSampson from './ldl-sampson.js';
import naoHdl from './nao-hdl.js';
import homaIr from './homa-ir.js';
import homaBeta from './homa-beta.js';
import chumleaEstatura from './chumlea-estatura.js';
import chumleaPeso from './chumlea-peso.js';
import rabitoPeso from './rabito-peso.js';
import rabitoAltura from './rabito-altura.js';
import chumleaPeso1988 from './chumlea-peso-1988.js';
import prevent10a from './prevent-10a.js';
import pce2013 from './pce-2013.js';
import dmDiagnostico from './dm-diagnostico-sbd.js';
import findrisc from './findrisc.js';
import dm2Rastreamento from './dm2-rastreamento-sbd.js';
import gestMetas from './gestacao-metas-glicemicas-sbd.js';
import gestHba1c from './gestacao-hba1c-preconcepcional-sbd.js';
import dmMetas from './dm-metas-controle-sbd.js';
import hipoNiveis from './hipoglicemia-niveis-sbd.js';
import dm1Dose from './dm1-dose-insulina-sbd.js';
import nphInicio from './dm2-nph-inicio-sbd.js';
import nphTitulacao from './dm2-nph-titulacao-sbd.js';
import bolusCorrecao from './insulina-bolus-correcao-sbd.js';
import nphGlargina from './nph-glargina-sbd.js';
import igDpp from './idade-gestacional-dpp.js';
import framingham2008 from './framingham-2008.js';
import apgar from './apgar.js';
import silverman from './silverman-andersen.js';
import pram from './pram.js';
import downes from './downes.js';
import pewsRio from './pews-rio.js';
import emergParada from './emerg-parada.js';
import emergIntubacao from './emerg-intubacao.js';
import emergOutras from './emerg-outras.js';
import emergClinicas from './emerg-clinicas.js';
import emergCartao from './emerg-cartao.js';
import deficitFerro from './deficit-ferro-ganzoni.js';
import igg42019 from './igg4-2019.js';
import ottawaTornozeloPe from './ottawa-tornozelo-pe.js';
import ottawaJoelho from './ottawa-joelho.js';
import mirels1989 from './mirels-1989.js';
import gustiloAnderson from './gustilo-anderson.js';
import beighton from './beighton.js';
import timiScassst from './timi-scassst.js';
import crusade from './crusade-sangramento.js';
import cppd2023 from './cppd-2023.js';
import miopatias2017 from './miopatias-2017.js';
import reposSodio from './repos-sodio.js';
import reposAguaLivre from './repos-agua-livre.js';
import reposPotassio from './repos-potassio.js';
import reposMagnesio from './repos-magnesio.js';
import infusaoMlH from './infusao-ml-h.js';
import infusaoDose from './infusao-dose.js';
import pewsBrighton from './pews-brighton.js';
import westley from './westley-crupe.js';
import glasgowPed from './glasgow-pediatrico.js';
import idadeCorrigida from './idade-corrigida-prematuro.js';
import hollidaySegar from './holliday-segar.js';
import capurro from './capurro-somatico.js';
import newBallard from './new-ballard.js';
import crescimentoOms from './crescimento-oms.js';

const TODAS = [alvarado, curb65, ckdepi2021, gota, wellsTep, chadsVasc, qsofa, glasgow, imc, superficieCorporal, centorMcisaac, wellsTvp, ar2010, behcetIcbd, behcetIsg, les2019, ssc2013, sjogren2016, pmr2012, gca2022, takayasu2022, gpa2022, mpa2022, egpa2022, saf2023, slicc2012, caspar2006, asasAxial2009, asasPeriferica2011, igg42019, cppd2023, miopatias2017, ldlFriedewald, ldlSampson, naoHdl, homaIr, homaBeta, chumleaEstatura, chumleaPeso, rabitoPeso, rabitoAltura, chumleaPeso1988, prevent10a, pce2013, dmDiagnostico, findrisc, dm2Rastreamento, gestMetas, gestHba1c, dmMetas, hipoNiveis, dm1Dose, nphInicio, nphTitulacao, bolusCorrecao, nphGlargina, igDpp, framingham2008, apgar, silverman, pram, downes, pewsBrighton, pewsRio, emergParada, emergIntubacao, emergOutras, emergClinicas, emergCartao, deficitFerro, reposSodio, reposAguaLivre, reposPotassio, reposMagnesio, infusaoMlH, infusaoDose, westley, glasgowPed, idadeCorrigida, hollidaySegar, capurro, newBallard, crescimentoOms, ottawaTornozeloPe, ottawaJoelho, mirels1989, gustiloAnderson, beighton, timiScassst, crusade];

export const ESPECIALIDADES = {
    urgencia: 'Urgência', cirurgia: 'Cirurgia', clinica_medica: 'Clínica médica', nefrologia: 'Nefrologia',
    reumatologia: 'Reumatologia', endocrinologia: 'Endocrinologia', cardiologia: 'Cardiologia', pediatria: 'Pediatria', neurologia: 'Neurologia', orl: 'Otorrinolaringologia', obstetricia: 'Obstetrícia', ortopedia: 'Ortopedia',
};

export const calculadoraPorId = (id) => CALCULADORAS.find(c => c.id === id) || null;

/** Tema (objetivo) de cada calculadora, para filtrar e agrupar na aba. */
export const TEMAS = {
    diagnostico: 'Diagnóstico e critérios de classificação',
    gravidade: 'Gravidade e triagem',
    risco: 'Risco e rastreamento',
    laboratorio: 'Cálculos laboratoriais',
    antropometria: 'Antropometria e nutrição',
    metas: 'Metas e classificação no seguimento',
    dose: 'Doses e ajustes (conduta)',
    datacao: 'Datação e prazos',
};
const TEMA_POR_ID = {
    alvarado: 'diagnostico', 'curb65': 'gravidade', ckdepi2021: 'laboratorio', gota: 'diagnostico', 'wells-tep': 'diagnostico', 'chads-vasc': 'risco', qsofa: 'gravidade', glasgow: 'gravidade',
    imc: 'antropometria', 'superficie-corporal': 'antropometria', 'centor-mcisaac': 'diagnostico', 'wells-tvp': 'diagnostico', 'ar-2010': 'diagnostico', 'behcet-icbd': 'diagnostico', 'behcet-isg': 'diagnostico',
    'les-2019': 'diagnostico', 'ssc-2013': 'diagnostico', 'sjogren-2016': 'diagnostico', 'pmr-2012': 'diagnostico', 'gca-2022': 'diagnostico', 'takayasu-2022': 'diagnostico', 'gpa-2022': 'diagnostico',
    'mpa-2022': 'diagnostico', 'egpa-2022': 'diagnostico', 'saf-2023': 'diagnostico', 'slicc-2012': 'diagnostico', 'igg4-2019': 'diagnostico', 'cppd-2023': 'diagnostico', 'miopatias-2017': 'diagnostico', 'caspar-2006': 'diagnostico', 'asas-axial-2009': 'diagnostico', 'asas-periferica-2011': 'diagnostico', 'ldl-friedewald': 'laboratorio', 'ldl-sampson': 'laboratorio', 'nao-hdl': 'laboratorio', 'homa-ir': 'laboratorio', 'homa-beta': 'laboratorio',
    'chumlea-estatura': 'antropometria', 'chumlea-peso': 'antropometria', 'rabito-peso': 'antropometria', 'rabito-altura': 'antropometria', 'chumlea-peso-1988': 'antropometria',
    'prevent-10a': 'risco', 'pce-2013': 'risco', 'dm-diagnostico-sbd': 'diagnostico', findrisc: 'risco', 'dm2-rastreamento-sbd': 'risco',
    'gestacao-metas-glicemicas-sbd': 'metas', 'gestacao-hba1c-preconcepcional-sbd': 'metas', 'dm-metas-controle-sbd': 'metas', 'hipoglicemia-niveis-sbd': 'metas',
    'dm1-dose-insulina-sbd': 'dose', 'dm2-nph-inicio-sbd': 'dose', 'dm2-nph-titulacao-sbd': 'dose', 'insulina-bolus-correcao-sbd': 'dose', 'nph-glargina-sbd': 'dose', 'idade-gestacional-dpp': 'datacao', 'framingham-2008': 'risco', 'apgar': 'gravidade', 'silverman-andersen': 'gravidade', 'westley-crupe': 'gravidade', pram: 'gravidade', downes: 'gravidade', 'pews-brighton': 'gravidade', 'pews-rio': 'gravidade', 'emerg-parada': 'dose', 'emerg-intubacao': 'dose', 'emerg-outras': 'dose', 'emerg-clinicas': 'dose', 'emerg-cartao': 'dose', 'deficit-ferro-ganzoni': 'dose', 'repos-sodio': 'dose', 'repos-agua-livre': 'dose', 'repos-potassio': 'dose', 'repos-magnesio': 'dose', 'infusao-ml-h': 'dose', 'infusao-dose': 'dose', 'glasgow-pediatrico': 'gravidade', 'idade-corrigida-prematuro': 'datacao', 'holliday-segar': 'dose', 'capurro-somatico': 'datacao', 'new-ballard': 'datacao', 'crescimento-oms': 'antropometria', 'ottawa-tornozelo-pe': 'diagnostico', 'ottawa-joelho': 'diagnostico', 'mirels-1989': 'risco', 'gustilo-anderson': 'gravidade', beighton: 'diagnostico', 'timi-scassst': 'risco', 'crusade-sangramento': 'risco',
};
export const CALCULADORAS = TODAS.map(c => ({ ...c, tema: TEMA_POR_ID[c.id] }));
