// "Aprender com a minha correção" (etapa 2 do projeto de melhoria do ditado): compara o texto que o ditado pôs na barra com o texto final
// (depois que o médico corrigiu) e sugere apelidos "como o microfone me ouve → como eu quis escrever". Só regras de texto, sem IA e sem rede.
// Só olha palavras (números nunca viram apelido). Docs: docs/ditado-melhoria-projeto.md.
import { semAcentoVoz } from './apelidosVoz.js';

const toks = (s) => semAcentoVoz(s).split(' ').filter(Boolean);
const ehNumero = (w) => /^\d+$/.test(w);

/** Diferenças por palavra (LCS): devolve trechos { apagados:[...], inseridos:[...] } onde o médico trocou palavras. */
function trocas(a, b) {
    const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const saida = []; let i = 0, j = 0, ap = [], ins = [];
    const fecha = () => { if (ap.length || ins.length) saida.push({ apagados: ap, inseridos: ins }); ap = []; ins = []; };
    while (i < n || j < m) {
        if (i < n && j < m && a[i] === b[j]) { fecha(); i++; j++; }
        else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) { ap.push(a[i]); i++; }
        else { ins.push(b[j]); j++; }
    }
    fecha();
    return saida;
}

/**
 * @param {string} ditado texto que o ditado colocou na barra (já normalizado)
 * @param {string} final texto da barra quando o médico confirmou
 * @param {Array<{fala:string}>} jaTem apelidos que já existem (não sugere de novo)
 * @returns {Array<{fala:string, escrito:string}>} até 3 sugestões
 */
export function sugerirApelidos(ditado, final, jaTem = []) {
    const a = toks(ditado), b = toks(final);
    if (!a.length || !b.length) return [];
    const tem = new Set(jaTem.map((x) => semAcentoVoz(x.fala)));
    const vistos = new Set(), saida = [];
    for (const t of trocas(a, b)) {
        const { apagados, inseridos } = t;
        if (!apagados.length || !inseridos.length || apagados.length > 3 || inseridos.length > 4) continue;
        if (apagados.some(ehNumero) || inseridos.some(ehNumero) && inseridos.every(ehNumero)) continue;   // número trocado por número: não é apelido
        const fala = apagados.join(' '), escrito = inseridos.join(' ');
        if (fala === escrito || tem.has(fala) || vistos.has(fala)) continue;
        vistos.add(fala); saida.push({ fala, escrito });
        if (saida.length >= 3) break;
    }
    return saida;
}

// Contadores só neste navegador (números, nunca texto): quantos ditados foram aplicados e quantos tiveram correção de palavras.
const CHAVE = 'res_ditado_stats';
export function lerStats() { try { const o = JSON.parse(localStorage.getItem(CHAVE) || '{}'); return { ditados: Number(o.ditados) || 0, corrigidos: Number(o.corrigidos) || 0 }; } catch { return { ditados: 0, corrigidos: 0 }; } }
export function contarDitado(houveCorrecao) { const s = lerStats(); s.ditados += 1; if (houveCorrecao) s.corrigidos += 1; try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch { /* sem armazenamento */ } return s; }
