// src/ui/PrintDocumentsDialog.js
// Tela "Documentos desta prescrição": mostra como a receita será dividida (um documento por tipo de receituário),
// deixa escolher em QUAL receita cada medicamento fica (botão Separar com números 1 | 2 | ..., ou arrastando),
// mover itens de tipo no modo manual e escolher quais documentos imprimir. Só DOM (sem Firebase).
// A lógica de agrupamento está em utils/receitaGroups.js.

import { buildDocuments, allowedTargets, assignSheet, splitAll, mergeAll, normalizeSheets, GROUP_BY_KEY } from '../utils/receitaGroups.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'pd-styles';
const STYLES = `
.pd-overlay{position:fixed;inset:0;z-index:120;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.pd-card{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35);width:100%;max-width:760px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;font-size:13px;color:#1e293b}
.pd-head{padding:14px 18px;border-bottom:1px solid #e2e8f0}
.pd-head h3{margin:0;font-size:17px;font-weight:700}
.pd-head p{margin:2px 0 0;color:#64748b;font-size:12px}
.pd-qr{padding:8px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;flex-direction:column;gap:2px}
.pd-qr label{font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px}
.pd-qr span{color:#64748b;font-size:11.5px;margin-left:22px}
.pd-tools{display:flex;align-items:center;gap:10px;margin-top:8px}
.pd-tools label{font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px}
.pd-body{padding:12px 18px;overflow-y:auto;min-height:0;flex:1 1 auto;display:flex;flex-direction:column;gap:10px}
.pd-body>*{flex-shrink:0}
.pd-doc{border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#fff;transition:opacity .15s,outline-color .15s}
.pd-doc.off{opacity:.55}
.pd-dh{display:flex;align-items:center;gap:8px;padding:7px 10px;font-weight:700;flex-wrap:wrap}
.pd-dh .sp{flex:1}
.pd-dh .meta{font-weight:400;font-size:11px;opacity:.8}
.pd-dh label{display:flex;align-items:center;gap:5px;font-weight:700;font-size:12px;cursor:pointer}
.pd-note{padding:4px 10px;background:#fffbeb;color:#92400e;font-size:11px;border-bottom:1px solid #fde68a}
.pd-it{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid #f1f5f9;background:#fff}
.pd-it .grip{cursor:grab;color:#94a3b8;font-size:15px;line-height:1;user-select:none}
.pd-it[draggable="true"]:active .grip{cursor:grabbing}
.pd-it .nm{flex:1;min-width:0}
.pd-it .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pd-it .qt{color:#475569;font-size:11px;white-space:nowrap}
.pd-it.dragging{opacity:.4}
.pd-sel{border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:2px 6px;font-size:12px;max-width:200px}
.pd-nums{display:inline-flex;align-items:center;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#fff}
.pd-nums button{border:0;border-left:1px solid #e2e8f0;background:#fff;color:#64748b;min-width:26px;padding:2px 7px;font-size:12px;cursor:pointer}
.pd-nums button:first-child{border-left:0}
.pd-nums button:hover{background:#eff6ff}
.pd-nums button.on{font-weight:900;background:#2563eb;color:#fff;cursor:default}
.pd-act{border:1px solid currentColor;background:#fff;color:inherit;border-radius:6px;padding:1px 8px;font-size:11px;font-weight:700;cursor:pointer}
.pd-act.on{background:currentColor}
.pd-act.on span{color:#fff}
.pd-zone{display:none;border:2px dashed #93c5fd;border-radius:10px;padding:12px;text-align:center;color:#1d4ed8;font-weight:700;background:#f8fbff}
.pd-zone.show{display:block}
.pd-zone.hot{background:#dbeafe;border-color:#2563eb}
.pd-dragging .pd-doc.pd-target{outline:2px dashed #2563eb;outline-offset:-2px;background:#f8fbff}
.pd-dragging .pd-doc.pd-target.hot{background:#dbeafe}
.pd-dragging .pd-doc.pd-nodrop{opacity:.4}
.pd-foot{padding:12px 18px;border-top:1px solid #e2e8f0;display:flex;align-items:center;gap:10px}
.pd-foot .sum{flex:1;color:#64748b;font-size:12px}
.pd-btn{padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-weight:700;cursor:pointer}
.pd-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.pd-btn:disabled{opacity:.45;cursor:default}
.pd-warn{background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;border-radius:8px;padding:6px 10px;font-size:12px}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {object[]} items  itens da receita (medicamentos e observações)
 * @param {{locais?: {id:string,nome:string}[], localId?: string}} [opcoes] locais do médico (só com 2 ou mais aparece o seletor de local)
 * @returns {Promise<Array|null>} documentos escolhidos para imprimir (formato de buildDocuments) ou null se cancelou
 */
const QR_KEY = 'receitaImprimirComQr';
function readWithQr() { try { return localStorage.getItem(QR_KEY) !== '0'; } catch { return true; } }
function saveWithQr(v) { try { localStorage.setItem(QR_KEY, v ? '1' : '0'); } catch { /* sem armazenamento: só vale nesta tela */ } }

export function openPrintDocumentsDialog(items, { locais = [], localId = '' } = {}) {
    ensureStyles();
    return new Promise((resolve) => {
        let manual = false;
        let localSel = locais.some(l => l.id === localId) ? localId : (locais[0]?.id || '');   // local cujo cabeçalho sai na receita
        let withQr = readWithQr();             // imprimir com QR de verificação (lembra a última escolha)
        let overrides = {};
        let sheets = {};                       // { índice do medicamento: nº da receita dentro do tipo }
        const splitOpen = new Set();           // tipos com os números 1 | 2 | ... visíveis
        const off = new Set();                 // documentos desmarcados (id do documento)
        let drag = null;                       // { idx, key } enquanto arrasta
        let dropped = false;                   // o soltar já foi tratado (o dragend não precisa redesenhar)
        let fx = null;                         // animação a rodar depois do próximo desenho: { idx, newId, from: {x,y} }

        const root = document.createElement('div');
        root.className = 'pd-overlay';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', 'Documentos desta prescrição');
        document.body.appendChild(root);

        const close = (value) => { root.remove(); document.removeEventListener('keydown', onKey); resolve(value); };
        const onKey = (e) => { if (e.key === 'Escape') close(null); };
        document.addEventListener('keydown', onKey);

        const docsNow = () => buildDocuments(items, overrides, sheets);
        const chosen = () => docsNow().filter(d => !off.has(d.id));
        const setSheets = (next) => { sheets = next; off.clear(); };

        // ── desenho ──────────────────────────────────────────────────────────
        function render() {
            const docs = docsNow();
            const moved = Object.keys(overrides).length;
            const sel = docs.filter(d => !off.has(d.id));
            root.innerHTML = `<div class="pd-card">
                <div class="pd-head">
                    <h3>Documentos desta prescrição</h3>
                    <p>Cada tipo de receita sai em um documento separado, com 2 vias. Use <b>Separar</b> para escolher a receita de cada medicamento, ou arraste.</p>
                    <div class="pd-tools"><label><input type="checkbox" data-pd="manual" ${manual ? 'checked' : ''}> Agrupamento manual</label>
                        <span style="color:#64748b;font-size:11px">${manual ? 'Escolha em qual tipo de documento cada medicamento vai.' : 'Automático, pelo tipo de receita de cada medicamento.'}</span></div>
                </div>
                ${locais.length > 1 ? `<div class="pd-qr" style="border-top:0;border-bottom:1px solid #e2e8f0"><label style="cursor:default">Local do cabeçalho
                    <select class="pd-sel" style="max-width:340px" data-pd="local" aria-label="Local de atendimento do cabeçalho da receita">${locais.map(l => `<option value="${esc(l.id)}" ${l.id === localSel ? 'selected' : ''}>${esc(l.nome || 'Local sem nome')}</option>`).join('')}</select></label>
                    <span>Endereço, telefones e logotipos do cabeçalho desta receita. Vale também para as próximas, como o "Em uso" do cadastro.</span></div>` : ''}
                <div class="pd-body" data-pd-body>
                    ${moved ? `<div class="pd-warn">Agrupamento manual: ${moved} medicamento(s) movido(s) para um tipo diferente do automático.</div>` : ''}
                    ${bodyHtml(docs) || '<div style="color:#64748b">Nenhum medicamento na receita.</div>'}
                </div>
                <div class="pd-qr"><label><input type="checkbox" data-pd="qr" ${withQr ? 'checked' : ''}> Imprimir com QR de verificação</label>
                    <span>${withQr
                        ? 'O sistema registra o documento e imprime QR e código. Sem assinatura digital, a receita só vale com a assinatura manuscrita do médico.'
                        : 'Sai só o papel, para assinar de próprio punho (sem QR e sem registro de verificação).'}</span></div>
                <div class="pd-foot">
                    <span class="sum">${docs.length} documento(s) · ${sel.length} selecionado(s)</span>
                    <button type="button" class="pd-btn" data-pd="cancel">Cancelar</button>
                    <button type="button" class="pd-btn primary" data-pd="print" ${sel.length ? '' : 'disabled'}>Imprimir ${sel.length} documento(s)</button>
                </div></div>`;
            runFx();
        }

        function bodyHtml(docs) {
            const keys = [...new Set(docs.map(d => d.key))];
            return keys.map((k) => {
                const group = docs.filter(d => d.key === k);
                const medCount = group.reduce((n, d) => n + d.items.filter(i => !i.isObs).length, 0);
                return group.map(d => docHtml(d, group, medCount)).join('') +
                    `<div class="pd-zone" data-zone="${k}">＋ Solte aqui para criar uma nova receita de ${esc(GROUP_BY_KEY[k].label)}</div>`;
            }).join('');
        }

        function docHtml(d, group, groupMeds) {
            const g = GROUP_BY_KEY[d.key];
            const meds = d.items.filter(i => !i.isObs);
            const open = splitOpen.has(d.key);
            const first = d.sheet === 1;
            const buttons = first && groupMeds >= 2
                ? `<button type="button" class="pd-act" data-pd="split" data-key="${d.key}" aria-pressed="${open}" title="Escolher em qual receita cada medicamento deste tipo fica">${open ? 'Fechar números' : 'Separar'}</button>`
                  + (open ? `<button type="button" class="pd-act" data-pd="splitall" data-key="${d.key}" title="Cada medicamento em uma receita">Separar todos</button>` : '')
                  + (d.sheetCount > 1 ? `<button type="button" class="pd-act" data-pd="mergeall" data-key="${d.key}" title="Todos os medicamentos deste tipo na mesma receita">Juntar tudo</button>` : '')
                : '';
            const rows = d.items.map((it) => {
                if (it.isObs) return `<div class="pd-it" style="padding-left:34px"><span class="nm"><i style="color:#64748b;font-size:11px">obs.: ${esc(it.usage)}</i></span></div>`;
                const idx = items.indexOf(it);
                const select = manual
                    ? `<select class="pd-sel" data-pd="move" data-idx="${idx}" aria-label="Mudar o tipo de ${esc(it.name)}">${allowedTargets(it).map(t => `<option value="${t.key}" ${t.key === d.key ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>`
                    : '';
                const nums = open ? numsHtml(idx, d, meds.length) : '';
                return `<div class="pd-it" draggable="true" data-row="${idx}" data-key="${d.key}">
                    <span class="grip" aria-hidden="true" title="Arraste para outra receita do mesmo tipo, ou para fora para criar uma nova">⠿</span>
                    <span class="nm"><b>${esc(it.name)}</b></span><span class="qt">${esc(it.total || '')}</span>${select}${nums}</div>`;
            }).join('');
            return `<div class="pd-doc ${off.has(d.id) ? 'off' : ''}" data-doc="${d.id}" data-key="${d.key}" data-sheet="${d.sheet}">
                <div class="pd-dh" style="background:${g.bg};color:${g.color}">
                    <span>${esc(g.label)}${d.sheetCount > 1 ? ` · receita ${d.sheet} de ${d.sheetCount}` : ''}</span><span class="meta">${meds.length} medicamento(s) · 2 vias</span><span class="sp"></span>
                    ${buttons}
                    <label><input type="checkbox" data-pd="toggle" data-key="${d.id}" ${off.has(d.id) ? '' : 'checked'}> Imprimir</label>
                </div>
                ${g.note ? `<div class="pd-note">${esc(g.note)}</div>` : ''}
                ${rows}</div>`;
        }

        /** 1 | 2 | ... | +  (a receita atual em negrito); "+" só aparece se o medicamento não for o único da sua receita. */
        function numsHtml(idx, d, medsInThisSheet) {
            const k = d.sheetCount;
            const btns = Array.from({ length: k }, (_, i) => i + 1).map(n =>
                `<button type="button" data-pd="num" data-idx="${idx}" data-n="${n}" class="${n === d.sheet ? 'on' : ''}" aria-pressed="${n === d.sheet}" aria-label="Receita ${n}${n === d.sheet ? ' (atual)' : ''}" ${n === d.sheet ? 'tabindex="-1"' : ''}>${n}</button>`).join('');
            const plus = medsInThisSheet > 1 || k === 1
                ? `<button type="button" data-pd="num" data-idx="${idx}" data-n="new" aria-label="Nova receita com este medicamento" title="Nova receita com este medicamento">+</button>` : '';
            return `<span class="pd-nums" role="group" aria-label="Receita deste medicamento">${btns}${plus}</span>`;
        }

        // ── animações (Web Animations API) ──────────────────────────────────
        function runFx() {
            if (!fx) return;
            const { idx, newId, from } = fx;
            fx = null;
            const row = root.querySelector(`[data-row="${idx}"]`);
            if (row && row.animate) row.animate([{ background: '#bfdbfe' }, { background: '#ffffff' }], { duration: 800, easing: 'ease-out' });
            const card = newId ? root.querySelector(`[data-doc="${CSS.escape(newId)}"]`) : null;
            if (card && card.animate && !reducedMotion()) {
                const r = card.getBoundingClientRect();
                const dx = (from?.x ?? r.left + r.width / 2) - (r.left + r.width / 2);
                const dy = (from?.y ?? r.top) - (r.top + r.height / 2);
                card.animate([
                    { transform: `translate(${dx}px, ${dy}px) scale(.45)`, opacity: 0, boxShadow: '0 0 0 3px #2563eb' },
                    { transform: 'translate(0,0) scale(1)', opacity: 1, boxShadow: '0 0 0 3px #2563eb', offset: .75 },
                    { transform: 'translate(0,0) scale(1)', opacity: 1, boxShadow: '0 0 0 0 rgba(37,99,235,0)' },
                ], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' });
            }
        }

        // ── ações ────────────────────────────────────────────────────────────
        function moveTo(idx, target, from) {
            const before = docsNow().map(d => d.id);
            const next = assignSheet(items, overrides, sheets, idx, target);
            setSheets(next);
            const after = docsNow();
            const doc = after.find(d => d.items.includes(items[idx]));
            const created = doc && !before.includes(doc.id) ? doc.id : null;
            if (doc && doc.sheetCount > 1) splitOpen.add(doc.key);
            fx = { idx, newId: created, from };
            render();
        }

        root.addEventListener('click', (e) => {
            if (e.target === root) return close(null);
            const b = e.target.closest('[data-pd]');
            if (!b) return;
            const act = b.dataset.pd;
            if (act === 'cancel') close(null);
            else if (act === 'print' && !b.disabled) close({ documents: chosen(), withQr, localId: localSel });
            else if (act === 'split') { const k = b.dataset.key; if (splitOpen.has(k)) splitOpen.delete(k); else splitOpen.add(k); render(); }
            else if (act === 'splitall') { setSheets(splitAll(items, overrides, sheets, b.dataset.key)); splitOpen.add(b.dataset.key); render(); }
            else if (act === 'mergeall') { setSheets(mergeAll(items, overrides, sheets, b.dataset.key)); render(); }
            else if (act === 'num') {
                const r = b.getBoundingClientRect();
                const n = b.dataset.n === 'new' ? 'new' : Number(b.dataset.n);
                moveTo(Number(b.dataset.idx), n, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
            }
        });

        root.addEventListener('change', (e) => {
            const el = e.target.closest('[data-pd]');
            if (!el) return;
            if (el.dataset.pd === 'local') { localSel = el.value; return; }
            if (el.dataset.pd === 'qr') { withQr = el.checked; saveWithQr(withQr); render(); return; }
            if (el.dataset.pd === 'manual') {
                manual = el.checked;
                if (!manual) { overrides = {}; setSheets(normalizeSheets(items, overrides, sheets)); }       // voltar ao automático desfaz as mudanças de tipo
                render();
            } else if (el.dataset.pd === 'toggle') {
                if (el.checked) off.delete(el.dataset.key); else off.add(el.dataset.key);
                render();
            } else if (el.dataset.pd === 'move') {
                const idx = Number(el.dataset.idx);
                overrides = { ...overrides, [idx]: el.value };
                const natural = buildDocuments([items[idx]], {})[0]?.key;
                if (natural === el.value) { const { [idx]: _drop, ...rest } = overrides; overrides = rest; }
                const { [idx]: _s, ...restSheets } = sheets;                                               // mudou de tipo: volta à receita 1 do novo tipo
                setSheets(normalizeSheets(items, overrides, restSheets));
                render();
            }
        });

        // ── arrastar e soltar (HTML5) ───────────────────────────────────────
        const docOf = (el) => el?.closest?.('.pd-doc') || null;
        const zoneOf = (el) => el?.closest?.('.pd-zone') || null;

        root.addEventListener('dragstart', (e) => {
            const row = e.target.closest?.('[data-row]');
            if (!row) return;
            drag = { idx: Number(row.dataset.row), key: row.dataset.key };
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(drag.idx));
            // mexer no DOM DENTRO do dragstart pode cancelar o arrasto no Chrome: os realces entram logo depois
            const ownDoc = docOf(row).dataset.doc;
            const key = drag.key;
            const groupMeds = docsNow().filter(d => d.key === key).reduce((n, d) => n + d.items.filter(i => !i.isObs).length, 0);
            setTimeout(() => {
                if (!drag) return;
                row.classList.add('dragging');
                root.classList.add('pd-dragging');
                root.querySelectorAll('.pd-doc').forEach((d) => {
                    const same = d.dataset.key === key;
                    d.classList.toggle('pd-target', same && d.dataset.doc !== ownDoc);
                    d.classList.toggle('pd-nodrop', !same);
                });
                if (groupMeds >= 2) root.querySelector(`.pd-zone[data-zone="${key}"]`)?.classList.add('show');
            }, 0);
        });

        root.addEventListener('dragover', (e) => {
            if (!drag) return;
            const doc = docOf(e.target);
            root.querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
            if (doc) {
                const ok = doc.dataset.key === drag.key && doc.classList.contains('pd-target');
                if (ok) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; doc.classList.add('hot'); }
                else e.dataTransfer.dropEffect = 'none';
                return;
            }
            e.preventDefault();                       // fora das receitas: cria uma nova
            e.dataTransfer.dropEffect = 'move';
            zoneOf(e.target)?.classList.add('hot');
        });

        root.addEventListener('drop', (e) => {
            if (!drag) return;
            const d = drag; drag = null; dropped = true;
            const doc = docOf(e.target);
            const from = { x: e.clientX, y: e.clientY };
            if (doc) {
                e.preventDefault();
                if (doc.dataset.key === d.key && doc.classList.contains('pd-target')) moveTo(d.idx, Number(doc.dataset.sheet), from);
                else render();
                return;
            }
            e.preventDefault();
            const groupMeds = docsNow().filter(x => x.key === d.key).reduce((n, x) => n + x.items.filter(i => !i.isObs).length, 0);
            if (groupMeds >= 2) moveTo(d.idx, 'new', from); else render();
        });

        root.addEventListener('dragend', () => {
            drag = null;
            root.classList.remove('pd-dragging');
            if (!dropped) render();                  // arrasto cancelado (Esc ou soltou numa área recusada): limpa os realces
            dropped = false;
        });

        render();
        root.querySelector('[data-pd="print"]')?.focus();
    });
}
