// "Calibrar minha voz" (etapa 3 do projeto de melhoria do ditado): o médico diz, do jeito dele, o nome/sigla dos exames mais pedidos; o app compara o
// texto reconhecido com o exame esperado e, onde o microfone errou, sugere o apelido "como me ouve → sigla". Só texto (nunca áudio), local, sem IA.
// Docs: docs/ditado-melhoria-projeto.md.
import { EXAMES_RESULTADO } from '../data/examesResultado.js';
import { normalizarDitado } from './ditado.js';
import { lerTextoResultados } from './resultadosTexto.js';
import { semAcentoVoz } from './apelidosVoz.js';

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
