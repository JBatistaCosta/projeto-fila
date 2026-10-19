// public/src/data/doseMaxima.js
// Doses máximas de referência por princípio ativo, via e público (adulto/pediátrico), para AVISAR na prescrição hospitalar.
// Cada linha vem de uma bula (texto copiado em `trecho`) e fica `status: 'a_conferir'` até alguém revisar com a bula da Anvisa.
// Nunca bloqueia: só avisa. Campos de limite: { valor, unidade } (mg, g, mcg, mL, UI…).
//   por_dose        máximo de uma administração
//   por_dia         máximo em 24 h (soma das doses)
//   por_kg_dia      máximo por kg em 24 h (público pediátrico)
// `ativo` = slug do nome do ativo no catálogo (`active_catalog`, ex.: "cloreto_de_sodio"). `via`: lista de vias ou null (qualquer).
// Para incluir/ajustar: edite aqui, rode `node --test public/src/utils/*.test.mjs` e documente em docs/dose-maxima-hospitalar.md.

export const DOSE_MAXIMA = [
    {
        ativo: 'meropenem', via: ['EV'], publico: 'adulto',
        por_dia: { valor: 6, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Meronem IV, Pfizer (item 8, Posologia; baixada de pfizer.com.br em 18/10/2026)',
        trecho: 'recomenda-se doses de pelo menos 1 g a cada 8 horas para adultos (dose máxima aprovada é de 6 g por dia, divididos em 3 doses)',
        status: 'a_conferir',
    },
    {
        ativo: 'meropenem', via: ['EV'], publico: 'pediatrico',
        por_kg_dia: { valor: 120, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Meronem IV, Pfizer (item 8, Posologia; baixada de pfizer.com.br em 18/10/2026)',
        trecho: 'doses de pelo menos 20 mg/kg a cada 8 horas para crianças (a dose máxima aprovada é de 120 mg/kg por dia, divididos em 3 doses)',
        status: 'a_conferir',
    },
    {
        ativo: 'dipirona', via: ['EV', 'IM'], publico: 'adulto',
        por_dose: { valor: 2.5, unidade: 'g' }, por_dia: { valor: 5, unidade: 'g' },
        fonte: 'BulasMed · Dipirona (Injetável 500 mg/mL), bula do paciente (2 a 5 mL por dose; máximo diário 10 mL de 500 mg/mL)',
        trecho: 'Adultos e adolescentes acima de 15 anos: em dose única de 2 a 5 mL (intravenosa e intramuscular); dose máxima diária de 10 mL',
        status: 'a_conferir',
    },
    {
        ativo: 'paracetamol', via: ['VO', 'Sonda'], publico: 'adulto',
        por_dose: { valor: 1000, unidade: 'mg' }, por_dia: { valor: 4000, unidade: 'mg' },
        fonte: 'BulasMed · Paracetamol (Comprimido 500 mg), bula do paciente',
        trecho: 'A dose diária máxima recomendada de paracetamol é de 4000 mg (8 comprimidos de paracetamol 500 mg) administrada em doses fracionadas, não excedendo 1000 mg/dose',
        status: 'a_conferir',
    },
    {
        ativo: 'tramadol', via: ['VO', 'Sonda'], publico: 'adulto',
        por_dia: { valor: 400, unidade: 'mg' },
        fonte: 'BulasMed · Cloridrato de Tramadol (Cápsula 50 mg), bula do paciente',
        trecho: 'o risco aumenta quando as doses são superiores à dose máxima indicada (400mg/dia)',
        status: 'a_conferir',
    },
    {
        ativo: 'fenitoina', via: ['VO', 'Sonda'], publico: 'adulto',
        por_dia: { valor: 600, unidade: 'mg' },
        fonte: 'BulasMed · Fenitoína (Comprimido 100 mg), bula do paciente (manutenção)',
        trecho: 'Dose usual de manutenção de 300 a 400mg/dia (dose máxima de 600mg/dia)',
        status: 'a_conferir',
    },
    {
        ativo: 'omeprazol', via: ['VO', 'Sonda'], publico: 'adulto',
        por_dia: { valor: 40, unidade: 'mg' },
        fonte: 'BulasMed · Omeprazol (Cápsula 20 mg), bula do paciente',
        trecho: 'a dose poderá ser aumentada, a critério médico, até, no máximo, 40mg ao dia',
        status: 'a_conferir',
    },
    {
        ativo: 'cetoprofeno', via: ['VO'], publico: 'adulto',
        por_dia: { valor: 300, unidade: 'mg' },
        fonte: 'BulasMed · Cetoprofeno (Cápsula 50 mg), bula do paciente',
        trecho: 'Dose máxima diária recomendada: 300 mg',
        status: 'a_conferir',
    },
    {
        ativo: 'furosemida', via: ['VO', 'Sonda'], publico: 'pediatrico',
        por_dia: { valor: 40, unidade: 'mg' },
        fonte: 'BulasMed · Furosemida (Comprimido 40 mg), bula do paciente (2 mg/kg, máximo 40 mg/dia)',
        trecho: 'A posologia recomendada é de 2 mg/kg de peso corporal, até um máximo de 40 mg por dia',
        status: 'a_conferir',
    },
    {
        ativo: 'ondansetrona', via: ['VO'], publico: 'adulto',
        por_dose: { valor: 24, unidade: 'mg' },
        fonte: 'BulasMed · Cloridrato de Ondansetrona (Comprimidos 4 mg e 8 mg), bula do paciente (quimioterapia de alto potencial emético)',
        trecho: 'Para quimioterapia com alto potencial de levar a enjoos pode ser administrada uma dose oral única de até 24 mg',
        status: 'a_conferir',
    },
    {
        ativo: 'ceftriaxona', via: ['EV', 'IM'], publico: 'adulto',
        por_dia: { valor: 4, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Ceftriaxona sódica / Triaxin, pó para solução injetável IM 500 mg e 1 g (item 8, Posologia; PDF enviado em 18/10/2026)',
        trecho: 'Adultos e crianças acima de 12 anos: a dose usual é de 1 – 2 g de ceftriaxona sódica em dose única diária (cada 24 horas). Em casos graves ou em infecções causadas por patógenos moderadamente sensíveis, a dose pode ser elevada para 4 g, uma vez ao dia.',
        status: 'a_conferir',
    },
    {
        ativo: 'ceftriaxona', via: ['EV', 'IM'], publico: 'pediatrico',
        por_dose: { valor: 4, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Ceftriaxona sódica / Triaxin, pó para solução injetável IM 500 mg e 1 g (item 8, meningite; PDF enviado em 18/10/2026). Recém-nascidos até 14 dias: não ultrapassar 50 mg/kg.',
        trecho: 'Meningite: na meningite bacteriana de lactentes e crianças, deve-se iniciar o tratamento com 100 mg/kg em dose única diária (dose máxima de 4 g).',
        status: 'a_conferir',
    },
    {
        ativo: 'cefazolina', via: ['EV', 'IM'], publico: 'adulto',
        por_dia: { valor: 6, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Cefazolina sódica, pó para solução injetável 1 g (União Química e outro fabricante; item 8, Posologia; PDFs enviados em 18/10/2026)',
        trecho: 'Limite de dose para adultos: 6 g por dia, embora em raras ocasiões doses de até 12 g por dia foram utilizadas.',
        status: 'a_conferir',
    },
    {
        ativo: 'midazolam', via: ['EV'], publico: 'pediatrico',
        por_dose: { valor: 10, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Midazolam solução injetável 1 mg/mL e 5 mg/mL (item 8, sedação em pediatria; PDFs enviados em 18/10/2026). Teto mais alto entre as faixas; para 6 meses a 5 anos o limite é 6 mg.',
        trecho: '6 meses a 5 anos: dose total de até 0,6 mg/kg, mas não deve exceder 6 mg. 6 a 12 anos: dose total até 0,4 mg/kg e até um máximo de 10 mg.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', via: ['EV', 'IM'], publico: 'adulto',
        por_dose: { valor: 2, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 8, Posologia; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A dose recomendada para pacientes pediátricos não deve exceder a dose máxima recomendada para adultos (2 g a cada 8 horas).',
        status: 'a_conferir',
    },
    {
        ativo: 'cefepima', via: ['EV', 'IM'], publico: 'pediatrico',
        por_dose: { valor: 2, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Cefepima, ABL Brasil (item 8, Posologia; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A dose recomendada para pacientes pediátricos não deve exceder a dose máxima recomendada para adultos (2 g a cada 8 horas).',
        status: 'a_conferir',
    },
    {
        ativo: 'colistimetato', via: ['EV'], publico: 'adulto',
        por_dia: { valor: 480, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Colistimetato de sódio, ABL Brasil (item 8, Posologia; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'Acima de 60 kg (incluindo idosos): 1.000.000 - 2.000.000 UI a cada 8 horas. A dose máxima é 6.000.000 UI (480 mg) em 24 horas.',
        status: 'a_conferir',
    },
    {
        ativo: 'polimixina_b', via: ['EV'], publico: 'pediatrico',
        por_kg_dia: { valor: 25000, unidade: 'UI' },
        fonte: 'Bula para o profissional de saúde · Sulfato de polimixina B, ABL Brasil (item 8, Posologia; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'Infusões podem ser dadas a cada 12 horas; entretanto, a dose total diária não deve exceder 25.000 UI/kg/dia.',
        status: 'a_conferir',
    },
    {
        ativo: 'ertapenem', via: ['EV', 'IM'], publico: 'pediatrico',
        por_dia: { valor: 1, unidade: 'g' },
        fonte: 'Bula para o profissional de saúde · Ertapeném sódico, ABL Brasil (item 8, Posologia; baixada de ablbrasil.com.br em 18/10/2026)',
        trecho: 'A dose usual de ertapeném sódico para pacientes entre 3 meses e 12 anos de idade é de 15 mg/kg duas vezes ao dia (não exceder 1g/dia).',
        status: 'a_conferir',
    },
    {
        ativo: 'ciprofloxacino', via: ['EV'], publico: 'adulto',
        por_dose: { valor: 400, unidade: 'mg' }, por_dia: { valor: 800, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Hypoflox (ciprofloxacino) solução para infusão, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Não se deve exceder o teto máximo de 400 mg por dose (dose diária máxima: 800 mg).',
        status: 'a_conferir',
    },
    {
        ativo: 'ondansetrona', via: ['EV'], publico: 'adulto',
        por_dose: { valor: 16, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Cloridrato de ondansetrona solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Para quimioterapia altamente emetogênica, uma dose intravenosa inicial máxima de 16 mg de ondansetrona infundida durante 15 minutos pode ser usada.',
        status: 'a_conferir',
    },
    {
        ativo: 'granisetrona', via: ['EV'], publico: 'adulto',
        por_dia: { valor: 9, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Cloridrato de granisetrona solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'A dose máxima de cloridrato de granisetrona a ser administrada em um período de 24 horas não deve exceder 9 mg.',
        status: 'a_conferir',
    },
    {
        ativo: 'furosemida', via: ['EV', 'IM'], publico: 'pediatrico',
        por_dia: { valor: 20, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Furosemida solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Lactentes e crianças abaixo de 15 anos: o esquema de posologia é de 1 mg de furosemida por kg de peso corporal até um máximo diário de 20 mg (1 ampola).',
        status: 'a_conferir',
    },
    {
        ativo: 'bupivacaina', via: null, publico: 'adulto',
        por_dose: { valor: 150, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Cloridrato de bupivacaína solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'A dose máxima recomendada de cloridrato de bupivacaína em um período de 4 horas é de 2 mg/kg de peso até 150 mg em adultos.',
        status: 'a_conferir',
    },
    {
        ativo: 'butilbrometo_de_escopolamina', via: ['EV', 'IM'], publico: 'adulto',
        por_dia: { valor: 100, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Butilbrometo de escopolamina solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Adultos e adolescentes acima de 12 anos: 1 a 2 ampolas (20-40 mg), que pode ser administrado várias vezes ao dia. Não exceder a dose diária máxima de 5 ampolas (100 mg).',
        status: 'a_conferir',
    },
    {
        ativo: 'butilbrometo_de_escopolamina', via: ['EV', 'IM'], publico: 'pediatrico',
        por_kg_dia: { valor: 1.5, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Butilbrometo de escopolamina solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Lactentes e crianças menores de 12 anos: em casos graves, 0,3 mg a 0,6 mg/kg de peso corpóreo, que pode ser administrado várias vezes ao dia. Não exceder a dose máxima diária de 1,5 mg/kg de peso corpóreo.',
        status: 'a_conferir',
    },
    {
        ativo: 'diclofenaco', via: ['EV', 'IM'], publico: 'adulto',
        por_dia: { valor: 150, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Diclofenaco sódico solução injetável, Hypofarma (item 8, Posologia; baixada de hypofarma.com.br em 19/10/2026)',
        trecho: 'Alternativamente, é possível combinar uma ampola de 75 mg com outras formas de diclofenaco sódico (por exemplo, comprimidos), até a dose máxima de 150 mg por dia.',
        status: 'a_conferir',
    },
    {
        ativo: 'ropivacaina', via: null, publico: 'adulto',
        por_dose: { valor: 300, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Cloridrato de ropivacaína solução injetável, Hypofarma (item 8, Posologia, tabela de doses; baixada de hypofarma.com.br em 19/10/2026). Maior dose da tabela (bloqueio nervoso maior); com outras técnicas no mesmo paciente não exceder 225 mg; doses cumulativas de até 800 mg em mais de 24 h foram bem toleradas.',
        trecho: 'Bloqueio nervoso maior (ex.: plexo braquial) 7,5 mg/mL (0,75%): 10-40 mL, 75-300 mg. Se for utilizada quantidade adicional de ropivacaína por outras técnicas no mesmo paciente, não exceder a dose limite de 225 mg.',
        status: 'a_conferir',
    },
    {
        ativo: 'lidocaina', via: null, publico: 'adulto',
        por_dose: { valor: 300, unidade: 'mg' },
        fonte: 'Bula para o profissional de saúde · Cloridrato de lidocaína solução injetável sem vasoconstritor, Hypofarma (Dosagens máximas recomendadas; baixada de hypofarma.com.br em 19/10/2026). Também 4,5 mg/kg por dose. Atenção: com epinefrina a bula permite mais; o aviso pode ser exagerado nesse caso. Bloqueio paracervical: 200 mg em 90 minutos.',
        trecho: 'Adultos: lidocaína usada sem epinefrina, a dose máxima individual não deve exceder 4,5 mg/Kg do peso corporal e em geral recomenda-se que a dose máxima total não exceda 300 mg.',
        status: 'a_conferir',
    },
];

/** Idade (anos) abaixo da qual vale a linha pediátrica. */
export const IDADE_PEDIATRICA = 12;
