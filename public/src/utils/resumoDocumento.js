// Resumo estruturado de um documento enviado por link (lista em texto, mostrada na página do paciente além do PDF).
// Funções puras; o servidor valida de novo (functions/envioLinks.js, validarResumo). Testes: resumoDocumento.test.mjs.
import { nomeCompletoExame, textoContraste } from './nomeExame.js';
import { medDisplayLines, NOME_RECEITA } from './medDisplay.js';

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Exames de laboratório ou de imagem: um item por exame; indicação, CID e observações viram notas. */
export function resumoDeExames(tipo, request = {}) {   // mesmo título para laboratório e imagem: o documento é "Solicitação de exames"
    const imagem = tipo === 'imagem';
    const itens = (request.exams || []).map((e) => {
        if (!imagem) return { t: limpa(e.name), d: limpa(e.observation) };
        const lado = e.side && e.side !== 'N/A' ? e.side : '';
        const inc = (e.incidences || []).length ? `Incidências: ${e.incidences.join(', ')}` : '';
        const contraste = textoContraste(e);
        return { t: [e.modality === 'TC' || e.modality === 'RNM' || e.modality === 'RX' || e.modality === 'USG' ? '' : e.modality, nomeCompletoExame(e)].filter(Boolean).map(limpa).join(' '), d: [lado, inc, contraste, limpa(e.observation)].filter(Boolean).join(' · ') };
    }).filter((i) => i.t);
    const notas = [
        request.urgencia === 'urgente' ? { r: 'Urgência', v: 'Urgente' } : null,
        request.cid ? { r: 'CID-10', v: limpa(request.cid) } : null,
        request.justification ? { r: imagem ? 'Justificativa' : 'Indicação clínica', v: limpa(request.justification) } : null,
        request.obs ? { r: 'Observações de coleta', v: limpa(request.obs) } : null,
        request.observacaoGeral ? { r: 'Observações', v: limpa(request.observacaoGeral) } : null,
    ].filter(Boolean);
    return { titulo: 'Exames solicitados', itens, notas };
}

/** Receita: um item por medicamento (nome, posologia, quantidade); observações viram itens sem quantidade. */
export function resumoDeReceita(items = []) {
    const lista = [];
    for (const it of items) {
        if (it?.isObs) {
            const t = limpa(it.name), d = limpa(it.usage);
            if (t || d) lista.push({ t: t || 'Observação', d: t ? d : d });
            continue;
        }
        const nome = limpa(medDisplayLines(it.display, it.name, NOME_RECEITA).title) || limpa(it.name);
        if (nome) lista.push({ t: nome, d: limpa(it.usage), q: limpa(it.total) });
    }
    return { titulo: 'Medicamentos prescritos', itens: lista, notas: [] };
}
