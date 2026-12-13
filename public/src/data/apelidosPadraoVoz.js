// Apelidos PADRÃO do ditado (valem para todos; os do próprio médico, em "Apelidos do ditado", têm prioridade). "como o modelo costuma ouvir" → "o que entra na barra".
// Origem: ditado com voz sintética pt-BR variando velocidade/tom/volume/ruído (scripts/ditado-treino/, docs/ditado-treino.md). Tudo "a conferir":
// com voz real podem surgir outros erros típicos; o médico acrescenta os dele em "Apelidos do ditado" e, se forem comuns, entram aqui.
export const STATUS_APELIDOS_PADRAO = 'a_conferir';
export const APELIDOS_PADRAO = [
    { fala: 'a gata', escrito: 'aga' },            // "agá" mal ouvido (relato do João)
    { fala: 'delicada', escrito: 'glicada' },      // o modelo não conhece "glicada"
    { fala: 'aplicada', escrito: 'glicada' },
    { fala: 'hemoglobina aplicar', escrito: 'hemoglobina glicada' },
    { fala: 'retina', escrito: 'ferritina' },      // "ferritina" também não está no modelo
    { fala: 'baquetas', escrito: 'plaquetas' },
    { fala: 'conceito', escrito: 'leucocitos' },
    { fala: 'conceitos', escrito: 'leucocitos' },
];
