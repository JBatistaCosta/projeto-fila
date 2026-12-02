// Doses e diluições de medicações de emergência (parada, intubação, outras). Funções puras; dados "a conferir".
// Cada linha dá a dose, o volume a aspirar na concentração ASSUMIDA (sempre mostrada) e o preparo. Plano: docs/calculadoras-clinicas-plano.md (seção 36).
const f = (n, casas = 2) => Number(n.toFixed(casas)).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const mg = (n) => `${f(n, n < 1 ? 3 : n < 10 ? 2 : 1)} mg`;
const ml = (n) => `${f(n, n < 1 ? 2 : 1)} mL`;
const mcg = (n) => `${f(n, n < 100 ? 1 : 0)} mcg`;
const faixa = (a, b, un) => `${un(a)} a ${un(b)}`;
const lim = (x, max) => Math.min(x, max);

/** Cada item: id, nome, grupo, fn({crianca, peso}) -> { texto, aviso? }. Concentração assumida vai no texto. */
export const FARMACOS = [
    // ---- Parada cardiorrespiratória
    { id: 'adrenalina', grupo: 'parada', nome: 'Adrenalina', fn: ({ crianca, peso }) => {
        const dose = crianca ? lim(0.01 * peso, 1) : 1;
        return { texto: `${mg(dose)} IV/IO = ${ml(dose / 0.1)} da solução 0,1 mg/mL, repetir a cada 3 a 5 min${crianca ? ' (0,01 mg/kg, máximo 1 mg)' : ''}. Preparo: 1 mL da ampola 1 mg/mL + 9 mL de SF 0,9% = 0,1 mg/mL.` };
    } },
    { id: 'amiodarona', grupo: 'parada', nome: 'Amiodarona (FV/TV sem pulso refratária)', fn: ({ crianca, peso }) => {
        if (crianca) { const d = lim(5 * peso, 300); return { texto: `${mg(d)} IV/IO em bolus = ${ml(d / 50)} da ampola 50 mg/mL (5 mg/kg, máximo 300 mg); pode repetir até 3 doses no total.` }; }
        return { texto: `1ª dose 300 mg = ${ml(300 / 50)}; 2ª dose 150 mg = ${ml(150 / 50)} (ampola 50 mg/mL, 150 mg em 3 mL).` };
    } },
    { id: 'lidocaina', grupo: 'parada', nome: 'Lidocaína (alternativa à amiodarona)', fn: ({ crianca, peso }) => {
        if (crianca) return { texto: `${mg(peso)} IV/IO = ${ml(peso / 20)} (1 mg/kg), solução 2% sem vasoconstritor = 20 mg/mL.` };
        return { texto: `1ª dose ${faixa(1 * peso, 1.5 * peso, mg)} = ${faixa((1 * peso) / 20, (1.5 * peso) / 20, ml)} (1 a 1,5 mg/kg); 2ª dose ${faixa(0.5 * peso, 0.75 * peso, mg)} (0,5 a 0,75 mg/kg). Solução 2% sem vasoconstritor = 20 mg/mL.` };
    } },
    { id: 'desfibrilacao', grupo: 'parada', nome: 'Desfibrilação (criança)', fn: ({ crianca, peso }) => {
        if (!crianca) return { texto: 'Use a energia indicada pelo fabricante do aparelho (em geral 120 a 200 J bifásico).' };
        return { texto: `1º choque ${f(2 * peso, 0)} J (2 J/kg); 2º choque ${f(4 * peso, 0)} J (4 J/kg); depois 4 J/kg ou mais, até 10 J/kg ou a dose de adulto.` };
    } },
    // ---- Intubação (sequência rápida)
    { id: 'etomidato', grupo: 'intubacao', nome: 'Etomidato', fn: ({ peso }) => ({ texto: `${mg(0.3 * peso)} IV = ${ml((0.3 * peso) / 2)} (0,3 mg/kg), ampola 2 mg/mL.` }) },
    { id: 'cetamina', grupo: 'intubacao', nome: 'Cetamina', fn: ({ peso }) => ({ texto: `${faixa(1 * peso, 2 * peso, mg)} IV = ${faixa((1 * peso) / 50, (2 * peso) / 50, ml)} (1 a 2 mg/kg), frasco 50 mg/mL.` }) },
    { id: 'propofol', grupo: 'intubacao', nome: 'Propofol', fn: ({ peso }) => ({ texto: `${faixa(1 * peso, 2 * peso, mg)} IV = ${faixa((1 * peso) / 10, (2 * peso) / 10, ml)} (1 a 2 mg/kg), emulsão 10 mg/mL. Pode causar hipotensão.` }) },
    { id: 'succinilcolina', grupo: 'intubacao', nome: 'Succinilcolina', fn: ({ crianca, peso }) => {
        const k = crianca ? 2 : 1.5;
        return { texto: `${mg(k * peso)} IV = ${ml((k * peso) / 10)} (${f(k, 1)} mg/kg), solução 10 mg/mL (100 mg do pó em 10 mL de diluente).` };
    } },
    { id: 'rocuronio', grupo: 'intubacao', nome: 'Rocurônio', fn: ({ peso }) => ({ texto: `${mg(1 * peso)} IV = ${ml((1 * peso) / 10)} (1 mg/kg; faixa de bula 0,6 a 1,2 mg/kg), frasco 10 mg/mL.` }) },
    { id: 'fentanil', grupo: 'intubacao', nome: 'Fentanil (analgesia)', fn: ({ peso }) => ({ texto: `${faixa(1 * peso, 2 * peso, mcg)} IV = ${faixa((1 * peso) / 50, (2 * peso) / 50, ml)} (1 a 2 mcg/kg), ampola 50 mcg/mL.` }) },
    // ---- Outras emergências
    { id: 'adenosina', grupo: 'outras', nome: 'Adenosina (taquicardia supraventricular)', fn: ({ crianca, peso }) => {
        if (crianca) { const a = lim(0.1 * peso, 6), b = lim(0.2 * peso, 12); return { texto: `1ª dose ${mg(a)} = ${ml(a / 3)} (0,1 mg/kg, máximo 6 mg); 2ª dose ${mg(b)} = ${ml(b / 3)} (0,2 mg/kg, máximo 12 mg). Ampola 3 mg/mL, em bolus rápido seguido de flush de SF.` }; }
        return { texto: `1ª dose 6 mg = ${ml(2)}; 2ª dose 12 mg = ${ml(4)} (ampola 3 mg/mL), em bolus rápido seguido de flush de 20 mL de SF.` };
    } },
    { id: 'atropina', grupo: 'outras', nome: 'Atropina (bradicardia)', fn: ({ crianca, peso }) => {
        if (crianca) { const d = lim(0.02 * peso, 0.5); return { texto: `${mg(d)} IV/IO = ${ml(d / 0.25)} (0,02 mg/kg, dose única máxima 0,5 mg; 1 mg em adolescente), ampola 0,25 mg/mL. Pode repetir uma vez.` }; }
        return { texto: `1 mg IV = ${ml(4)} (ampola 0,25 mg/mL), repetir a cada 3 a 5 min, dose total máxima 3 mg.` };
    } },
    { id: 'glicose', grupo: 'outras', nome: 'Glicose (hipoglicemia grave)', fn: ({ crianca, peso }) => {
        if (crianca) return { texto: `${faixa(0.5 * peso, 1 * peso, (n) => `${f(n, 1)} g`)} IV = ${faixa(5 * peso, 10 * peso, ml)} de glicose a 10% (0,5 a 1 g/kg).` };
        return { texto: '25 g IV = 50 mL de glicose a 50% (5 ampolas de 10 mL), ou 250 mL de glicose a 10%.' };
    } },
];

export const GRUPOS = {
    parada: { id: 'parada', nome: 'Doses de emergência: parada cardiorrespiratória' },
    intubacao: { id: 'intubacao', nome: 'Doses de emergência: intubação (sequência rápida)' },
    outras: { id: 'outras', nome: 'Doses de emergência: bradicardia, taquicardia e hipoglicemia' },
};

/** Linhas {rotulo, texto} do grupo, para o paciente `crianca` (true/false) e o `peso` em kg. */
export function linhasDoGrupo(grupo, { crianca, peso }) {
    return FARMACOS.filter(x => x.grupo === grupo).map(x => ({ rotulo: x.nome, texto: x.fn({ crianca, peso }).texto }));
}

/** Avisos sobre peso e tipo de paciente. */
export function avisosPeso({ crianca, peso }) {
    const out = [];
    if (crianca && peso >= 40) out.push('Criança com 40 kg ou mais: confira se a dose de adulto não é a mais adequada (os cálculos por kg têm tetos).');
    if (!crianca && peso < 40) out.push('Adulto com menos de 40 kg: confira o peso e o tipo de paciente.');
    return out;
}
