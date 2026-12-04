// Horários escritos na barra de comando: relógio ("às 8h", "às 8h30", "08:00") e antes/depois de refeição específica
// ("antes café", "apos almoço", "antes 30min almoço"). Vira um token único (hora:08:30, antes30:almoco) para o resto da leitura
// não separar as palavras, e depois volta a frase ("às 8h30", "30 min antes do almoço"). Só texto; nada é calculado. Sem Firebase.
const REF = { cafe: 'café da manhã', almoco: 'almoço', jantar: 'jantar' };
const HORA = /^hora:(\d{2}):(\d{2})$/;
const REFEICAO = /^(antes|apos)(\d*):(cafe|almoco|jantar)$/;

/** Recebe o texto já sem acento e em minúsculas ("às" = "as"). Não mexe em "8h", "8/8h": relógio exige "as" antes ou ":". */
export function unificaHorarios(t) {
    const hora = (h, m) => (Number(h) <= 23 && Number(m || 0) <= 59 ? ` hora:${String(h).padStart(2, '0')}:${String(m || '00').padStart(2, '0')} ` : null);
    return String(t)
        // "às 8h, 14h e 20h": os horários seguintes herdam o "às"
        .replace(/\bas\s+(\d{1,2}h(?:\d{2})?)((?:\s*(?:,|\be\b)\s*\d{1,2}h(?:\d{2})?)+)/g, (m, a, resto) => `as ${a} ${resto.split(/\s*(?:,|\be\b)\s*/).filter(Boolean).map((x) => `e as ${x}`).join(' ')}`)
        .replace(/\bas\s+(\d{1,2})\s*h\s*(\d{2})?(?!\d)/g, (x, h, m) => hora(h, m) || x)
        .replace(/(?<![\d:])(\d{1,2}):(\d{2})(?!\d)/g, (x, h, m) => hora(h, m) || x)
        .replace(/\b(antes|apos|pos)\s+(?:de\s+|do\s+|da\s+)?(?:(\d{1,3})\s*(?:min|minutos?)\s+(?:de\s+|do\s+|da\s+)?)?(cafe|almoco|jantar)\b/g,
            (x, qual, min, ref) => ` ${qual === 'antes' ? 'antes' : 'apos'}${min || ''}:${ref} `);
}

export const ehTokenHorario = (t) => HORA.test(t) || REFEICAO.test(t);

/** Token → frase impressa ("às 8h30", "30 min antes do almoço", "após o jantar"). */
export function fraseHorario(t) {
    let m = t.match(HORA);
    if (m) return `às ${Number(m[1])}h${m[2] === '00' ? '' : m[2]}`;
    m = t.match(REFEICAO);
    if (m) {
        const [, qual, min, ref] = m;
        const alvo = REF[ref], pre = min ? `${min} min ` : '';
        return qual === 'antes' ? `${pre}antes do ${alvo}` : `${pre}após o ${alvo}`;
    }
    return t;
}
