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

export const CALCULADORAS = [alvarado, curb65, ckdepi2021, gota, wellsTep, chadsVasc, qsofa, glasgow, imc, superficieCorporal, centorMcisaac, wellsTvp, ar2010, behcetIcbd, behcetIsg, les2019, ssc2013, sjogren2016, pmr2012, gca2022, takayasu2022, gpa2022, mpa2022, egpa2022, saf2023, ldlFriedewald, ldlSampson, naoHdl, homaIr, homaBeta, chumleaEstatura, chumleaPeso, rabitoPeso, rabitoAltura, chumleaPeso1988, prevent10a, pce2013, dmDiagnostico, findrisc, dm2Rastreamento, gestMetas, gestHba1c, dmMetas, hipoNiveis, dm1Dose, nphInicio, nphTitulacao, bolusCorrecao, nphGlargina];

export const ESPECIALIDADES = {
    urgencia: 'Urgência', cirurgia: 'Cirurgia', clinica_medica: 'Clínica médica', nefrologia: 'Nefrologia',
    reumatologia: 'Reumatologia', endocrinologia: 'Endocrinologia', cardiologia: 'Cardiologia', pediatria: 'Pediatria', neurologia: 'Neurologia', orl: 'Garganta e ouvido',
};

export const calculadoraPorId = (id) => CALCULADORAS.find(c => c.id === id) || null;
