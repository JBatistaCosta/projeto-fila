// Catálogo de calculadoras clínicas (módulo do médico). Uma calculadora por arquivo; ver docs/calculadoras-clinicas-plano.md.
import alvarado from './alvarado.js';
import curb65 from './curb65.js';
import ckdepi2021 from './ckdepi2021.js';

export const CALCULADORAS = [alvarado, curb65, ckdepi2021];

export const ESPECIALIDADES = {
    urgencia: 'Urgência', cirurgia: 'Cirurgia', clinica_medica: 'Clínica médica', nefrologia: 'Nefrologia',
    reumatologia: 'Reumatologia', cardiologia: 'Cardiologia', pediatria: 'Pediatria', neurologia: 'Neurologia', orl: 'Garganta e ouvido',
};

export const calculadoraPorId = (id) => CALCULADORAS.find(c => c.id === id) || null;
