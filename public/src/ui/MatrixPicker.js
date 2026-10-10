// src/ui/MatrixPicker.js
// Botão que abre uma matriz de opções (não uma lista) para escolher um valor, ligado a um input oculto.
// Usado pela unidade do campo Total da receita. Só mexe no DOM (sem Firebase).
//
// Markup esperado (ver `posPicker` / `posMatrix` em PrescriptionView.js):
//   <button data-pos-picker="kind" data-placeholder="..."><span data-pos-picker-label></span></button>
//   <input type="hidden" id="hiddenId">
//   <div data-pos-matrix="kind" class="hidden"><button data-pos-option="kind" data-value="..."></button>...</div>

const ACTIVE = ['bg-blue-600', 'text-white', 'border-blue-600'];
const IDLE = ['bg-white', 'text-gray-700', 'border-gray-300', 'hover:bg-blue-50'];

const setClasses = (btn, on) => {
    btn.classList.remove(...(on ? IDLE : ACTIVE));
    btn.classList.add(...(on ? ACTIVE : IDLE));
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
};

/**
 * @param {HTMLElement} root  elemento que contém o botão, a matriz e o input oculto
 * @param {{ kind: string, hiddenId: string, onChange?: () => void }} cfg
 * @returns {{ refresh: () => void, close: () => void }}
 */
export function bindMatrixPicker(root, { kind, hiddenId, onChange } = {}) {
    const hidden = root.querySelector('#' + hiddenId);
    const trigger = root.querySelector(`[data-pos-picker="${kind}"]`);
    const matrix = root.querySelector(`[data-pos-matrix="${kind}"]`);
    if (!hidden || !trigger || !matrix) return { refresh() {}, close() {} };

    const options = () => [...matrix.querySelectorAll(`[data-pos-option="${kind}"]`)];

    function close() {
        matrix.classList.add('hidden');
        matrix.style.display = '';
        trigger.setAttribute('aria-expanded', 'false');
    }

    function open() {
        matrix.classList.remove('hidden');
        matrix.style.display = 'grid';
        trigger.setAttribute('aria-expanded', 'true');
    }

    /** Atualiza o rótulo do botão e o destaque da opção marcada. */
    function refresh() {
        const value = hidden.value || '';
        const opt = value ? options().find(o => o.dataset.value === value) : null;
        trigger.querySelector('[data-pos-picker-label]').textContent = opt ? opt.textContent : trigger.dataset.placeholder;
        setClasses(trigger, !!value);
        options().forEach(o => setClasses(o, !!value && o.dataset.value === value));
    }

    root.addEventListener('click', (e) => {
        if (e.target.closest(`[data-pos-picker="${kind}"]`)) {
            if (trigger.disabled) return;
            const wasClosed = matrix.classList.contains('hidden');
            if (wasClosed) open(); else close();
            return;
        }
        const option = e.target.closest(`[data-pos-option="${kind}"]`);
        if (option && matrix.contains(option)) {
            hidden.value = hidden.value === option.dataset.value ? '' : option.dataset.value;
            close();
            refresh();
            onChange?.();
            return;
        }
        // clique em qualquer outro lugar do modal fecha a matriz aberta
        close();
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    // O modal grava `#input-med-unit.value` direto (sugestão de unidade, editar item, limpar...): o rótulo do botão acompanha
    if (!Object.getOwnPropertyDescriptor(hidden, 'value')) {
        const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        Object.defineProperty(hidden, 'value', {
            configurable: true,
            get() { return native.get.call(this); },
            set(v) { native.set.call(this, v); refresh(); },
        });
    }

    refresh();
    return { refresh, close };
}
