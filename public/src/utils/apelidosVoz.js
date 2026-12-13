// Apelidos do ditado: "como eu falo" → "o que entra na barra" (ex.: "tireoide" → "tsh t4 livre", "agá bê" → "hb"). Ficam só neste navegador
// (localStorage), sem dado de paciente. Só regras de texto, sem IA e sem rede. Docs: docs/resultados-laboratoriais-plano.md ("Ditado por voz").
const CHAVE = 'res_apelidos_voz';
export const MAX_APELIDOS = 200;

export const semAcentoVoz = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Lista limpa: fala (sem acento, minúscula, até 40; `exibir` guarda a grafia com acento), escrito (até 80), sem repetir a fala, até 200 itens. */
export function validarApelidos(lista, max = MAX_APELIDOS) {
    const vistos = new Set(), saida = [];
    for (const a of Array.isArray(lista) ? lista : []) {
        const fala = semAcentoVoz(a?.fala).slice(0, 40).trim(), escrito = String(a?.escrito || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (!fala || !escrito || vistos.has(fala) || saida.length >= max) continue;
        vistos.add(fala); saida.push({ fala, escrito, exibir: String(a.exibir || a.fala).replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40) });
    }
    return saida;
}

export function carregarApelidos() { try { return validarApelidos(JSON.parse(localStorage.getItem(CHAVE) || '[]')); } catch { return []; } }
export function salvarApelidos(lista) { const l = validarApelidos(lista); try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { /* sem armazenamento: vale só nesta tela */ } return l; }

/** Troca, no texto já sem acento e em minúsculas, cada fala apelidada pelo escrito (a frase mais longa primeiro, palavra inteira). */
export function aplicarApelidos(texto, lista, max = MAX_APELIDOS) {
    let t = ` ${texto} `;
    for (const a of [...validarApelidos(lista, max)].sort((x, y) => y.fala.length - x.fala.length)) {
        t = t.split(` ${a.fala} `).join(` ${a.escrito} `).split(` ${a.fala} `).join(` ${a.escrito} `);   // duas passadas: apelidos colados ("a b" "a b")
    }
    return t.replace(/\s+/g, ' ').trim();
}
