// utils/fraseReceita.js
// Teste de "frase de prescrição real" (bulas e protocolos): dose com unidade + via/frequência/duração, sem cara de estudo,
// exame ou epidemiologia. Só regras de texto. Usado para MARCAR (nunca apagar) frases que não parecem prescrição.
const DOSE = /(?:\d[\d.,]*|\b(?:um|uma|dois|duas|tr[eê]s|quatro|cinco|meio|meia)\b)\s*(?:a|à|-|–|ou)?\s*[\d.,]*\s*(?:de\s+)?(?:mg|mcg|µg|μg|g|ml|mL|UI|unidades?|gotas?|comprimidos?|c[aá]psulas?|ampolas?|sach[eê]s?|aplica[cç][oõ]es|jatos?)(?:\/(?:kg|m2|m²|dia|h|hora|semana))*\b/i;
const USO = /(?:via\s+(?:oral|intravenosa|subcut[aâ]nea|intramuscular|t[oó]pica|inalat[oó]ria)|\bvo\b|\biv\b|\bsc\b|\bim\b|ao dia|por dia|\d\s*(?:x|vez(?:es)?)\s*(?:\/|ao|por|na|no)?\s*(?:dia|semana|m[eê]s)|(?:uma|duas|tr[eê]s|quatro)\s+vez(?:es)?|a cada\s+\d|em\s+\d+\s+horas|\d+\s*\/\s*\d+\s*h|\/dia\b|dose [uú]nica|mensal|semanal|di[aá]ri[ao]|\d+\s*(?:dias|semanas|meses)|\d+\s*horas|ao deitar|antes d[ao]s? refei|ap[oó]s as refei)/i;
const RUIDO = /(?:\d\s*%|\bp\s*[<=>]|\bn\s*=|estudo|ensaio|grupo (?:placebo|controle|interven)|pacientes do grupo|coorte|valores? (?:maiores|menores|de refer)|considerad[oa]s? normais|n[ií]veis? s[eé]ricos? (?:de|acima|abaixo)|sensibilidade|especificidade|preval[eê]ncia|incid[eê]ncia|odds|hazard|IC ?95|mediana)/i;

/** Quando a frase manda fazer algo com a dose, a menção a "estudos clínicos" etc. é só contexto e não a descarta. */
const VERBO_PRESCRICAO = /\b(?:dose\s+(?:recomendada|usual|habitual|inicial|m[aá]xima|adicional|di[aá]ria)|recomenda-se|deve(?:m)?\s+ser\s+administrad|pode\s+ser\s+administrad|administrar|tomar|ingerir|aplicar)\b/i;

/** Frase de posologia de verdade: dose com unidade + via/frequência, e sem cara de estudo/epidemiologia/exame. */
export function ehPosologiaReal(frase, { tolerante = false } = {}) {
    const f = String(frase || '');
    return DOSE.test(f) && USO.test(f) && (!RUIDO.test(f) || (tolerante && VERBO_PRESCRICAO.test(f)));
}

/** Nome mais claro para o que a tela pergunta: "esta frase parece prescrição?" */
/** Para bulas (o texto do paciente costuma citar estudos ao lado da dose): mais tolerante que o filtro dos protocolos. */
export const pareceReceita = (frase) => ehPosologiaReal(frase, { tolerante: true });
