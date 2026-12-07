// src/utils/bulasmedBatch.js
// Lote "devagar" do BulasMed: escolhe quais medicamentos processar e roda um por vez, com pausa,
// teto de custo e parada em caso de erros seguidos. Módulo puro (a tela injeta as funções).
import { bulasmedUrlPorApresentacao } from './bulasmed.js';

/** Um medicamento por grupo de princípio ativo (a extração vale para o grupo todo), ainda sem extração do BulasMed. */
export function pickCandidates(profiles, index, prefixo, variantes = {}, { soPorUrl = false } = {}) {
    const vistos = new Set();
    const urlsVistas = new Set();   // fichas sem grupo (Singulair x3) apontam para a mesma bula: paga-se uma vez só
    const out = [];
    for (const p of profiles) {
        const chave = p.substance_group_id || p.id;
        if (!soPorUrl && vistos.has(chave)) continue;
        const cmed = p.cmed || {};
        const nomes = cmed.product_type === 'generico' ? [cmed.name, cmed.trade_name] : [cmed.trade_name, cmed.name];
        const dica = [cmed.presentation, cmed.concentration, cmed.form, cmed.name].filter(Boolean).join(' ');
        const url = bulasmedUrlPorApresentacao(index, variantes, prefixo, nomes, dica);
        const ext = p.bula_extraction;
        if (ext && (ext.status === 'processing' || ext.status === 'ready_review' || ext.source?.type === 'bulasmed')) {
            vistos.add(chave);
            if (url) urlsVistas.add(url);
            continue;
        }
        if (!url || urlsVistas.has(url)) continue;
        vistos.add(chave);
        urlsVistas.add(url);
        out.push({ medId: p.id, url, nome: cmed.trade_name || cmed.name || p.id });
    }
    return out;
}

/**
 * Roda a lista em ordem. Para quando: acaba o limite, passa do teto de custo, o usuário pede
 * para parar ou ocorrem `maxConsecutiveErrors` erros seguidos (sinal de bloqueio ou de falha geral).
 */
export async function runBatch({
    candidates, extract, limit = 10, pauseMs = 5000, maxCostBrl = 1, maxConsecutiveErrors = 3,
    shouldStop = () => false, onProgress = () => {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
    const sum = { done: 0, errors: 0, costBrl: 0, stoppedBecause: 'fim da lista', items: [] };
    let seguidos = 0;
    for (const c of candidates.slice(0, limit)) {
        if (shouldStop()) { sum.stoppedBecause = 'parado por você'; break; }
        if (sum.costBrl >= maxCostBrl) { sum.stoppedBecause = 'teto de custo atingido'; break; }
        try {
            const r = await extract(c.medId, c.url);
            sum.done += 1; seguidos = 0;
            sum.costBrl += Number(r?.cost_brl || 0);
            sum.items.push({ ...c, ok: true, cost_brl: Number(r?.cost_brl || 0), bula_date: r?.bula_date || null });
        } catch (err) {
            sum.errors += 1; seguidos += 1;
            sum.items.push({ ...c, ok: false, error: err?.message || String(err) });
            if (seguidos >= maxConsecutiveErrors) { sum.stoppedBecause = `${seguidos} erros seguidos`; onProgress(sum, c); break; }
        }
        onProgress(sum, c);
        await sleep(pauseMs);
    }
    if (sum.stoppedBecause === 'fim da lista' && candidates.length > limit) sum.stoppedBecause = 'limite do lote';
    return sum;
}
