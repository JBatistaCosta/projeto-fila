// Sugestão automática de "para que serve" a partir da classe terapêutica do catálogo (CMED: "C09A - Inibidores da ECA...").
// Só sugere, em linguagem simples; o médico confere e edita antes de imprimir. Conteúdo clínico: a conferir pelo João.
// Regra: vale o prefixo mais longo que casar com o código da classe (ex.: "N06A" antes de "N06").
const POR_PREFIXO = [
    ['A02', 'Proteger o estômago e reduzir a acidez'],
    ['A03', 'Aliviar cólicas e desconforto do estômago e do intestino'],
    ['A04', 'Evitar enjoo e vômito'],
    ['A06', 'Tratar prisão de ventre'],
    ['A07', 'Tratar diarreia'],
    ['A10', 'Controlar o açúcar no sangue (diabetes)'],
    ['B01', 'Evitar coágulos no sangue'],
    ['B03', 'Tratar anemia'],
    ['C01', 'Tratar o coração'],
    ['C03', 'Eliminar o excesso de líquido (diurético)'],
    ['C07', 'Controlar a pressão e o ritmo do coração'],
    ['C08', 'Controlar a pressão'],
    ['C09', 'Controlar a pressão e proteger o coração'],
    ['C10', 'Baixar o colesterol'],
    ['D', 'Tratar a pele'],
    ['G04', 'Tratar problemas da próstata e das vias urinárias'],
    ['H02', 'Reduzir inflamação (corticoide)'],
    ['H03', 'Controlar a tireoide'],
    ['J01', 'Tratar infecção (antibiótico)'],
    ['J02', 'Tratar infecção por fungos'],
    ['J05', 'Tratar infecção por vírus'],
    ['M01', 'Aliviar dor e inflamação'],
    ['M03', 'Relaxar a musculatura'],
    ['M05', 'Fortalecer os ossos'],
    ['N02', 'Aliviar dor'],
    ['N03', 'Controlar crises convulsivas'],
    ['N05B', 'Tratar ansiedade'],
    ['N05C', 'Ajudar a dormir'],
    ['N06A', 'Tratar depressão e ansiedade'],
    ['P01', 'Tratar parasitas'],
    ['P02', 'Tratar vermes'],
    ['R03', 'Facilitar a respiração (abrir os brônquios)'],
    ['R05', 'Aliviar a tosse'],
    ['R06', 'Aliviar alergia'],
    ['S01', 'Tratar os olhos'],
].sort((a, b) => b[0].length - a[0].length);

/** "C09A - Inibidores da ECA" → "Controlar a pressão e proteger o coração"; sem correspondência → "". */
export function finalidadeSugerida(classe) {
    const cod = String(classe ?? '').trim().toUpperCase().match(/^[A-Z]\d*[A-Z]?\d*/)?.[0] || '';
    if (!cod) return '';
    return POR_PREFIXO.find(([pref]) => cod.startsWith(pref))?.[1] || '';
}
