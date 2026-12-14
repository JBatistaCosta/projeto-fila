// "Calibrar minha voz" (etapa 3 do projeto de melhoria do ditado): o médico diz, do jeito dele, o nome/sigla dos exames mais pedidos; o app compara o
// texto reconhecido com o exame esperado e, onde o microfone errou, sugere o apelido "como me ouve → sigla". Só texto (nunca áudio), local, sem IA.
// Docs: docs/ditado-melhoria-projeto.md.
import { EXAMES_RESULTADO } from '../data/examesResultado.js';
import { normalizarDitado } from './ditado.js';
import { lerTextoResultados } from './resultadosTexto.js';
import { semAcentoVoz } from './apelidosVoz.js';
import { sugerirApelidos } from './aprenderCorrecao.js';

// Os exames mais pedidos (sugestão "a conferir"; o médico pode pular qualquer um).
export const IDS_CALIBRACAO = ['hb', 'ht', 'leuco', 'plaq', 'vcm', 'vhs', 'ferritina', 'vitd', 'b12', 'glicemia', 'hba1c', 'ureia', 'creatinina', 'acido-urico', 'na', 'k', 'ca', 'mg', 'col-total', 'hdl', 'ldl', 'tg', 'tgo', 'tgp', 'fa', 'ggt', 'bt', 'albumina', 'amilase', 'ck', 'pcr', 'tsh', 't4l', 'fan', 'hiv', 'vdrl', 'eas', 'inr', 'ttpa', 'lactato'];

export function itensCalibracao() {
    return IDS_CALIBRACAO.map((id) => EXAMES_RESULTADO.find((e) => e.id === id)).filter(Boolean)
        .map((e) => ({ id: e.id, nome: e.nome, sigla: (e.siglas[0] || e.nome).toLowerCase() }));
}

const idsLidos = (texto) => lerTextoResultados(`${texto} 5`, { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => i.exameId));

/**
 * Compara o que o microfone ouviu (texto BRUTO) com o exame esperado.
 * @returns {{estado:'vazio'|'ok'|'sugerir'|'longo', texto?:string, fala?:string, escrito?:string}}
 */
export function avaliarOuvido(item, ouvido, apelidos = []) {
    const bruto = semAcentoVoz(ouvido);
    if (!bruto) return { estado: 'vazio' };
    const texto = normalizarDitado(ouvido, apelidos).trim();
    const ids = idsLidos(texto);
    if (ids.length === 1 && ids[0] === item.id) return { estado: 'ok', texto };
    if (bruto.length > 40) return { estado: 'longo', texto };
    return { estado: 'sugerir', texto, fala: bruto, escrito: item.sigla };
}

/** Une as tentativas: devolve apelidos {fala, escrito} sem repetir fala; se a mesma fala apareceu para dois exames, não sugere (ambígua). */
export function apelidosDaCalibracao(tentativas) {
    const porFala = new Map();
    for (const t of tentativas) {
        if (t.estado !== 'sugerir') continue;
        const s = porFala.get(t.fala) || new Set(); s.add(t.escrito); porFala.set(t.fala, s);
    }
    return [...porFala].filter(([, s]) => s.size === 1).map(([fala, s]) => ({ fala, escrito: [...s][0] }));
}

