// src/ui/CasesPanel.js
// Painel "Casos": prescrição que muda conforme idade, peso, altura, superfície corporal ou alergia.
//   Caso 1 [condição] → [prescrição];  Caso 2 [condição] → [prescrição];  Caso contrário → [prescrição]
// Só mexe no DOM (sem Firebase); a lógica está em utils/caseLogic.js. A prescrição de cada caso é editada nos MESMOS
// campos da receita (posologia, blocos, total): o painel só guarda/recarrega esses campos ao trocar de caso.
//
// Árvore: cada conjunto fala de UM aspecto; a prescrição de um caso pode ser outro conjunto ("subconjunto").
// A "exceção" é um conjunto que vem antes (botão "Exceção antes de tudo").

import {
    ASPECTS, COMPARATORS, coverageOfNode, analyzeTree, evaluateTree, describeInterval,
} from '../utils/caseLogic.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'cp-styles';
const STYLES = `
.cp-wrap{font-size:12px;color:#334155}
.cp-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px}
.cp-top label{font-weight:700;cursor:pointer}
.cp-hint{color:#64748b;font-size:11px}
.cp-node{border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:8px;margin:6px 0}
.cp-node .cp-node{margin-left:10px;border-style:dashed}
.cp-nodehead{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-weight:700}
.cp-sel,.cp-in{border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:2px 6px;font-size:12px;color:#0f172a}
.cp-in{width:64px;text-align:center}
.cp-in.wide{width:130px;text-align:left}
.cp-case{border:1px solid #bfdbfe;border-left:5px solid #60a5fa;border-radius:8px;background:#f8fbff;padding:6px 8px;margin-top:6px}
.cp-case.otherwise{border-color:#bbf7d0;border-left-color:#4ade80;background:#f7fef9}
.cp-case.active{box-shadow:0 0 0 2px #2563eb55}
.cp-chead{display:flex;align-items:center;gap:6px;font-weight:700;color:#1e3a8a}
.cp-chead .sp{flex:1}
.cp-ic{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:0 6px;cursor:pointer;font-size:12px;line-height:20px}
.cp-ic:disabled{opacity:.4;cursor:default}
.cp-cond{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:5px 0}
.cp-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;border:1px solid #fcd34d;background:#fffbeb}
.cp-join{border:1px solid #c4b5fd;background:#f5f3ff;color:#5b21b6;border-radius:999px;padding:1px 6px;font-weight:700;font-size:11px}
.cp-not{display:inline-flex;align-items:center;gap:2px;font-size:11px;color:#9f1239;font-weight:700}
.cp-add{border:1px dashed #94a3b8;background:#fff;color:#475569;border-radius:999px;padding:1px 9px;cursor:pointer;font-size:11px;font-weight:700}
.cp-then{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px}
.cp-arrow{font-weight:700;color:#2563eb}
.cp-sum{flex:1;min-width:140px;padding:2px 8px;border-radius:6px;background:#f1f5f9;color:#0f172a;font-family:ui-monospace,monospace;font-size:11px;white-space:pre-wrap}
.cp-sum.empty{color:#b45309;background:#fffbeb}
.cp-edit{border:1px solid #93c5fd;background:#fff;color:#1d4ed8;border-radius:6px;padding:1px 8px;font-weight:700;cursor:pointer;font-size:11px}
.cp-edit.on{background:#2563eb;color:#fff;border-color:#2563eb}
.cp-nested-note{font-size:11px;color:#64748b}
.cp-bar{display:flex;height:20px;border-radius:6px;overflow:hidden;border:1px solid #cbd5e1;margin-top:8px}
.cp-seg{display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#14532d;min-width:6px;overflow:hidden;white-space:nowrap}
.cp-seg.covered{background:#86efac}
.cp-seg.overlap{background:repeating-linear-gradient(45deg,#fde68a,#fde68a 4px,#fbbf24 4px,#fbbf24 8px);color:#78350f}
.cp-seg.gap{background:repeating-linear-gradient(45deg,#fff,#fff 4px,#fecaca 4px,#fecaca 8px);color:#991b1b;outline:1px dashed #ef4444;outline-offset:-1px}
.cp-seg.otherwise{background:#bbf7d0;color:#166534;opacity:.7}
.cp-ticks{display:flex;font-size:9px;color:#64748b}
.cp-ticks span{overflow:hidden;white-space:nowrap;text-align:left}
.cp-legend{font-size:10px;color:#64748b;margin-top:2px}
.cp-msgs{margin-top:4px;display:flex;flex-direction:column;gap:2px}
.cp-msg{padding:2px 8px;border-radius:6px;font-size:11px}
.cp-msg.bad{background:#fef2f2;color:#991b1b}
.cp-msg.warn{background:#fffbeb;color:#92400e}
.cp-msg.ok{background:#f0fdf4;color:#166534}
.cp-test{margin-top:8px;padding:6px 8px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe}
.cp-test.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b}
.cp-ro .cp-add,.cp-ro .cp-ic{display:none}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLES;
    document.head.appendChild(s);
}

const fmt = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3, useGrouping: false }).format(n);
const NUM_ASPECTS = Object.keys(ASPECTS).filter(k => ASPECTS[k].kind === 'number');
const OPS = [...COMPARATORS, { op: 'between', label: 'entre' }];

// ── modelo ──────────────────────────────────────────────────────────────────

const emptyRx = () => ({ usage: '', qty: '', unit: '', posology: null });

function newClause(aspect) {
    return ASPECTS[aspect].kind === 'boolean'
        ? { kind: 'allergy', substance: '', not: false }
        : { kind: 'cmp', op: '<', v: '', v2: '', not: false };
}

/** Clausas da interface → condição do caseLogic (E/OU/XOU entre as clausas). */
export function compileCase(aspect, ui) {
    const parts = ui.clauses.map((c) => {
        let cond;
        if (c.kind === 'allergy') cond = { type: 'allergy', substance: c.substance };
        else if (c.op === 'between') cond = { type: 'between', aspect, lo: c.v === '' ? '' : Number(c.v), hi: c.v2 === '' ? '' : Number(c.v2) };
        else cond = { type: 'cmp', aspect, op: c.op, value: c.v === '' ? '' : Number(c.v) };
        return c.not ? { type: 'not', arg: cond } : cond;
    });
    return parts.length === 1 ? parts[0] : { type: ui.joiner, args: parts };
}

function newCase(aspect) {
    const ui = { joiner: 'and', clauses: [newClause(aspect)] };
    return { ui, when: compileCase(aspect, ui), then: { rx: emptyRx() } };
}

export function newNode(aspect) {
    return { aspect, cases: [newCase(aspect)] };
}

const slotsOf = (node) => [
    ...node.cases.map((c, i) => ({ slot: c.then, name: `Caso ${i + 1}` })),
    ...(node.otherwise ? [{ slot: node.otherwise, name: 'Caso contrário' }] : []),
];

function walkSlots(node, fn, prefix = '') {
    slotsOf(node).forEach(({ slot, name }) => {
        const label = prefix ? `${prefix} › ${name}` : name;
        if (slot.node) walkSlots(slot.node, fn, label); else fn(slot, label);
    });
}

const containsSlot = (node, target) => { let f = false; walkSlots(node, (s) => { if (s === target) f = true; }); return f; };

function slotSummary(rx) {
    const t = String(rx?.usage || '').trim();
    if (!t) return '(prescrição vazia: preencha a posologia acima)';
    const total = rx.qty ? ` · Total: ${rx.qty} ${rx.unit || ''}`.trimEnd() : '';
    return (t.length > 110 ? t.slice(0, 107) + '…' : t) + total;
}

// ── painel ──────────────────────────────────────────────────────────────────

/**
 * @param {HTMLElement} root  container da receita (escuta os campos de posologia/total para manter o resumo do caso)
 * @param {{
 *   captureRx: () => { usage: string, qty: string, unit: string, posology: object|null },
 *   loadRx: (rx: object|null) => void,
 *   getPatient: () => object,
 *   showTest?: boolean,  // false: sem o quadro "com os dados deste paciente" (ex.: cadastro do catálogo, sem paciente)
 * }} cfg
 */
export function bindCasesPanel(root, { captureRx, loadRx, getPatient, showTest = true } = {}) {
    const host = root.querySelector('#cases-host');
    if (!host) {
        const none = () => null;
        return { enabled: () => false, getTree: none, setTree: none, clear: none, check: () => ({ ok: true, problems: [], warnings: [] }), evaluate: none, commit: none, setReadOnly: none };
    }
    ensureStyles();

    let tree = null;
    let activeSlot = null;
    let readOnly = false;

    const nodeAt = (path) => {
        let cur = tree;
        for (const t of (path ? path.split('.') : [])) cur = (t === 'o' ? cur.otherwise : cur.cases[Number(t.slice(1))].then).node;
        return cur;
    };
    const slotAt = (addr) => {
        const tokens = addr.split('.');
        const last = tokens.pop();
        const node = nodeAt(tokens.join('.'));
        return last === 'o' ? node.otherwise : node.cases[Number(last.slice(1))].then;
    };

    function commit() {
        if (!tree || !activeSlot || activeSlot.node) return;
        activeSlot.rx = captureRx();
    }

    function firstRxSlot() { let f = null; if (tree) walkSlots(tree, (s) => { if (!f) f = s; }); return f; }

    function activate(slot) {
        commit();
        activeSlot = slot;
        loadRx(slot && !slot.node ? slot.rx : null);
    }

    function ensureActive() {
        if (!tree) { activeSlot = null; return; }
        let found = false;
        walkSlots(tree, (s) => { if (s === activeSlot) found = true; });
        if (!found) activate(firstRxSlot());
    }

    // ── desenho ──────────────────────────────────────────────────────────────
    function clauseHtml(aspect, node, ci, c, j, nClauses, joiner, path) {
        const base = `data-node="${path}" data-i="${ci}" data-j="${j}"`;
        const A = ASPECTS[aspect];
        const notBox = `<label class="cp-not" title="Inverte esta condição (NÃO)"><input type="checkbox" data-act="not" ${base} ${c.not ? 'checked' : ''}>NÃO</label>`;
        let body;
        if (c.kind === 'allergy') {
            body = `alérgico a <input class="cp-in wide" type="text" data-act="substance" ${base} value="${esc(c.substance)}" placeholder="substância">`;
        } else {
            body = `${esc(A.label.toLowerCase())}
                <select class="cp-sel" data-act="op" ${base}>${OPS.map(o => `<option value="${o.op}" ${o.op === c.op ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
                <input class="cp-in" type="text" inputmode="decimal" data-act="val" data-f="v" ${base} value="${esc(c.v)}" placeholder="0">
                ${c.op === 'between' ? `e <input class="cp-in" type="text" inputmode="decimal" data-act="val" data-f="v2" ${base} value="${esc(c.v2)}" placeholder="0">` : ''}
                ${A.unit ? `<span class="cp-hint">${esc(A.unit)}</span>` : ''}`;
        }
        const join = j > 0 ? `<select class="cp-join" data-act="joiner" data-node="${path}" data-i="${ci}" title="Como juntar as condições: E, OU ou XOU (um ou outro, não os dois)">${[['and', 'E'], ['or', 'OU'], ['xor', 'XOU']].map(([v, l]) => `<option value="${v}" ${v === joiner ? 'selected' : ''}>${l}</option>`).join('')}</select>` : '';
        const del = nClauses > 1 ? `<button type="button" class="cp-ic" data-act="del-clause" ${base} title="Remover esta condição">✕</button>` : '';
        return `${join}<span class="cp-chip">${notBox}${body}${del}</span>`;
    }

    function slotHtml(slot, addr) {
        if (slot.node) {
            return `<div class="cp-then"><span class="cp-arrow">→ outro conjunto de casos</span>
                <button type="button" class="cp-ic" data-act="unnest" data-addr="${addr}" title="Voltar a uma prescrição simples (apaga o subconjunto)">↩ prescrição simples</button></div>
                ${nodeHtml(slot.node, addr)}`;
        }
        const on = slot === activeSlot;
        return `<div class="cp-then"><span class="cp-arrow">→</span>
            <span class="cp-sum ${String(slot.rx?.usage || '').trim() ? '' : 'empty'}" data-sum="${addr}">${esc(slotSummary(on ? captureRx() : slot.rx))}</span>
            <button type="button" class="cp-edit ${on ? 'on' : ''}" data-act="edit" data-addr="${addr}" title="Carrega esta prescrição nos campos acima para editar">${on ? '✏️ editando acima' : '✏️ editar'}</button>
            <button type="button" class="cp-add" data-act="nest" data-addr="${addr}" title="Em vez de uma prescrição, usar outro conjunto de casos (outro aspecto)">🌿 subconjunto</button></div>`;
    }

    function nodeHtml(node, path) {
        const aspectSel = `<select class="cp-sel" data-act="aspect" data-node="${path}">${Object.keys(ASPECTS).map(k => `<option value="${k}" ${k === node.aspect ? 'selected' : ''}>${esc(ASPECTS[k].label)}</option>`).join('')}</select>`;
        const cases = node.cases.map((c, i) => {
            const addr = (path ? path + '.' : '') + 'c' + i;
            const on = c.then === activeSlot;
            const clauses = c.ui.clauses.map((cl, j) => clauseHtml(node.aspect, node, i, cl, j, c.ui.clauses.length, c.ui.joiner, path)).join('');
            return `<div class="cp-case ${on ? 'active' : ''}">
                <div class="cp-chead">Caso ${i + 1} <span class="cp-hint" style="font-weight:400">se</span><span class="sp"></span>
                    <button type="button" class="cp-ic" data-act="up" data-node="${path}" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="Sobe o caso (a ordem decide quem vale numa sobreposição)">↑</button>
                    <button type="button" class="cp-ic" data-act="down" data-node="${path}" data-i="${i}" ${i === node.cases.length - 1 ? 'disabled' : ''} title="Desce o caso">↓</button>
                    <button type="button" class="cp-ic" data-act="del-case" data-node="${path}" data-i="${i}" ${node.cases.length === 1 && !node.otherwise ? 'disabled' : ''} title="Remover o caso">🗑</button></div>
                <div class="cp-cond">${clauses}<button type="button" class="cp-add" data-act="add-clause" data-node="${path}" data-i="${i}" title="Juntar mais uma condição (E / OU / XOU) do mesmo aspecto">+ condição</button></div>
                ${slotHtml(c.then, addr)}</div>`;
        }).join('');
        const oaddr = (path ? path + '.' : '') + 'o';
        const other = node.otherwise
            ? `<div class="cp-case otherwise ${node.otherwise === activeSlot ? 'active' : ''}"><div class="cp-chead">Caso contrário <span class="cp-hint" style="font-weight:400">(todo o resto)</span><span class="sp"></span>
                <button type="button" class="cp-ic" data-act="del-otherwise" data-node="${path}" title="Remover o caso contrário">🗑</button></div>${slotHtml(node.otherwise, oaddr)}</div>`
            : '';
        return `<div class="cp-node">
            <div class="cp-nodehead">Conjunto de casos sobre ${aspectSel}</div>
            ${cases}${other}
            <div class="cp-cond" style="margin-top:6px"><button type="button" class="cp-add" data-act="add-case" data-node="${path}">+ Caso</button>
                ${node.otherwise ? '' : `<button type="button" class="cp-add" data-act="add-otherwise" data-node="${path}">+ Caso contrário</button>`}</div>
            <div data-cov="${path}"></div></div>`;
    }

    function coverageHtml(node) {
        const r = coverageOfNode(node);
        let html = '';
        if (r.segments?.length) {
            const w = r.segments.map(s => Math.max(Math.sqrt(s.hi - s.lo), 0.0001));
            const sum = w.reduce((a, b) => a + b, 0);
            const pct = w.map(x => Math.max((x / sum) * 100, 3));
            html += `<div class="cp-bar" role="img" aria-label="Cobertura dos casos">${r.segments.map((s, k) => {
                const title = `${describeInterval({ lo: s.lo, hi: s.hi, loC: true, hiC: false }, r.aspect)}: ${s.kind === 'gap' ? 'SEM CASO' : s.kind === 'overlap' ? 'sobreposição (' + s.cases.map(i => 'Caso ' + (i + 1)).join(' e ') + ')' : s.kind === 'otherwise' ? 'caso contrário' : 'Caso ' + (s.cases[0] + 1)}`;
                const txt = s.kind === 'covered' ? 'C' + (s.cases[0] + 1) : s.kind === 'overlap' ? '⚠' : s.kind === 'gap' ? '✕' : '…';
                return `<div class="cp-seg ${s.kind}" style="width:${pct[k]}%" title="${esc(title)}">${txt}</div>`;
            }).join('')}</div>
            <div class="cp-ticks">${r.segments.map((s, k) => `<span style="width:${pct[k]}%">${fmt(s.lo)}</span>`).join('')}</div>
            <div class="cp-legend">${esc(ASPECTS[r.aspect].label)} de ${fmt(r.domain.lo)} a ${fmt(r.domain.hi)} ${esc(ASPECTS[r.aspect].unit)} · <b style="color:#16a34a">verde</b> coberto · <b style="color:#d97706">listrado âmbar</b> sobreposição · <b style="color:#dc2626">vermelho tracejado</b> lacuna</div>`;
        }
        const msgs = [];
        if (r.error) msgs.push(`<div class="cp-msg bad">${esc(r.error)}</div>`);
        (r.gaps || []).forEach(g => msgs.push(`<div class="cp-msg bad">${esc(g.text)}</div>`));
        (r.overlaps || []).forEach(o => msgs.push(`<div class="cp-msg warn">${esc(o.text)}</div>`));
        (r.messages || []).forEach(m => msgs.push(`<div class="cp-msg warn">${esc(m)}</div>`));
        if (!r.error && !(r.gaps || []).length && !r.tooMany) {
            msgs.unshift(`<div class="cp-msg ok">✓ Cobertura completa${r.hasOtherwise ? ' (o "caso contrário" cobre o resto)' : ''}: nenhum valor fica sem caso.</div>`);
        }
        return html + `<div class="cp-msgs">${msgs.join('')}</div>`;
    }

    function refreshLive() {
        if (!tree) return;
        host.querySelectorAll('[data-cov]').forEach((el) => { try { el.innerHTML = coverageHtml(nodeAt(el.dataset.cov)); } catch { /* nó removido */ } });
        host.querySelectorAll('[data-sum]').forEach((el) => {
            try {
                const s = slotAt(el.dataset.sum);
                const rx = s === activeSlot ? captureRx() : s.rx;
                el.textContent = slotSummary(rx);
                el.classList.toggle('empty', !String(rx?.usage || '').trim());
            } catch { /* ignora */ }
        });
        const t = host.querySelector('[data-test]');
        if (t) {
            const ev = evaluate();
            t.className = 'cp-test ' + (ev && !ev.ok ? 'bad' : '');
            t.innerHTML = !ev ? '' : ev.ok
                ? `<b>Com os dados deste paciente vale:</b> ${esc(ev.path.map(p => p.name).join(' › '))}<br><span class="cp-hint">${esc(ev.path.map(p => p.reason).join(' · '))}</span>${ev.overlaps.length ? `<br><span style="color:#92400e">⚠ Sobreposição: ${esc(ev.overlaps.join('; '))}. Vale o primeiro.</span>` : ''}`
                : `<b>Com os dados deste paciente:</b> ${esc(ev.message)}`;
        }
    }

    function render() {
        host.classList.toggle('cp-ro', readOnly);
        const on = !!tree;
        host.innerHTML = `<div class="cp-wrap">
            <div class="cp-top"><label><input type="checkbox" data-act="enable" ${on ? 'checked' : ''} ${readOnly ? 'disabled' : ''}> Prescrever por casos</label>
                <span class="cp-hint">a prescrição muda conforme idade, peso, altura, superfície corporal ou alergia do paciente</span></div>
            ${on ? `<div class="cp-hint">Cada caso tem a sua prescrição: clique em <b>✏️ editar</b> e use os campos de posologia, blocos e total acima. Só a prescrição do caso aplicável vai para a receita.
                <button type="button" class="cp-add" data-act="exception" title="Cria um conjunto de alergia que é testado antes dos demais">⚠ Exceção antes de tudo (alergia)</button></div>
                ${nodeHtml(tree, '')}${showTest ? '<div data-test class="cp-test"></div>' : ''}` : ''}</div>`;
        refreshLive();
    }

    // ── ações ────────────────────────────────────────────────────────────────
    const askConfirm = (msg) => window.confirm(msg);

    function onAct(act, el) {
        const node = el.dataset.node !== undefined ? nodeAt(el.dataset.node) : null;
        const i = el.dataset.i !== undefined ? Number(el.dataset.i) : null;
        const j = el.dataset.j !== undefined ? Number(el.dataset.j) : null;
        const recompile = (c) => { c.when = compileCase(node.aspect, c.ui); };

        switch (act) {
            case 'enable': {
                if (el.checked) {
                    const rx = captureRx();
                    tree = newNode('peso');
                    tree.cases[0].then.rx = rx;
                    activeSlot = tree.cases[0].then;
                    render();
                } else {
                    if (tree && slotsOf(tree).length > 1 && !askConfirm('Desligar os casos apaga os outros casos (fica só a prescrição carregada nos campos). Continuar?')) { el.checked = true; return; }
                    commit();
                    tree = null; activeSlot = null;
                    render();
                }
                return;
            }
            case 'aspect': {
                const asp = el.value;
                if (asp !== node.aspect) {
                    const hasContent = node.cases.some(c => c.ui.clauses.some(cl => cl.v !== '' || cl.substance));
                    if (hasContent && !askConfirm('Trocar o aspecto apaga as condições deste conjunto (as prescrições ficam). Continuar?')) { el.value = node.aspect; return; }
                    node.aspect = asp;
                    node.cases.forEach((c) => { c.ui = { joiner: 'and', clauses: [newClause(asp)] }; recompile(c); });
                }
                break;
            }
            case 'op': { const c = node.cases[i].ui.clauses[j]; c.op = el.value; recompile(node.cases[i]); break; }
            case 'val': { const c = node.cases[i].ui.clauses[j]; const raw = el.value.trim().replace(',', '.'); c[el.dataset.f] = raw === '' ? '' : (Number.isFinite(Number(raw)) ? raw : ''); recompile(node.cases[i]); refreshLive(); return; }
            case 'substance': { node.cases[i].ui.clauses[j].substance = el.value; recompile(node.cases[i]); refreshLive(); return; }
            case 'not': { node.cases[i].ui.clauses[j].not = el.checked; recompile(node.cases[i]); refreshLive(); return; }
            case 'joiner': { node.cases[i].ui.joiner = el.value; recompile(node.cases[i]); refreshLive(); return; }
            case 'add-clause': { node.cases[i].ui.clauses.push(newClause(node.aspect)); recompile(node.cases[i]); break; }
            case 'del-clause': { node.cases[i].ui.clauses.splice(j, 1); recompile(node.cases[i]); break; }
            case 'add-case': { node.cases.push(newCase(node.aspect)); break; }
            case 'add-otherwise': { node.otherwise = { rx: emptyRx() }; break; }
            case 'del-otherwise': { if (askConfirm('Remover o "caso contrário" e a prescrição dele?')) { delete node.otherwise; ensureActive(); } break; }
            case 'del-case': {
                if (!askConfirm(`Remover o Caso ${i + 1} e a prescrição dele?`)) return;
                node.cases.splice(i, 1);
                ensureActive();
                break;
            }
            case 'up': case 'down': {
                const k = act === 'up' ? i - 1 : i + 1;
                if (k < 0 || k >= node.cases.length) return;
                [node.cases[i], node.cases[k]] = [node.cases[k], node.cases[i]];
                break;
            }
            case 'edit': activate(slotAt(el.dataset.addr)); break;
            case 'nest': {
                const slot = slotAt(el.dataset.addr);
                const parent = nodeAt(el.dataset.addr.split('.').slice(0, -1).join('.'));
                const used = new Set([parent.aspect]);
                const asp = Object.keys(ASPECTS).find(a => !used.has(a));
                const wasActive = slot === activeSlot;
                if (wasActive) commit();
                const child = newNode(asp);
                child.cases[0].then.rx = slot.rx || emptyRx();
                delete slot.rx;
                slot.node = child;
                if (wasActive) activeSlot = child.cases[0].then;
                break;
            }
            case 'unnest': {
                const slot = slotAt(el.dataset.addr);
                if (!askConfirm('Voltar a uma prescrição simples apaga o subconjunto e as prescrições dele. Continuar?')) return;
                const hadActive = containsSlot(slot.node, activeSlot);
                delete slot.node;
                slot.rx = emptyRx();
                if (hadActive) { activeSlot = slot; loadRx(null); }
                break;
            }
            case 'exception': {
                commit();
                const ex = newNode('alergia');
                ex.cases[0].then.rx = emptyRx();
                ex.otherwise = { node: tree };
                tree = ex;
                activate(ex.cases[0].then);
                break;
            }
            default: return;
        }
        render();
    }

    host.addEventListener('click', (e) => {
        if (readOnly) return;
        const el = e.target.closest('button[data-act]');
        if (el && host.contains(el)) onAct(el.dataset.act, el);
    });
    host.addEventListener('change', (e) => {
        if (readOnly) return;
        const el = e.target.closest('[data-act]');
        if (el && el.tagName !== 'BUTTON') onAct(el.dataset.act, el);
    });

    // mantém o resumo do caso ativo em dia enquanto o médico edita os campos da receita
    let pending = false;
    const schedule = () => {
        if (!tree || pending) return;
        pending = true;
        setTimeout(() => { pending = false; commit(); refreshLive(); }, 0);
    };
    ['input', 'change', 'click', 'keyup'].forEach((ev) => root.addEventListener(ev, (e) => { if (!host.contains(e.target)) schedule(); }));

    // ── API ──────────────────────────────────────────────────────────────────
    function evaluate() {
        if (!tree) return null;
        commit();
        return evaluateTree(tree, getPatient());
    }

    function check() {
        if (!tree) return { ok: true, problems: [], warnings: [] };
        commit();
        const a = analyzeTree(tree);
        const problems = [...a.problems];
        walkSlots(tree, (s, label) => { if (!String(s.rx?.usage || '').trim()) problems.push(`${label}: a prescrição está vazia.`); });
        return { ok: problems.length === 0, problems, warnings: a.warnings };
    }

    render();

    return {
        enabled: () => !!tree,
        /** Cópia (JSON) da árvore para gravar no item; null se não usa casos. */
        getTree() { if (!tree) return null; commit(); return JSON.parse(JSON.stringify(tree)); },
        /** Reabre uma árvore salva (edição do item). */
        setTree(t) {
            tree = t ? JSON.parse(JSON.stringify(t)) : null;
            activeSlot = null;
            if (tree) activate(firstRxSlot()); else render();
            render();
        },
        clear() { tree = null; activeSlot = null; render(); },
        check, evaluate, commit,
        setReadOnly(v) { readOnly = !!v; render(); },
    };
}
