// Lista de partes da posologia composta (fases, ciclo, dias do mês, doses por horário) logo abaixo da barra de comando.
// Cada parte pode ser editada nos blocos: "Editar" leva a parte aos blocos; "Salvar parte" refaz o texto e o total do item todo.
// A lógica (texto, total) fica em utils/partesPosologia.js; esta tela só desenha e chama o que o módulo da receita passa.
import { descreverPartes } from '../utils/partesPosologia.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * @param {HTMLElement} root
 * @param {{ getEstado: () => (object|null), onEditar: (i: number) => void, onSalvar: (i: number) => void, onCancelar: () => void }} o
 */
export function bindPartesPosologia(root, { getEstado, onEditar, onSalvar, onCancelar }) {
    const host = root.querySelector('#partes-host');
    let editando = null;
    let somenteLeitura = false;

    function render() {
        if (!host) return;
        const e = getEstado();
        if (!e) { host.innerHTML = ''; editando = null; return; }
        const linhas = descreverPartes(e);
        host.innerHTML = `<div class="border border-indigo-200 bg-indigo-50 rounded p-2 text-xs">
            <div class="font-bold text-indigo-800 mb-1">Partes desta posologia (${linhas.length}) <span class="font-normal text-indigo-700">· o texto acima tem todas; os blocos editam uma parte por vez</span></div>
            ${linhas.map((l, i) => `<div class="flex items-center gap-2 py-0.5 ${editando === i ? 'bg-white rounded px-1 ring-1 ring-indigo-400' : ''}">
                <b class="shrink-0">${esc(l.rotulo)}</b><span class="flex-1 text-gray-700">${esc(l.texto)}</span>
                ${somenteLeitura ? '' : editando === i
        ? `<button type="button" data-salvar="${i}" class="px-2 py-0.5 rounded bg-indigo-600 text-white font-semibold">Salvar parte</button><button type="button" data-cancelar class="px-2 py-0.5 rounded border border-gray-300">Cancelar</button>`
        : `<button type="button" data-editar="${i}" class="px-2 py-0.5 rounded border border-indigo-300 text-indigo-700 font-semibold">Editar nos blocos</button>`}
            </div>`).join('')}
            ${editando != null ? '<div class="mt-1 text-[11px] text-indigo-800">Os blocos abaixo estão mostrando a parte marcada. Ao salvar, o texto e o total do item inteiro são refeitos.</div>' : ''}
        </div>`;
    }

    host?.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.editar != null) { editando = Number(b.dataset.editar); onEditar(editando); render(); }
        else if (b.dataset.salvar != null) { onSalvar(Number(b.dataset.salvar)); }
        else if (b.hasAttribute('data-cancelar')) { editando = null; onCancelar(); render(); }
    });

    return { refresh: render, fim() { editando = null; render(); }, setReadOnly(v) { somenteLeitura = !!v; render(); } };
}