// ---- Calibração em 6 frases estratégicas (cada frase cobre um grupo de erro do Vosk). O médico lê a frase do jeito dele; o app mede e sugere apelidos. ----
export const FRASES_CALIBRACAO = [
    { id: 'hemograma', titulo: 'Hemograma com decimais', mostra: 'Hemoglobina 13,2. Hematócrito 38,5. VCM 89.', escrito: 'hemoglobina 13,2 hematocrito 38,5 vcm 89', cobre: 'nomes longos, "vírgula", conectivo "e"' },
    { id: 'milhares', titulo: 'Números grandes', mostra: 'Leucócitos 9.670. Plaquetas 250.000.', escrito: 'leucocitos 9670 plaquetas 250000', cobre: '"mil", "e", centenas' },
    { id: 'siglas', titulo: 'Siglas soletradas', mostra: 'TSH 2,5. T4 livre 1,2. TGO 30. TGP 28.', escrito: 'tsh 2,5 t4 livre 1,2 tgo 30 tgp 28', cobre: 'letras (tê, ésse, agá, gê, ó…) e o 4 de T4' },
    { id: 'bioquimica', titulo: 'Bioquímica comum', mostra: 'Glicemia 92. Creatinina 0,8. Ureia 35. Potássio 4,1.', escrito: 'glicemia 92 creatinina 0,8 ureia 35 potassio 4,1', cobre: 'zero vírgula, números de 2 dígitos' },
    { id: 'apelidos', titulo: 'Nomes que você abrevia', mostra: 'Ferritina 45. Vitamina D 28. Vitamina B12 400. HbA1c 5,9. PCR 3,2.', escrito: 'ferritina 45 vit d 28 b12 400 hba1c 5,9 pcr 3,2', cobre: 'os nomes que o modelo não conhece' },
    { id: 'titulos', titulo: 'Títulos e frações', mostra: 'FAN 1/160 (diga "um sobre cento e sessenta"). VDRL 1/8. INR 1,1.', escrito: 'fan 1/160 vdrl 1/8 inr 1,1', cobre: '"sobre"/"barra" e siglas curtas' },
];

const itensDe = (texto) => lerTextoResultados(texto, { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => ({ id: i.exameId, valor: String(i.valor ?? i.texto ?? '') })));

/**
 * Mede uma frase: quantos exames+valores saíram certos e que apelidos resolveriam as trocas de palavra.
 * @returns {{estado:'vazio'|'ok'|'parcial', certos:number, total:number, texto:string, sugestoes:Array<{fala:string,escrito:string}>, valoresErrados:number}}
 */
export function avaliarFrase(frase, ouvido, apelidos = []) {
    const bruto = semAcentoVoz(ouvido);
    const esperados = itensDe(frase.escrito);
    if (!bruto) return { estado: 'vazio', certos: 0, total: esperados.length, texto: '', sugestoes: [], valoresErrados: 0 };
    const texto = normalizarDitado(ouvido, apelidos).trim();
    const lidos = itensDe(texto);
    const chave = (i) => `${i.id}=${i.valor}`;
    const tem = new Set(lidos.map(chave));
    const certos = esperados.filter((i) => tem.has(chave(i))).length;
    const idsLidos = new Set(lidos.map((i) => i.id));
    const valoresErrados = esperados.filter((i) => idsLidos.has(i.id) && !tem.has(chave(i))).length;
    const sugestoes = certos === esperados.length ? [] : sugerirApelidos(texto, frase.escrito, apelidos);
    return { estado: certos === esperados.length ? 'ok' : 'parcial', certos, total: esperados.length, texto, sugestoes, valoresErrados };
}

/** Une as sugestões de todas as frases, sem repetir fala e descartando fala que apareceu com duas escritas diferentes. */
export function apelidosDasFrases(resultados) {
    return apelidosDaCalibracao(resultados.flatMap((r) => (r.sugestoes || []).map((s) => ({ estado: 'sugerir', fala: s.fala, escrito: s.escrito }))));
}

/** Arquivo para o médico enviar ao João (só texto: falas e contagens, nunca áudio nem paciente). */
export function exportarCalibracao(resultados) {
    return JSON.stringify({ versao: 1, frases: FRASES_CALIBRACAO.map((f, i) => ({ id: f.id, certos: resultados[i]?.certos ?? null, total: resultados[i]?.total ?? null, ouvido: resultados[i]?.texto ?? '' })), apelidos: apelidosDasFrases(resultados.filter(Boolean)) }, null, 1);
}
