// Ligação do catálogo de Resultados (data/examesResultado.js) com o catálogo TUSS de laboratório (data/examesLabTuss.js, ANS).
// `c` = código(s) TUSS; `t` = 'proprio' (o exame tem código próprio) ou 'pacote' (o resultado sai de um pedido maior, ex.: hemograma completo).
// Só entram códigos que existem no catálogo TUSS do app (teste confere nome e código). Sem código = não existe item equivalente (ex.: valores calculados).
// "a conferir" pelo João. Busca em todo o TUSS: `buscarTussLab`.
import { LAB_CATALOGO, LAB_FREQUENTES } from './examesLabTuss.js';

const P = (c) => ({ c: [].concat(c), t: 'proprio' });
const K = (c) => ({ c: [].concat(c), t: 'pacote' });
const HEMO = '40304361', GASO = '40302016', EAS = '40311210';

export const TUSS_POR_EXAME = {
    hb: P('40304345'), ht: P('40304337'), hm: P('40319113'), leuco: P('40304418'), reti: P('40304558'), vhs: P('40304370'),
    vcm: K(HEMO), hcm: K(HEMO), chcm: K(HEMO), rdw: K(HEMO), bast: K(HEMO), seg: K(HEMO), eos: K(HEMO), baso: K(HEMO), linf: K(HEMO), mono: K(HEMO), plaq: K(HEMO), 'neut-total': K(HEMO), blastos: K(HEMO), promielocitos: K(HEMO), mielocitos: K(HEMO), metamielocitos: K(HEMO), 'linf-atip': K(HEMO), 'cel-atip': K(HEMO), plasmocitos: K(HEMO),
    ferro: P('40301842'), ferritina: P('40316270'), tibc: P('40301427'), 'sat-transf': P('40321231'), b12: P('40316572'), vitd: P('40302830'),
    inr: P('40304590'), tp: P('40304590'), ttpa: P('40304639'), 'ttpa-rel': K('40304639'), fibrinogenio: P('40304264'), ddimero: P('40304906'),
    glicemia: P('40302040'), hba1c: P('40302733'), insulina: P('40316360'),
    ureia: P('40302580'), creatinina: P('40301630'), 'acido-urico': P('40301150'), na: P('40302423'), k: P('40302318'), cl: P('40301559'),
    ca: P('40301400'), cai: P('40301419'), mg: P('40302237'), fosforo: P('40301931'), pth: P('40316424'),
    'col-total': P('40301605'), hdl: P('40301583'), ldl: P('40301591'), tg: P('40302547'),
    tgo: P('40302504'), tgp: P('40302512'), fa: P('40301885'), ggt: P('40301990'), bt: P('40301397'), bd: P('40301397'), bi: P('40301397'),
    albumina: P('40301222'), 'prot-total': P('40302377'), ldh: P('40301729'), amilase: P('40301281'), lipase: P('40302199'), ck: P('40301648'), 'ck-mb': P('40301656'),
    troponina: P('40302571'), bnp: P('40302776'), 'nt-probnp': P('40302776'),
    pcr: P('40308391'), procalcitonina: P('40302687'), lactato: P('40301109'),
    ph: K(GASO), pco2: K(GASO), po2: K(GASO), hco3: K(GASO), be: K(GASO), sato2: K(GASO),
    tsh: P('40316521'), t4l: P('40316491'), t3: P('40316556'), 'anti-tpo': P('40316157'), cortisol: P('40316190'), fsh: P('40316289'), lh: P('40316335'),
    prolactina: P('40316416'), testosterona: P('40316513'), estradiol: P('40316246'), bhcg: P('40305767'),
    eas: P(EAS), urocultura: P('40310213'),
    'urina-aspecto': K(EAS), 'urina-cor': K(EAS), 'urina-densidade': K(EAS), 'urina-ph': K(EAS), 'urina-proteina': K(EAS), 'urina-glicose': K(EAS), 'urina-cetonas': K(EAS),
    'urina-bilirrubina': K(EAS), 'urina-urobilinogenio': K(EAS), 'urina-sangue': K(EAS), 'urina-nitrito': K(EAS), 'urina-leuco': K(EAS), 'urina-hemacias': K(EAS),
    'urina-celulas': K(EAS), 'urina-cilindros': K(EAS), 'urina-cristais': K(EAS), 'urina-bacterias': K(EAS), 'urina-muco': K(EAS),
    hiv: P('40307182'), vdrl: P('40307760'), hbsag: P('40307018'), 'anti-hcv': P('40307026'), 'toxo-igg': P('40307824'), 'toxo-igm': P('40307832'),
    'rubeola-igg': P('40307697'), 'rubeola-igm': P('40307700'), ns1: P('40324192'), 'coombs-ind': P('40304884'), tipagem: P('40304299'),
    fan: P('40306852'), fr: P('40306860'), 'anti-ccp': P('40308804'), c3: P('40306704'), c4: P('40306712'), 'anti-dna': P('40306062'),
    'anti-ro': P('40306119'), 'anti-la': P('40306089'), anca: P(['40306402', '40306410']), aslo: P('40306445'),
    alfa1: P('40301249'), iga: P('40307220'), 'antitg-iga': P('40308553'), calprotectina: P('40323986'),
};

let _todos = null;
/** Todo o TUSS de laboratório do app: Map código → { codigo, nome }. */
export function todosTussLab() {
    if (_todos) return _todos;
    _todos = new Map();
    for (const g of LAB_FREQUENTES) for (const r of g[1]) _todos.set(r[0], { codigo: r[0], nome: r[1] });
    for (const r of LAB_CATALOGO) if (!_todos.has(r[0])) _todos.set(r[0], { codigo: r[0], nome: r[1] });
    return _todos;
}

export const tussDoExame = (exameId) => TUSS_POR_EXAME[exameId] || null;
export const nomeTuss = (codigo) => todosTussLab().get(codigo)?.nome || '';
export const ehCodigoTuss = (c) => /^\d{8}$/.test(String(c || ''));

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca no TUSS inteiro (todas as palavras, sem acento) ou pelo código; os que já têm exame no catálogo de Resultados vêm de lá, então ficam de fora. */
export function buscarTussLab(termo, limite = 6, { semMapeados = true } = {}) {
    const palavras = norm(termo).split(/\s+/).filter(Boolean);
    if (!palavras.length) return [];
    const mapeados = new Set(semMapeados ? Object.values(TUSS_POR_EXAME).filter((v) => v.t === 'proprio').flatMap((v) => v.c) : []);
    const achados = [];
    for (const r of todosTussLab().values()) {
        if (mapeados.has(r.codigo)) continue;
        const n = norm(r.nome);
        if (r.codigo === termo.trim() || palavras.every((p) => n.includes(p))) achados.push({ ...r, p: (n.startsWith(palavras[0]) ? 0 : 1) + n.length / 1000 });
    }
    return achados.sort((a, b) => a.p - b.p).slice(0, limite);
}
