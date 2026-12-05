import { f, act, CAMPOS_ACT, GRUPOS_ACT, comum } from '../../utils/reposicaoEletrolitos.js';
const deficit = (v) => act(v) * (v.na / 140 - 1);
export default {
    ...comum({ especialidades: ['clinica_medica', 'urgencia', 'nefrologia'] }),
    id: 'repos-agua-livre',
    nome: 'Hipernatremia: déficit de água livre',
    finalidade: 'Estimar o déficit de água livre (L) para trazer o sódio sérico a 140 mEq/L, pela água corporal total.',
    populacao: 'Adultos e crianças com hipernatremia (sódio acima de 145 mEq/L).',
    naoUsarSe: [
        'É só o déficit de água: não inclui perdas contínuas nem a velocidade de correção, que seguem o protocolo do serviço (a queda do sódio deve ser gradual).',
        'Em hipovolemia grave a prioridade é restaurar volume; esta conta não cobre isso.',
    ],
    campos: [...CAMPOS_ACT, { id: 'na', rotulo: 'Sódio sérico atual', tipo: 'numero', unidade: 'mEq/L', min: 146, max: 200, passo: 1 }],
    calcular: (v) => deficit(v),
    casasDecimais: 1,
    unidadeResultado: 'L',
    formatarValor: (x) => `${f(x)} L de água livre`,
    extras: (v) => [
        { rotulo: 'Água corporal total', texto: `${f(act(v))} L (${GRUPOS_ACT[v.grupo].frac * 100}% de ${f(v.peso)} kg)` },
        { rotulo: 'Conta', texto: `${f(act(v))} × (${f(v.na, 0)} ÷ 140 − 1)` },
    ],
    fontes: [
        { citacao: 'Adrogué HJ, Madias NE. Hypernatremia. N Engl J Med 2000;342(20):1493-1499.', link: 'https://doi.org/10.1056/NEJM200005183422006' },
    ],
    revisao: [{ id: 'formula', rotulo: 'Fórmula e alvo', descricao: 'Déficit = água corporal total × (Na/140 − 1). A fórmula e o alvo de 140 mEq/L vieram de conhecimento geral; o texto do artigo não foi lido.' }],
    casosTeste: [
        { valores: { grupo: 'crianca', peso: '70', na: '160' }, valor: 6 },
        { valores: { grupo: 'idosa', peso: '60', na: '154' }, valor: 2.7 },
    ],
};
