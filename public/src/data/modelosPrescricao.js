// public/src/data/modelosPrescricao.js
// Modelos de prescrição ESTRUTURADOS por medicação (PILOTO de 22 modelos, dezembro/2026).
// Cada modelo usa o mesmo formato da caixa de blocos (`posology`, ver utils/posology.js); o texto da receita é GERADO
// por `composePosology`, nunca digitado aqui. Tudo `status: 'a_conferir'`: só o João marca "revisado".
// Campos:
//   id         identificador estável ("ativo.publico.ordem")
//   ativo      slug do princípio ativo (mesmo de doseMaxima.js / active_catalog)
//   titulo     nome curto para o médico escolher ("Dor/febre, 6/6 h, 3 dias")
//   publico    'adulto' | 'pediatrico'
//   indicacao  para que serve este modelo (texto curto)
//   apresentacao  apresentação em que a dose faz sentido (a dose em comprimido/mL depende da concentração)
//   posology   dose, via, frequência, duração, momento, condição e observações (formato da caixa de blocos)
//   alerta     lembrete curto para o médico (opcional)
//   fonte      de onde vem; `trecho` fica null enquanto o trecho da bula não for copiado e conferido
// Para incluir/ajustar: edite aqui, rode `node --test public/src/utils/modelosPrescricao.test.mjs` e documente em docs/modelos-prescricao.md.

import { expandirLinhas } from '../utils/modelosLinhas.js';
import { LINHAS_ADULTO } from './modelosLinhasAdulto.js';
import { LINHAS_ADULTO_4 } from './modelosLinhasAdulto4.js';

const FONTE_PADRAO = 'Posologia usual da bula do medicamento de referência e do Formulário Terapêutico Nacional (RENAME); trecho ainda não copiado';

const adulto = (ativo, n, titulo, indicacao, apresentacao, posology, extra = {}) => ({
    id: `${ativo}.adulto.${n}`, ativo, titulo, publico: 'adulto', indicacao, apresentacao, posology,
    ...extra, fonte: FONTE_PADRAO, trecho: null, status: 'a_conferir',
});

const mlPorKg = (x, conc, max) => ({ qty: '${' + `piso(arredondar(min(${x}*peso, ${max})/${conc}*10, 6))/10` + '}', unit: 'mL', formula_meta: { template: 'ml_conc', params: { x: String(x), max: String(max), conc: String(conc) } } });

// Solução em GOTAS: dose em gotas inteiras (para baixo) pelo mg/gota escrito na bula; nunca se presume gotas/mL.
const gotasPorKg = (x, mgGota, max) => ({ qty: '${' + `piso(arredondar(min(${x}*peso, ${max})/${mgGota}, 6))` + '}', unit: 'gota', formula_meta: { template: 'gotas_conc', params: { x: String(x), max: String(max), mgGota: String(mgGota) } } });

const pediatrico = (ativo, n, titulo, indicacao, apresentacao, posology, extra = {}) => ({
    id: `${ativo}.pediatrico.${n}`, ativo, titulo, publico: 'pediatrico', indicacao, apresentacao, posology,
    fonte: FONTE_PADRAO, trecho: null, ...extra, status: 'a_conferir',
});

const oral = 'oral';
const cada = (h) => ({ kind: 'interval', value: String(h) });
const dias = (n) => ({ value: String(n), unit: 'dias' });
const continuo = { value: '', unit: 'continuo' };

