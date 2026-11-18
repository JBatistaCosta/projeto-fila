// Interpretação e máscara de datas digitadas/coladas (dd/mm/aaaa). Sem DOM: testado em campoData.test.mjs.
// A data guardada continua AAAA-MM-DD (o mesmo de sempre); aqui só se lê o que a pessoa digitou ou colou.

const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const diasNoMes = (m, a) => [31, (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const p2 = (n) => String(n).padStart(2, '0');

/**
 * Confere dia/mês/ano. Nunca aceita data impossível (mês 13, 30/02, 29/02 em ano comum).
 * `nascimento`: não aceita data futura nem antes de 1900. Outras datas: futuro permitido (até 2100).
 */
export function validarDMA(d, m, a, { nascimento = false, hoje = hojeISO() } = {}) {
    if (!(m >= 1 && m <= 12)) return { erro: `Mês ${p2(m)} não existe (use 01 a 12).` };
    if (!(d >= 1 && d <= diasNoMes(m, a))) return { erro: `O mês ${p2(m)}/${a} não tem dia ${p2(d)}.` };
    if (a < 1900 || a > 2100) return { erro: 'Ano fora do esperado (1900 a 2100).' };
    const iso = `${a}-${p2(m)}-${p2(d)}`;
    if (nascimento && iso > hoje) return { erro: 'A data de nascimento não pode ser no futuro.' };
    return { iso };
}

/**
 * Lê o texto de um campo de data. Aceita: 22/09/1985, 22-09-1985, 22.09.1985, 22 09 1985, 22091985, 1985-09-22 e dia/mês de 1 dígito (2/9/1985).
 * Ano de 2 dígitos só com `final: true` (ao sair do campo ou colar): nascimento usa o século que não cai no futuro.
 * Devolve { estado: 'vazio' | 'incompleto' | 'ok' | 'erro', iso?, texto?, msg? }.
 */
export function interpretarData(texto, { nascimento = false, final = false, hoje = hojeISO() } = {}) {
    const t = String(texto ?? '').trim();
    if (!t) return { estado: 'vazio' };
    let d; let m; let a;
    let g = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    if (g) { a = +g[1]; m = +g[2]; d = +g[3]; }
    else if ((g = /^(\d{1,2})[\/\-. ]+(\d{1,2})[\/\-. ]+(\d{2}|\d{4})$/.exec(t))) {
        d = +g[1]; m = +g[2]; a = +g[3];
        if (g[3].length === 2) {
            if (!final) return { estado: 'incompleto' };
            const yy = a; const atual = +hoje.slice(2, 4);
            a = nascimento ? (yy > atual ? 1900 + yy : 2000 + yy) : 2000 + yy;
        }
    } else if ((g = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) { d = +g[1]; m = +g[2]; a = +g[3]; }
    else if (final && (g = /^(\d{2})(\d{2})(\d{2})$/.exec(t))) {
        d = +g[1]; m = +g[2]; const yy = +g[3]; const atual = +hoje.slice(2, 4);
        a = nascimento ? (yy > atual ? 1900 + yy : 2000 + yy) : 2000 + yy;
    } else {
        return /^[\d\/\-. ]*$/.test(t) ? (final ? { estado: 'erro', msg: 'Data incompleta: use dia/mês/ano (ex.: 22/09/1985).' } : { estado: 'incompleto' })
            : { estado: 'erro', msg: 'Use só números e barras (ex.: 22/09/1985).' };
    }
    const r = validarDMA(d, m, a, { nascimento, hoje });
    if (r.erro) return { estado: 'erro', msg: r.erro };
    return { estado: 'ok', iso: r.iso, texto: `${p2(d)}/${p2(m)}/${a}` };
}

/** Máscara ao digitar: só dígitos viram dd/mm/aaaa sozinho; se a pessoa digita as barras, respeita (2/9/1985). */
export function mascararData(texto) {
    const t = String(texto ?? '').replace(/[^\d\/\-. ]/g, '');
    if (/[\/\-. ]/.test(t)) {
        const partes = t.split(/[\/\-. ]+/).filter((x, k) => x !== '' || k === 0);
        const lim = [2, 2, 4];
        const saida = [];
        let sobra = '';
        for (let k = 0; k < 3 && (k < partes.length || sobra); k++) {
            let p = sobra + (partes[k] ?? '');
            sobra = '';
            if (k < 2 && p.length > lim[k]) { sobra = p.slice(lim[k]); p = p.slice(0, lim[k]); }
            saida.push(p.slice(0, lim[k]));
        }
        return saida.join('/') + (/[\/\-. ]$/.test(t) && saida.length < 3 ? '/' : '');
    }
    const d = t.slice(0, 8);
    return d.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2})\/(\d{2})(\d)/, '$1/$2/$3');
}

/** AAAA-MM-DD → dd/mm/aaaa (vazio se não for data). */
export function isoParaTexto(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
