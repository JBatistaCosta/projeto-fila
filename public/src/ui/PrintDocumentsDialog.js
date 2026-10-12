// src/ui/PrintDocumentsDialog.js
// Tela "Documentos desta prescrição": mostra como a receita será dividida (um documento por tipo de receituário),
// deixa mover itens no modo manual e escolher quais documentos imprimir. Só DOM (sem Firebase).
// A lógica de agrupamento está em utils/receitaGroups.js.

import { buildDocuments, allowedTargets, GROUP_BY_KEY } from '../utils/receitaGroups.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'pd-styles';
const STYLES = `
.pd-overlay{position:fixed;inset:0;z-index:120;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.pd-card{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35);width:100%;max-width:720px;max-height:92vh;display:flex;flex-direction:column;font-size:13px;color:#1e293b}
.pd-head{padding:14px 18px;border-bottom:1px solid #e2e8f0}
.pd-head h3{margin:0;font-size:17px;font-weight:700}
.pd-head p{margin:2px 0 0;color:#64748b;font-size:12px}
.pd-tools{display:flex;align-items:center;gap:10px;margin-top:8px}
.pd-tools label{font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px}
.pd-body{padding:12px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}
.pd-doc{border:1px solid #cbd5e1;border-radius:10px;overflow:hidden}
.pd-doc.off{opacity:.55}
.pd-dh{display:flex;align-items:center;gap:8px;padding:7px 10px;font-weight:700}
.pd-dh .sp{flex:1}
.pd-dh .meta{font-weight:400;font-size:11px;opacity:.8}
.pd-dh label{display:flex;align-items:center;gap:5px;font-weight:700;font-size:12px;cursor:pointer}
.pd-note{padding:4px 10px;background:#fffbeb;color:#92400e;font-size:11px;border-bottom:1px solid #fde68a}
.pd-it{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid #f1f5f9}
.pd-it .nm{flex:1;min-width:0}
.pd-it .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pd-it .nm i{display:block;color:#64748b;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pd-it .qt{color:#475569;font-size:11px;white-space:nowrap}
.pd-sel{border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:2px 6px;font-size:12px;max-width:200px}
.pd-foot{padding:12px 18px;border-top:1px solid #e2e8f0;display:flex;align-items:center;gap:10px}
.pd-foot .sum{flex:1;color:#64748b;font-size:12px}
.pd-btn{padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-weight:700;cursor:pointer}
.pd-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.pd-btn:disabled{opacity:.45;cursor:default}
.pd-act{border:1px solid currentColor;background:#fff;color:inherit;border-radius:6px;padding:1px 8px;font-size:11px;font-weight:700;cursor:pointer}
.pd-sheet{border:1px solid #cbd5e1;background:#fff;color:#475569;border-radius:6px;padding:1px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap}
.pd-sheet.on{background:#2563eb;border-color:#2563eb;color:#fff}
.pd-warn{background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;border-radius:8px;padding:6px 10px;font-size:12px}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

/**
 * @param {object[]} items  itens da receita (medicamentos e observações)
 * @returns {Promise<Array|null>} documentos escolhidos para imprimir (formato de buildDocuments) ou null se cancelou
 */
export function openPrintDocumentsDialog(items) {
    ensureStyles();
    return new Promise((resolve) => {
        let manual = false;
        let overrides = {};
        let separate = new Set();              // medicamentos (índice) em folha própria
        const off = new Set();                 // documentos desmarcados (id do documento)

        const root = document.createElement('div');
        root.className = 'pd-overlay';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', 'Documentos desta prescrição');
        document.body.appendChild(root);

        const close = (value) => { root.remove(); document.removeEventListener('keydown', onKey); resolve(value); };
        const onKey = (e) => { if (e.key === 'Escape') close(null); };
        document.addEventListener('keydown', onKey);

        const chosen = () => buildDocuments(items, overrides, separate).filter(d => !off.has(d.id));

        function render() {
            const docs = buildDocuments(items, overrides, separate);
            const moved = Object.keys(overrides).length;
            const sel = docs.filter(d => !off.has(d.id));
            root.innerHTML = `<div class="pd-card">
                <div class="pd-head">
                    <h3>Documentos desta prescrição</h3>
                    <p>Cada tipo de receita sai em um documento separado, com 2 vias. Confira e imprima.</p>
                    <div class="pd-tools"><label><input type="checkbox" data-pd="manual" ${manual ? 'checked' : ''}> Agrupamento manual</label>
                        <span style="color:#64748b;font-size:11px">${manual ? 'Escolha em qual documento cada medicamento vai.' : 'Automático, pelo tipo de receita de cada medicamento.'}</span></div>
                </div>
                <div class="pd-body">
                    ${moved ? `<div class="pd-warn">Agrupamento manual: ${moved} medicamento(s) movido(s) para um documento diferente do automático.</div>` : ''}
                    ${docs.map(d => docHtml(d)).join('') || '<div style="color:#64748b">Nenhum medicamento na receita.</div>'}
                </div>
                <div class="pd-foot">
                    <span class="sum">${docs.length} documento(s) · ${sel.length} selecionado(s)</span>
                    <button type="button" class="pd-btn" data-pd="cancel">Cancelar</button>
                    <button type="button" class="pd-btn primary" data-pd="print" ${sel.length ? '' : 'disabled'}>Imprimir ${sel.length} documento(s)</button>
                </div></div>`;
        }

        function docHtml(d) {
            const g = GROUP_BY_KEY[d.key];
            const meds = d.items.filter(i => !i.isObs);
            const rows = d.items.map((it) => {
                if (it.isObs) return `<div class="pd-it" style="padding-left:24px"><span class="nm"><i>obs.: ${esc(it.usage)}</i></span></div>`;
                const idx = items.indexOf(it);
                const on = separate.has(idx);
                // "Folha própria" só faz sentido com 2+ medicamentos no mesmo documento (ou para juntar de volta)
                const sheetBtn = (meds.length > 1 || d.separate)
                    ? `<button type="button" class="pd-sheet ${on ? 'on' : ''}" data-pd="sheet" data-idx="${idx}" aria-pressed="${on}" title="${on ? 'Juntar de volta com os outros medicamentos deste tipo' : 'Imprimir este medicamento em uma folha separada'}">${on ? '✓ Folha própria' : 'Folha própria'}</button>`
                    : '';
                const select = manual
                    ? `<select class="pd-sel" data-pd="move" data-idx="${idx}" aria-label="Mover ${esc(it.name)} para outro documento">${allowedTargets(it).map(t => `<option value="${t.key}" ${t.key === d.key ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>`
                    : '';
                return `<div class="pd-it"><span class="nm"><b>${esc(it.name)}</b></span><span class="qt">${esc(it.total || '')}</span>${select}${sheetBtn}</div>`;
            }).join('');
            const allSep = !d.separate && meds.length > 1
                ? `<button type="button" class="pd-act" data-pd="sepall" data-id="${d.id}" title="Cada medicamento deste tipo em uma folha separada">Separar todos</button>` : '';
            return `<div class="pd-doc ${off.has(d.id) ? 'off' : ''}" data-doc="${d.id}">
                <div class="pd-dh" style="background:${g.bg};color:${g.color}">
                    <span>${esc(g.label)}</span><span class="meta">${d.separate ? 'folha própria · ' : ''}${meds.length} medicamento(s) · 2 vias</span><span class="sp"></span>
                    ${allSep}
                    <label><input type="checkbox" data-pd="toggle" data-key="${d.id}" ${off.has(d.id) ? '' : 'checked'}> Imprimir</label>
                </div>
                ${g.note ? `<div class="pd-note">${esc(g.note)}</div>` : ''}
                ${rows}</div>`;
        }

        root.addEventListener('click', (e) => {
            if (e.target === root) return close(null);
            const b = e.target.closest('[data-pd]');
            if (!b) return;
            if (b.dataset.pd === 'cancel') close(null);
            if (b.dataset.pd === 'print' && !b.disabled) close(chosen());
            if (b.dataset.pd === 'sheet') {
                const idx = Number(b.dataset.idx);
                const next = new Set(separate);
                if (next.has(idx)) next.delete(idx); else next.add(idx);
                separate = next; off.clear(); render();
            }
            if (b.dataset.pd === 'sepall') {
                const d = buildDocuments(items, overrides, separate).find(x => x.id === b.dataset.id);
                if (d) { const next = new Set(separate); d.items.filter(i => !i.isObs).forEach(i => next.add(items.indexOf(i))); separate = next; off.clear(); render(); }
            }
        });
        root.addEventListener('change', (e) => {
            const el = e.target.closest('[data-pd]');
            if (!el) return;
            if (el.dataset.pd === 'manual') {
                manual = el.checked;
                if (!manual) overrides = {};       // voltar ao automático desfaz as mudanças manuais
                render();
            } else if (el.dataset.pd === 'toggle') {
                if (el.checked) off.delete(el.dataset.key); else off.add(el.dataset.key);
                render();
            } else if (el.dataset.pd === 'move') {
                const idx = Number(el.dataset.idx);
                overrides = { ...overrides, [idx]: el.value };
                // volta ao grupo natural? então não é override
                const natural = buildDocuments([items[idx]], {})[0]?.key;
                if (natural === el.value) { const { [idx]: _drop, ...rest } = overrides; overrides = rest; }
                render();
            }
        });

        render();
        root.querySelector('[data-pd="print"]')?.focus();
    });
}
