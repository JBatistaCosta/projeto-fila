// src/ui/CidSearch.js
// Campo de pesquisa de CID-10 do item da receita (mesmo comportamento do formulário do prontuário):
// digite o código (J18, a001) ou palavras (pneumonia viral), escolha na lista e o CID fica como um "chip".
// Só mexe no DOM; a busca é injetada (`search`), então não depende do Firebase.
//
// Markup esperado (ver PrescriptionView.js): #input-med-cid, #med-cid-dropdown, #med-cid-chip, #med-cid-suggest.

import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { isValidCid10 } from '../utils/receitaRules.js';
import { formatCid } from '../utils/cid10.js';

/**
 * @param {HTMLElement} root
 * @param {{ search: (term: string) => Promise<Array<{code: string, name: string}>>, getSuggestions?: () => Array<{code: string, name: string}> }} cfg
 *   getSuggestions: diagnósticos do atendimento (atalhos de um clique).
 */
export function bindCidSearch(root, { search, getSuggestions = () => [] } = {}) {
    const input = root.querySelector('#input-med-cid');
    const dropdown = root.querySelector('#med-cid-dropdown');
    const chip = root.querySelector('#med-cid-chip');
    const suggest = root.querySelector('#med-cid-suggest');
    if (!input || !dropdown || !chip) {
        const none = () => null;
        return { getValue: none, setValue: none, clear: none, markInvalid: none, refreshSuggestions: none, text: () => '' };
    }

    let selected = null;      // { code, name }
    let timer = null;
    let seq = 0;              // ignora respostas de buscas antigas

    const closeList = () => dropdown.classList.add('hidden');

    function renderChip() {
        input.classList.toggle('hidden', !!selected);
        chip.innerHTML = selected
            ? `<span class="inline-flex items-center gap-2 px-2 py-1 rounded border border-purple-300 bg-purple-50 text-purple-800 text-sm">
                   <span class="font-mono font-bold">${esc(selected.code)}</span>${selected.name ? `<span>${esc(selected.name)}</span>` : ''}
                   <button type="button" data-cid-clear class="font-bold text-purple-400 hover:text-red-600" title="Trocar o CID-10" aria-label="Remover CID-10">✕</button>
               </span>`
            : '';
        chip.classList.toggle('hidden', !selected);
        renderSuggestions();
    }

    function renderSuggestions() {
        if (!suggest) return;
        const list = (getSuggestions() || []).filter(d => d?.code && (!selected || selected.code !== d.code));
        suggest.classList.toggle('hidden', selected !== null || list.length === 0);
        suggest.innerHTML = list.length
            ? `<span class="text-[10px] text-gray-500">Do atendimento:</span> ` + list.map((d, i) =>
                `<button type="button" data-cid-sug="${i}" class="text-[11px] px-1.5 py-0.5 rounded border border-purple-200 bg-white text-purple-700 hover:bg-purple-50" title="${esc(d.name || '')}"><b class="font-mono">${esc(d.code)}</b>${d.name ? ' ' + esc(String(d.name).slice(0, 28)) : ''}</button>`).join(' ')
            : '';
    }

    function choose(cid) {
        selected = { code: String(cid.code).toUpperCase(), name: cid.name || '' };
        input.value = '';
        closeList();
        input.classList.remove('border-red-400');
        renderChip();
    }

    function showResults(rows) {
        if (!rows.length) {
            dropdown.innerHTML = '<div class="px-3 py-2 text-gray-400 text-xs">Nenhum resultado. Para usar só o código, digite-o completo (ex.: E29.1).</div>';
        } else {
            dropdown.innerHTML = '';
            rows.forEach((r) => {
                const el = document.createElement('div');
                el.className = 'px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 text-xs';
                el.innerHTML = `<span class="font-mono font-bold text-blue-600">${esc(r.code)}</span> <span class="ml-1 text-gray-700">${esc(r.name)}</span>`;
                el.onmousedown = (e) => { e.preventDefault(); choose(r); };   // mousedown: antes do blur do campo
                dropdown.appendChild(el);
            });
        }
        dropdown.classList.remove('hidden');
    }

    input.addEventListener('input', () => {
        input.value = input.value;               // mantém o que foi digitado (busca por palavras)
        input.classList.remove('border-red-400');
        clearTimeout(timer);
        const term = input.value.trim();
        if (term.length < 3) { closeList(); return; }
        timer = setTimeout(async () => {
            const mine = ++seq;
            try {
                const rows = await search(term);
                if (mine === seq) showResults(rows || []);
            } catch (err) {
                console.error('[CID-10] Erro na busca:', err);
                if (mine === seq) { dropdown.innerHTML = '<div class="px-3 py-2 text-red-500 text-xs">Não foi possível buscar agora. Digite o código completo (ex.: E29.1).</div>'; dropdown.classList.remove('hidden'); }
            }
        }, 300);
    });
    input.addEventListener('blur', () => setTimeout(closeList, 150));
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeList(); });

    chip.addEventListener('click', (e) => {
        if (e.target.closest('[data-cid-clear]')) { selected = null; renderChip(); input.focus(); }
    });
    suggest?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cid-sug]');
        if (b) choose(getSuggestions()[Number(b.dataset.cidSug)]);
    });

    renderChip();

    return {
        /** CID escolhido na lista; se só foi digitado um código completo e válido (J45, E29.1), vale como CID sem nome. */
        getValue() {
            if (selected) return { ...selected };
            const typed = input.value.trim().toUpperCase();
            return typed && isValidCid10(typed) ? { code: typed, name: '' } : null;
        },
        /** Texto digitado sem escolha (para avisar "escolha na lista"). */
        text: () => (selected ? '' : input.value.trim()),
        setValue(cid) {
            selected = cid?.code ? { code: String(cid.code).toUpperCase(), name: cid.name || '' } : null;
            input.value = '';
            closeList();
            renderChip();
        },
        clear() { this.setValue(null); },
        markInvalid() { input.classList.add('border-red-400'); input.focus(); },
        refreshSuggestions: renderSuggestions,
        format: () => formatCid(selected),
    };
}
