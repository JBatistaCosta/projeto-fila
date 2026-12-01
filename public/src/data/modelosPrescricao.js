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

const FONTE_PADRAO = 'Posologia usual da bula do medicamento de referência e do Formulário Terapêutico Nacional (RENAME); trecho ainda não copiado';

const adulto = (ativo, n, titulo, indicacao, apresentacao, posology, extra = {}) => ({
    id: `${ativo}.adulto.${n}`, ativo, titulo, publico: 'adulto', indicacao, apresentacao, posology,
    ...extra, fonte: FONTE_PADRAO, trecho: null, status: 'a_conferir',
});

const mlPorKg = (x, conc, max) => ({ qty: '${' + `piso(arredondar(min(${x}*peso, ${max})/${conc}*10, 6))/10` + '}', unit: 'mL', formula_meta: { template: 'ml_conc', params: { x: String(x), max: String(max), conc: String(conc) } } });

const pediatrico = (ativo, n, titulo, indicacao, apresentacao, posology, extra = {}) => ({
    id: `${ativo}.pediatrico.${n}`, ativo, titulo, publico: 'pediatrico', indicacao, apresentacao, posology,
    ...extra, fonte: FONTE_PADRAO, trecho: null, status: 'a_conferir',
});

const oral = 'oral';
const cada = (h) => ({ kind: 'interval', value: String(h) });
const dias = (n) => ({ value: String(n), unit: 'dias' });
const continuo = { value: '', unit: 'continuo' };

export const MODELOS_PRESCRICAO = [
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
        { dose: mlPorKg(10, 200, 750), route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Máximo de 75 mg/kg por dia. Conferir a concentração do frasco.' }),
    pediatrico('ibuprofeno', 1, 'Gotas 50 mg/mL, 10 mg/kg, 8/8 h', 'Dor ou febre na criança maior de 6 meses', 'Suspensão oral 50 mg/mL (gotas)',
        { dose: mlPorKg(10, 50, 400), route: oral, frequency: cada(8), timing: 'apos_refeicoes', duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Não usar abaixo de 6 meses nem com desidratação. Conferir a concentração do frasco.' }),
    pediatrico('dipirona', 1, 'Gotas 500 mg/mL, 10 mg/kg, 6/6 h', 'Dor ou febre na criança maior de 3 meses', 'Solução oral 500 mg/mL (gotas)',
        { dose: mlPorKg(10, 500, 1000), route: oral, frequency: cada(6), duration: dias(3), condition: 'se dor ou febre' },
        { alerta: 'Não usar abaixo de 3 meses. Conferir a concentração do frasco.' }),
];
