// public/src/data/regrasClinicas.js
// Regras clínicas por ativo (além da dose máxima) para AVISAR na prescrição hospitalar. Nunca bloqueia.
// Cada regra vem de uma bula (texto copiado em `trecho`) e fica `status: 'a_conferir'` até alguém revisar com a bula da Anvisa.
// Tipos:
//   incompativel   `com`: ativos (slug) que não devem ir na mesma mistura (Lógica 2)
//   neonato_calcio `ate_dias`: recém-nascido que receberia solução com cálcio (diluente ou componente da mistura)
//   idoso_limite   `anos`, `por_dose`, `max_doses_dia`: limite próprio para idoso
// `ativo` = slug do nome do ativo, igual ao de doseMaxima.js. Documentado em docs/dose-maxima-hospitalar.md.

export const REGRAS_CLINICAS = [
    {
        ativo: 'ceftriaxona', tipo: 'incompativel',
        com: ['gentamicina', 'amicacina', 'tobramicina', 'estreptomicina', 'vancomicina', 'fluconazol', 'ansacrina'],
        mensagem: 'Ceftriaxona é quimicamente incompatível com {com}: administrar separados, não na mesma mistura',
        fonte: 'Bula para o profissional de saúde · Ceftriaxona sódica / Triaxin (item 8, tratamento combinado; PDF enviado em 18/10/2026)',
        trecho: 'Por causa da incompatibilidade química entre ceftriaxona sódica e aminoglicosídeos, esses medicamentos devem ser administrados separadamente, nas doses recomendadas. A incompatibilidade química também foi observada na administração intravenosa da ansacrina, vancomicina e fluconazol com ceftriaxona sódica.',
        status: 'a_conferir',
    },
    {
        ativo: 'ceftriaxona', tipo: 'neonato_calcio', ate_dias: 28,
        mensagem: 'Ceftriaxona é contraindicada a recém-nascido (até 28 dias) que precise de solução EV com cálcio (ex.: Ringer lactato, gluconato de cálcio, nutrição parenteral)',
        fonte: 'Bula para o profissional de saúde · Ceftriaxona sódica / Triaxin (item 8; PDF enviado em 18/10/2026)',
        trecho: 'A ceftriaxona sódica também é contraindicada a recém-nascidos (≤ 28 dias) caso eles requeiram (ou possam requerer) tratamento com soluções IV que contêm cálcio, incluindo infusão de cálcio contínua como a nutrição parenteral, devido ao risco de precipitação de ceftriaxona cálcica.',
        status: 'a_conferir',
    },
    {
        ativo: 'cefazolina', tipo: 'idoso_limite', anos: 75,
        por_dose: { valor: 500, unidade: 'mg' }, max_doses_dia: 3,
        mensagem: 'Idoso acima de 75 anos: a bula limita a cefazolina a 500 mg a cada 8 h, mesmo com função renal normal',
        fonte: 'Bula para o profissional de saúde · Cefazolina sódica 1 g (item 8, idosos; PDFs enviados em 18/10/2026)',
        trecho: 'Limite de dose para idosos acima de 75 anos de idade: 500 mg a cada 8 horas (mesmo com clearance de creatinina normal).',
        status: 'a_conferir',
    },
];
