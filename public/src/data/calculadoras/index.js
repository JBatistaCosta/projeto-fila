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

export const CALCULADORAS = [alvarado, curb65, ckdepi2021, gota, wellsTep, chadsVasc, qsofa, glasgow, imc, superficieCorporal, centorMcisaac, wellsTvp, ar2010, behcetIcbd, behcetIsg, les2019];

export const ESPECIALIDADES = {
    urgencia: 'Urgência', cirurgia: 'Cirurgia', clinica_medica: 'Clínica médica', nefrologia: 'Nefrologia',
    reumatologia: 'Reumatologia', cardiologia: 'Cardiologia', pediatria: 'Pediatria', neurologia: 'Neurologia', orl: 'Garganta e ouvido',
};

export const calculadoraPorId = (id) => CALCULADORAS.find(c => c.id === id) || null;
