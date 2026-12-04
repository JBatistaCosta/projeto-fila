// Antes de imprimir o esquema do tratamento: o médico confere/edita "para que serve" de cada medicamento.
// Já vem sugerido pela classe terapêutica do catálogo (utils/finalidadeClasse.js), sempre editável; nada é gravado.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { finalidadeSugerida } from '../utils/finalidadeClasse.js';
import { aprimorarCampoData, primeiraDataInvalida } from './CampoData.js';
import { Toast } from './toast.js';

/**
 * itens: [{ nome, finalidade (já digitada), cuidados (já digitado), classe (catalog.therapeutic_class) }]
 * aoImprimir(finalidades: string[], rodape: {retorno:'AAAA-MM-DD'|'', exames:string}) recebe um texto por item, na mesma ordem. Devolve a função de fechar.
 */
export function abrirPlanoDialog(itens = [], aoImprimir = () => {}) {
    const ov = document.createElement('div');
    ov.id = 'plano-overlay';
    ov.className = 'fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-3';
    const linhas = itens.map((it, i) => {
        const sug = finalidadeSugerida(it.classe);
        const valor = it.finalidade || sug;
        return `<div class="px-3 py-2">
          <div class="text-sm font-bold text-gray-800">${esc(it.nome)}</div>
          <input data-fin="${i}" maxlength="80" value="${esc(valor)}" placeholder="Para que serve (ex.: para a pressão)" class="mt-1 w-full text-sm border border-gray-300 rounded px-2 py-1.5">
          <input data-cui="${i}" maxlength="120" value="${esc(it.cuidados || '')}" placeholder="Cuidados (opcional; ex.: evitar sol, tomar com água)" class="mt-1 w-full text-sm border border-gray-300 rounded px-2 py-1.5">
          ${!it.finalidade && sug ? '<div class="text-[11px] text-indigo-600 mt-0.5">Sugestão automática pela classe do medicamento: confira.</div>' : ''}
        </div>`;
    }).join('');
    ov.innerHTML = `
      <div class="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col">
        <div class="flex items-center justify-between border-b px-4 py-3 bg-indigo-50 rounded-t-xl">
          <div><div class="font-black text-gray-800">🗓️ Esquema do tratamento</div><div class="text-[11px] text-gray-500">Folha para o paciente. Escreva para que serve cada medicamento e, se quiser, o retorno e os exames (tudo opcional); só aparece no esquema, não na receita.</div></div>
          <button type="button" id="plano-x" class="text-gray-400 hover:text-gray-700 text-xl px-2" title="Fechar">✕</button>
        </div>
        <div class="overflow-y-auto">
          <div class="divide-y">${linhas}</div>
          <div class="px-3 py-3 border-t bg-gray-50">
            <label class="flex items-center gap-2 text-sm text-gray-800 mb-3"><input type="checkbox" class="sw" id="plano-grande"> Letra maior (para idosos; pode ocupar mais de uma folha)</label>
            <div class="text-sm font-bold text-gray-800">Rodapé do esquema (opcional)</div>
            <label class="block text-xs text-gray-600 mt-2">Retorno (data)</label>
            <div class="max-w-[220px]"><input type="date" id="plano-retorno" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5"></div>
            <label class="block text-xs text-gray-600 mt-2" for="plano-exames">Exames para levar na volta</label>
            <textarea id="plano-exames" rows="2" maxlength="300" placeholder="Ex.: hemograma, glicemia de jejum" class="w-full text-sm border border-gray-300 rounded px-2 py-1.5"></textarea>
          </div>
        </div>
        <div class="flex justify-end gap-2 border-t px-4 py-3 bg-gray-50 rounded-b-xl">
          <button type="button" id="plano-cancel" class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium">Cancelar</button>
          <button type="button" id="plano-imprimir" class="px-5 py-2 bg-indigo-700 text-white font-bold rounded-lg shadow hover:bg-indigo-800">🖨️ IMPRIMIR ESQUEMA</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    aprimorarCampoData(ov.querySelector('#plano-retorno'));   // data de retorno: futuro vale
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', onKey, true);
    ov.querySelector('#plano-x').onclick = fechar;
    ov.querySelector('#plano-cancel').onclick = fechar;
    ov.querySelector('#plano-imprimir').onclick = () => {
        const erro = primeiraDataInvalida(ov);
        if (erro) { Toast.error(erro); return; }
        const vals = itens.map((_, i) => ov.querySelector(`[data-fin="${i}"]`).value.trim());
        const cuidados = itens.map((_, i) => ov.querySelector(`[data-cui="${i}"]`).value.trim());
        const rodape = { retorno: ov.querySelector('#plano-retorno').value || '', exames: ov.querySelector('#plano-exames').value.trim(), letraGrande: ov.querySelector('#plano-grande').checked, cuidados };
        fechar();
        aoImprimir(vals, rodape);
    };
    ov.querySelector('[data-fin]')?.focus();
    return fechar;
}
