import { f, act, deltaNaPorLitro, OPCOES_ACT, OPCOES_INFUSATO, CAMPOS_ACT, GRUPOS_ACT, comum } from '../../utils/reposicaoEletrolitos.js';
export default {
    ...comum({ especialidades: ['clinica_medica', 'urgencia', 'nefrologia'] }),
    id: 'repos-sodio',
    nome: 'Hiponatremia: efeito de 1 litro de solução (Adrogué-Madias)',
    finalidade: 'Estimar quanto o sódio sérico sobe com 1 litro da solução escolhida e o volume necessário para chegar ao sódio alvo, comparando com o limite de correção por 24 horas.',
    populacao: 'Adultos e crianças com hiponatremia, sódio sérico atual conhecido.',
    naoUsarSe: [
        'Só estima: não decide a solução nem a velocidade. A fórmula costuma subestimar a elevação real (diurese de água livre pode superar o esperado): dosar o sódio com frequência.',
        'O limite de correção do sódio depende da duração e do risco de desmielinização osmótica: use o protocolo do serviço.',
        'Não vale para hiponatremia com glicemia muito alta ou hipertrigliceridemia grave sem corrigir o sódio.',
    ],
    campos: [
        ...CAMPOS_ACT,
        { id: 'naAtual', rotulo: 'Sódio sérico atual', tipo: 'numero', unidade: 'mEq/L', min: 80, max: 135, passo: 1 },
        { id: 'naAlvo', rotulo: 'Sódio alvo', tipo: 'numero', unidade: 'mEq/L', min: 100, max: 145, passo: 1 },
        { id: 'infusato', rotulo: 'Solução', tipo: 'escolha', opcoes: OPCOES_INFUSATO },
        { id: 'kInfusato', rotulo: 'Potássio adicionado à solução (opcional)', tipo: 'numero', unidade: 'mEq/L', min: 0, max: 100, passo: 1, opcional: true },
    ],
    faltaDados: (v) => (v.naAlvo <= v.naAtual ? 'O sódio alvo precisa ser maior que o atual' : ''),
    avisosPopulacao: [
        { quando: (v) => v.naAlvo > v.naAtual && v.naAlvo - v.naAtual > 8, texto: 'O aumento pedido passa de 8 mEq/L: confira o limite de correção em 24 h (em geral 6 a 8; 4 a 6 se houver risco de desmielinização).' },
        { quando: (v) => v.naAlvo > v.naAtual && deltaNaPorLitro(v) <= 0, texto: 'Esta solução não eleva o sódio (o sódio dela é igual ou menor que o do paciente).' },
    ],
    calcular: (v) => deltaNaPorLitro(v),
    casasDecimais: 1,
    unidadeResultado: 'mEq/L por litro',
    formatarValor: (x) => `${f(x)} mEq/L de sódio por litro`,
    extras: (v) => { const d = deltaNaPorLitro(v), a = act(v); const out = [
        { rotulo: 'Água corporal total', texto: `${f(a)} L (${GRUPOS_ACT[v.grupo].frac * 100}% de ${f(v.peso)} kg)` },
        { rotulo: 'Conta', texto: `(sódio da solução ${f((d * (a + 1)) + v.naAtual - (v.kInfusato || 0), 0)}${v.kInfusato ? ` + potássio ${f(v.kInfusato, 0)}` : ''} − sódio atual ${f(v.naAtual, 0)}) ÷ (${f(a)} + 1) L` },
        { rotulo: 'Déficit de sódio até o alvo', texto: `${f(a * (v.naAlvo - v.naAtual), 0)} mEq (água corporal × diferença)` },
    ]; if (d > 0) out.push({ rotulo: 'Volume para chegar ao alvo', texto: `${f(((v.naAlvo - v.naAtual) / d) * 1000, 0)} mL da solução escolhida (estimativa; reavaliar o sódio no caminho)` }); return out; },
    fontes: [
        { citacao: 'Adrogué HJ, Madias NE. Hyponatremia. N Engl J Med 2000;342(21):1581-1589 (fórmula do efeito de 1 litro de infusato).', link: 'https://doi.org/10.1056/NEJM200005253422107' },
        { citacao: 'Sterns RH et al. Hypertonic saline for hyponatremia: risk of inadvertent overcorrection. Am J Kidney Dis 2007;50(5):... (a fórmula tende a subestimar a elevação).', link: 'https://pubmed.ncbi.nlm.nih.gov/17913972/' },
    ],
    revisao: [{ id: 'limite', rotulo: 'Limite de correção', descricao: 'A faixa citada (6 a 8 mEq/L em 24 h; 4 a 6 em alto risco) veio de buscas secundárias; conferir contra a diretriz do serviço.' }],
    casosTeste: [
        { valores: { grupo: 'crianca', peso: '70', naAtual: '120', naAlvo: '126', infusato: 'nacl3' }, valor: 9.1, avisos: 0 },
        { valores: { grupo: 'mulher', peso: '60', naAtual: '115', naAlvo: '125', infusato: 'nacl09' }, valor: 1.3, avisos: 1 },
        { valores: { grupo: 'crianca', peso: '70', naAtual: '120', naAlvo: '120', infusato: 'nacl3' }, faltando: ['O sódio alvo precisa ser maior que o atual'] },
    ],
};