const MODELOS_MANUAIS = [
    // ---- Dor, febre e inflamação ----
    adulto('dipirona', 1, 'Dor ou febre, 6/6 h, 3 dias', 'Dor leve a moderada ou febre', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Máximo de 4 g por dia no adulto (ver dose máxima).' }),
    adulto('paracetamol', 1, 'Dor ou febre, 6/6 h, 3 dias', 'Dor leve a moderada ou febre', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Máximo de 4 g por dia (8 comprimidos de 500 mg).' }),
    adulto('ibuprofeno', 1, 'Dor ou inflamação, 8/8 h, 5 dias', 'Dor ou inflamação aguda', 'Comprimido 600 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), timing: 'apos_refeicoes', duration: dias(5), condition: 'se dor' },
        { alerta: 'Evitar em gastrite/úlcera, insuficiência renal e gestação (3º trimestre).' }),
    adulto('diclofenaco', 1, 'Dor ou inflamação, 8/8 h, 3 dias', 'Dor ou inflamação aguda', 'Comprimido 50 mg (potássico)',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), timing: 'apos_refeicoes', duration: dias(3) },
        { alerta: 'Mesmos cuidados dos anti-inflamatórios (estômago, rim, coração).' }),

    // ---- Antimicrobianos ----
    adulto('amoxicilina', 1, '8/8 h, 7 dias', 'Infecções bacterianas sensíveis (vias aéreas, ouvido, urinárias)', 'Cápsula ou comprimido 500 mg',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: cada(8), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Confirmar alergia a penicilina.' }),
    adulto('amoxicilina_clavulanato', 1, '12/12 h, 7 dias', 'Infecções bacterianas, quando há resistência à amoxicilina', 'Comprimido 875 mg + 125 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Confirmar alergia a penicilina.' }),
    adulto('azitromicina', 1, '1 vez ao dia, 3 dias', 'Infecções respiratórias e de pele sensíveis', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(3) },
        { alerta: 'Antimicrobiano: receita com retenção.' }),
    adulto('cefalexina', 1, '6/6 h, 7 dias', 'Infecções de pele e partes moles, urinárias', 'Comprimido ou cápsula 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(6), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção.' }),
    adulto('metronidazol', 1, '8/8 h, 7 dias', 'Infecções por anaeróbios e protozoários sensíveis', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(7), notes: ['Não ingerir bebida alcoólica durante o tratamento e por 48 horas após'] },
        { alerta: 'Antimicrobiano: receita com retenção.' }),
    adulto('fluconazol', 1, 'Dose única', 'Candidíase vaginal não complicada', 'Cápsula 150 mg',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: { kind: 'once', value: '' } }),

    // ---- Estômago, náusea e cólica ----
    adulto('omeprazol', 1, 'Em jejum, 30 dias', 'Gastrite, refluxo', 'Cápsula 20 mg',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: cada(24), timing: 'jejum', duration: dias(30) }),
    adulto('ondansetrona', 1, 'Náusea ou vômito, 8/8 h, 3 dias', 'Náusea e vômitos', 'Comprimido 8 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(3), condition: 'nausea' }),
    adulto('butilbrometo_de_escopolamina', 1, 'Cólica, 8/8 h, 3 dias', 'Cólica abdominal', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(3), condition: 'colica' }),

    // ---- Alergia e corticoide ----
    adulto('loratadina', 1, '1 vez ao dia, 5 dias', 'Rinite e urticária alérgicas', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5) }),
    adulto('prednisona', 1, 'Pela manhã, 5 dias', 'Crise alérgica ou inflamatória que exige corticoide oral (esquema curto)', 'Comprimido 20 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), timing: 'manha', duration: dias(5) },
        { alerta: 'A dose depende da doença e do peso; conferir antes de usar.' }),

    // ---- Uso contínuo (dose inicial usual) ----
    adulto('losartana', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 50 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Dose inicial: ajustar à pressão e à função renal. Evitar em gestação.' }),
    adulto('anlodipino', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 5 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Dose inicial: ajustar à pressão.' }),
    adulto('metformina', 1, '2 vezes ao dia, após refeições, uso contínuo', 'Diabetes tipo 2', 'Comprimido 850 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), timing: 'apos_refeicoes', duration: continuo },
        { alerta: 'Conferir função renal; começar com dose menor se necessário.' }),
    adulto('atorvastatina', 1, 'À noite, uso contínuo', 'Colesterol alto / risco cardiovascular', 'Comprimido 20 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), timing: 'noite', duration: continuo },
        { alerta: 'A intensidade da estatina depende do risco do paciente.' }),

    // ---- Pediatria (dose por peso; só funciona com o peso do paciente preenchido) ----
    pediatrico('paracetamol', 1, 'Gotas 200 mg/mL, 10 mg/kg, 6/6 h', 'Dor ou febre na criança', 'Solução oral 200 mg/mL (gotas)',
        { dose: gotasPorKg(10, 13.3, 750), route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Máximo de 75 mg/kg por dia. Gotas pelo mg/gota da bula (13,3 mg): conferir se o frasco é o mesmo produto.',
          fonte: 'Bula do paciente do Tylenol Gotas (BulasMed, atualizada em 13/08/2019); mg por gota lido na composição',
          trecho: 'Cada mL (14 a 16 gotas) de TYLENOL Gotas contém: paracetamol 200 mg (13,3 mg/gota)' }),
    pediatrico('ibuprofeno', 1, 'Gotas 50 mg/mL, 10 mg/kg, 8/8 h', 'Dor ou febre na criança maior de 6 meses', 'Suspensão oral 50 mg/mL (gotas)',
        { dose: gotasPorKg(10, 5, 200), route: oral, frequency: cada(8), timing: 'apos_refeicoes', duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Não usar abaixo de 6 meses nem com desidratação. Limite de 200 mg por dose (40 gotas) em menores de 12 anos, como na bula. 5 mg por gota deduzido dos limites da bula (não escrito): conferir.',
          fonte: 'Bula do paciente do Alivium Gotas 50 mg/mL (BulasMed); mg por gota deduzido: "dose máxima por dose em crianças menores de 12 anos é de 40 gotas (200 mg)"',
          trecho: 'Crianças a partir de 6 meses: 1 a 2 gotas/Kg de peso, em intervalos de 6 a 8 horas. Dose máxima por dose em menores de 12 anos: 40 gotas (200 mg); máxima por dia: 160 gotas (800 mg).' }),
    pediatrico('dipirona', 1, 'Gotas 500 mg/mL, 10 mg/kg, 6/6 h', 'Dor ou febre na criança maior de 3 meses', 'Solução oral 500 mg/mL (gotas)',
        { dose: gotasPorKg(10, 25, 1000), route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Não usar abaixo de 3 meses. Gotas pelo mg/gota da bula (25 mg; 1 mL = 20 gotas): conferir se o frasco é o mesmo produto.',
          fonte: 'Bula do Novalgina Gotas (BulasMed); 1 mL = 20 gotas e 1 gota = 25 mg lidos na bula',
          trecho: '1 mL (20 gotas) contém 500 mg; 1 gota = 25 mg' }),

    // ---- Lote 2: ativos mais frequentes do catálogo (adulto, uso comum) ----
    adulto('colecalciferol', 1, '1 vez ao dia, uso contínuo', 'Reposição de vitamina D (dose de manutenção)', 'Cápsula 2.000 UI',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Dose depende do nível de vitamina D; esquemas semanais com doses maiores existem.' }),
    adulto('rosuvastatina', 1, 'À noite, uso contínuo', 'Colesterol alto / risco cardiovascular', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'noite' },
        { alerta: 'A intensidade da estatina depende do risco do paciente.' }),
    adulto('sinvastatina', 1, 'À noite, uso contínuo', 'Colesterol alto / risco cardiovascular', 'Comprimido 20 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'noite' }),
    adulto('pantoprazol', 1, 'Em jejum, 30 dias', 'Gastrite, refluxo', 'Comprimido 40 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(30), timing: 'jejum' }),
    adulto('esomeprazol', 1, 'Em jejum, 30 dias', 'Gastrite, refluxo', 'Comprimido 40 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(30), timing: 'jejum' }),
    adulto('bromoprida', 1, 'Antes das refeições, 8/8 h, 5 dias', 'Náusea, má digestão', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(5), timing: 'antes_refeicoes' }),
    adulto('ciclobenzaprina', 1, '8/8 h, 7 dias', 'Dor muscular (espasmo)', 'Comprimido 5 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(7) },
        { alerta: 'Causa sono; evitar dirigir.' }),
    adulto('trometamol_cetorolaco', 1, '6/6 h, 5 dias', 'Dor aguda moderada a intensa', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(6), duration: dias(5), condition: 'se dor' },
        { alerta: 'Uso curto (máx. 5 dias). Evitar com problema renal, gástrico ou sangramento.' }),
    adulto('etoricoxibe', 1, '1 vez ao dia, 5 dias', 'Dor ou inflamação aguda', 'Comprimido 60 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5), condition: 'se dor' },
        { alerta: 'Cuidado em hipertensão, rim e coração.' }),
    adulto('celecoxibe', 1, '12/12 h, 7 dias', 'Dor ou inflamação', 'Cápsula 200 mg',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: cada(12), duration: dias(7), timing: 'apos_refeicoes' }),
    adulto('nimesulida', 1, '12/12 h, 5 dias', 'Dor ou inflamação aguda', 'Comprimido 100 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(5), timing: 'apos_refeicoes' },
        { alerta: 'Uso máximo de 15 dias; atenção ao fígado.' }),
    adulto('meloxicam', 1, '1 vez ao dia, 5 dias', 'Dor ou inflamação', 'Comprimido 15 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5), timing: 'apos_refeicoes' }),
    adulto('cetoprofeno', 1, '12/12 h, 5 dias', 'Dor ou inflamação aguda', 'Comprimido 100 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(5), timing: 'apos_refeicoes' }),
    adulto('desloratadina', 1, '1 vez ao dia, 5 dias', 'Rinite e urticária alérgicas', 'Comprimido 5 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5) }),
    adulto('fexofenadina', 1, '1 vez ao dia, 5 dias', 'Rinite e urticária alérgicas', 'Comprimido 120 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5) }),
    adulto('bilastina', 1, 'Em jejum, 1 vez ao dia, 5 dias', 'Rinite e urticária alérgicas', 'Comprimido 20 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(5), timing: 'jejum' }),
    adulto('dexclorfeniramina', 1, '8/8 h, 5 dias', 'Alergia, coceira', 'Comprimido 2 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(5) },
        { alerta: 'Causa sono.' }),
    adulto('montelucaste', 1, 'Ao deitar, uso contínuo', 'Asma e rinite alérgica', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'ao_deitar' }),
    adulto('acetilcisteina', 1, '1 vez ao dia, 7 dias', 'Tosse com secreção', 'Sachê 600 mg',
        { dose: { qty: '1', unit: 'sachê' }, route: oral, frequency: cada(24), duration: dias(7) }),
    adulto('aciclovir', 1, '8/8 h, 7 dias', 'Herpes simples genital (primeiro episódio)', 'Comprimido 400 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(8), duration: dias(7) },
        { alerta: 'Herpes-zóster usa dose maior; conferir.' }),
    adulto('levofloxacino', 1, '1 vez ao dia, 7 dias', 'Infecções respiratórias e urinárias sensíveis', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Risco de tendinite.' }),
    adulto('ciprofloxacino', 1, '12/12 h, 7 dias', 'Infecções urinárias e outras sensíveis', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Risco de tendinite.' }),
    adulto('claritromicina', 1, '12/12 h, 7 dias', 'Infecções respiratórias sensíveis', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção.' }),
    adulto('nitazoxanida', 1, '12/12 h, 3 dias', 'Parasitoses intestinais (giardíase, amebíase)', 'Comprimido 500 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: dias(3), timing: 'apos_refeicoes' }),
    adulto('albendazol', 1, 'Dose única', 'Verminoses intestinais (adulto)', 'Comprimido 400 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: dias(1) },
        { alerta: 'Em algumas parasitoses repete-se em 7 a 14 dias; conferir.' }),
    adulto('espironolactona', 1, '1 vez ao dia, uso contínuo', 'Insuficiência cardíaca, hipertensão', 'Comprimido 25 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Controlar potássio e função renal.' }),
    adulto('hidroclorotiazida', 1, 'Pela manhã, uso contínuo', 'Hipertensão', 'Comprimido 25 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' }),
    adulto('furosemida', 1, 'Pela manhã, uso contínuo', 'Edema, insuficiência cardíaca (dose individual)', 'Comprimido 40 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' },
        { alerta: 'A dose varia muito; conferir e controlar eletrólitos.' }),
    adulto('enalapril', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Evitar em gestação; controlar potássio e rim.' }),
    adulto('captopril', 1, '12/12 h, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 25 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: continuo },
        { alerta: 'Evitar em gestação; controlar potássio e rim.' }),
    adulto('atenolol', 1, '1 vez ao dia, uso contínuo', 'Hipertensão, angina (dose inicial usual)', 'Comprimido 50 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Ajustar à frequência cardíaca e ao rim.' }),
    adulto('carvedilol', 1, '12/12 h, após refeições, uso contínuo', 'Insuficiência cardíaca, hipertensão (dose inicial)', 'Comprimido 6,25 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: continuo, timing: 'apos_refeicoes' },
        { alerta: 'Dose aumenta devagar, conforme a tolerância.' }),
    adulto('bisoprolol', 1, 'Pela manhã, uso contínuo', 'Hipertensão, insuficiência cardíaca (dose inicial)', 'Comprimido 5 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' }),
    adulto('metoprolol', 1, '1 vez ao dia, uso contínuo', 'Hipertensão, angina (succinato)', 'Comprimido 50 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo }),
    adulto('valsartana', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 80 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Evitar em gestação.' }),
    adulto('telmisartana', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 40 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Evitar em gestação.' }),
    adulto('olmesartana', 1, '1 vez ao dia, uso contínuo', 'Hipertensão (dose inicial usual)', 'Comprimido 20 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Evitar em gestação.' }),
    adulto('clopidogrel', 1, '1 vez ao dia, uso contínuo', 'Prevenção de eventos cardiovasculares', 'Comprimido 75 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo },
        { alerta: 'Aumenta risco de sangramento.' }),
    adulto('ezetimiba', 1, '1 vez ao dia, uso contínuo', 'Colesterol alto (associado ou não à estatina)', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo }),
    adulto('empagliflozina', 1, 'Pela manhã, uso contínuo', 'Diabetes tipo 2, insuficiência cardíaca', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' },
        { alerta: 'Orientar sobre infecção genital e hidratação.' }),
    adulto('dapagliflozina', 1, 'Pela manhã, uso contínuo', 'Diabetes tipo 2, insuficiência cardíaca', 'Comprimido 10 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' },
        { alerta: 'Orientar sobre infecção genital e hidratação.' }),
    adulto('gliclazida', 1, 'No café da manhã, uso contínuo', 'Diabetes tipo 2 (liberação modificada)', 'Comprimido 30 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' },
        { alerta: 'Risco de hipoglicemia.' }),
    adulto('glimepirida', 1, 'No café da manhã, uso contínuo', 'Diabetes tipo 2 (dose inicial)', 'Comprimido 2 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo, timing: 'manha' },
        { alerta: 'Risco de hipoglicemia.' }),
    adulto('vildagliptina', 1, '12/12 h, uso contínuo', 'Diabetes tipo 2', 'Comprimido 50 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(12), duration: continuo }),
    adulto('finasterida', 1, '1 vez ao dia, uso contínuo', 'Hiperplasia benigna da próstata', 'Comprimido 5 mg',
        { dose: { qty: '1', unit: 'comprimido' }, route: oral, frequency: cada(24), duration: continuo }),
    adulto('tansulosina', 1, 'Após o jantar, uso contínuo', 'Sintomas urinários da próstata', 'Cápsula 0,4 mg',
        { dose: { qty: '1', unit: 'cápsula' }, route: oral, frequency: cada(24), duration: continuo, timing: 'apos_refeicoes' },
        { alerta: 'Pode causar tontura ao levantar.' }),

    // ---- Pediatria, lote 2 ----
    pediatrico('amoxicilina', 1, 'Suspensão 50 mg/mL, 15 mg/kg, 8/8 h, 7 dias', 'Infecções bacterianas sensíveis na criança', 'Suspensão oral 250 mg/5 mL (50 mg/mL)',
        { dose: mlPorKg(15, 50, 500), route: oral, frequency: cada(8), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Confirmar alergia a penicilina e a concentração do frasco.' }),
    pediatrico('azitromicina', 1, 'Suspensão 40 mg/mL, 10 mg/kg, 1 vez ao dia, 3 dias', 'Infecções respiratórias sensíveis na criança', 'Suspensão oral 200 mg/5 mL (40 mg/mL)',
        { dose: mlPorKg(10, 40, 500), route: oral, frequency: cada(24), duration: dias(3) },
        { alerta: 'Antimicrobiano: receita com retenção. Conferir a concentração do frasco.' }),
    pediatrico('cefalexina', 1, 'Suspensão 50 mg/mL, 12,5 mg/kg, 6/6 h, 7 dias', 'Infecções de pele e urinárias na criança', 'Suspensão oral 250 mg/5 mL (50 mg/mL)',
        { dose: mlPorKg(12.5, 50, 500), route: oral, frequency: cada(6), duration: dias(7) },
        { alerta: 'Antimicrobiano: receita com retenção. Conferir a concentração do frasco.' }),
];

const contagem = {};
MODELOS_MANUAIS.forEach((m) => { const k = `${m.ativo}.${m.publico}`; contagem[k] = (contagem[k] || 0) + 1; });

/** Modelos escritos à mão (lotes 1 e 2) + modelos em linhas compactas (lote 3 em diante). */
// `lote`: 1 e 2 = escritos à mão (22 e o restante); 3 em diante = linhas compactas. A aba de revisão do Super Admin revisa por lote.
// Uma vez ao dia sai "1 vez ao dia" (não "de 24/24 horas"); "Dose única" sai "em dose única" (sem "por 1 dia").
const frequenciaNatural = (m) => {
    const p = m.posology || {};
    const f = p.frequency;
    if (/dose [uú]nica/i.test(m.titulo) && f && f.kind !== 'once') {
        const { duration, ...resto } = p;
        return { ...m, posology: { ...resto, frequency: { kind: 'once', value: '' } } };
    }
    if (f?.kind === 'interval' && String(f.value) === '24') return { ...m, posology: { ...p, frequency: { kind: 'daily', value: '1' } } };
    return m;
};

export const MODELOS_PRESCRICAO = [
    ...MODELOS_MANUAIS.map((m, i) => ({ ...m, lote: i < 22 ? 1 : 2 })),
    ...expandirLinhas(LINHAS_ADULTO, 'adulto', contagem, 3),
    ...expandirLinhas(LINHAS_ADULTO_4, 'adulto', contagem, 4),
].map(frequenciaNatural);
