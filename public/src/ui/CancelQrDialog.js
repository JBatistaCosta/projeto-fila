// src/ui/CancelQrDialog.js
// Diálogos do ciclo de vida do QR da receita (DOM puro, CSS próprio):
//  - askCancelQrReason(): pede o motivo do cancelamento (mínimo 5 caracteres) → texto | null
//  - askDeleteWithoutCancel(error): o QR não pôde ser cancelado ao excluir → 'retry' | 'delete' | null
// Também exporta o selo da lista de receitas (`qrBadgeHtml`).
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'cq-style';
const CSS = `
.cq-overlay{position:fixed;inset:0;z-index:130;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.cq-card{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35);width:100%;max-width:440px;padding:18px;font-size:13px;color:#1e293b;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.cq-card h3{margin:0 0 6px;font-size:16px;font-weight:700}
.cq-card p{margin:0 0 10px;color:#475569;line-height:1.45}
.cq-card textarea{width:100%;min-height:76px;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:inherit;resize:vertical;box-sizing:border-box}
.cq-card textarea.bad{border-color:#dc2626}
.cq-err{color:#b91c1c;font-size:12px;min-height:16px;margin-top:4px}
.cq-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px}
.cq-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:13px}
.cq-btn.danger{background:#dc2626;border-color:#dc2626;color:#fff}
.cq-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.cq-warn{background:#fef3c7;border-left:4px solid #d97706;color:#92400e;border-radius:6px;padding:8px 10px;margin-bottom:10px}
`;
function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style'); st.id = STYLE_ID; st.textContent = CSS; document.head.appendChild(st);
}
function overlay(html) {
    ensureStyles();
    const root = document.createElement('div');
    root.className = 'cq-overlay'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.innerHTML = `<div class="cq-card">${html}</div>`;
    document.body.appendChild(root);
    return root;
}

export const CANCEL_REASON_MIN = 5;

export function askCancelQrReason() {
    return new Promise((resolve) => {
        const root = overlay(`
            <h3>Cancelar o QR desta receita</h3>
            <p>Depois de cancelado, quem ler o QR verá <b>"Receita CANCELADA — não dispense"</b>. A receita continua no histórico. Só o médico que emitiu pode cancelar.</p>
            <textarea data-cq="motivo" maxlength="300" placeholder="Motivo do cancelamento (ex.: erro de dose)" aria-label="Motivo do cancelamento"></textarea>
            <div class="cq-err" data-cq="err"></div>
            <div class="cq-actions"><button type="button" class="cq-btn" data-cq="voltar">Voltar</button><button type="button" class="cq-btn danger" data-cq="ok">Cancelar QR</button></div>`);
        const ta = root.querySelector('[data-cq="motivo"]');
        const err = root.querySelector('[data-cq="err"]');
        const close = (v) => { root.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
        const onKey = (e) => { if (e.key === 'Escape') close(null); };
        document.addEventListener('keydown', onKey);
        ta.focus();
        root.addEventListener('click', (e) => {
            if (e.target === root) return close(null);
            const b = e.target.closest('[data-cq]'); if (!b) return;
            if (b.dataset.cq === 'voltar') close(null);
            else if (b.dataset.cq === 'ok') {
                const v = ta.value.replace(/\s+/g, ' ').trim();
                if (v.length < CANCEL_REASON_MIN) { ta.classList.add('bad'); err.textContent = `Informe o motivo (mínimo ${CANCEL_REASON_MIN} caracteres).`; ta.focus(); return; }
                close(v);
            }
        });
    });
}

export function askDeleteWithoutCancel(error = '') {
    return new Promise((resolve) => {
        const root = overlay(`
            <h3>Não foi possível cancelar o QR</h3>
            <div class="cq-warn">Se você excluir assim mesmo, <b>o QR desta receita continuará válido até a data de validade</b>.</div>
            <p>${esc(error || 'Sem conexão com o servidor.')}</p>
            <div class="cq-actions"><button type="button" class="cq-btn" data-cq="voltar">Voltar</button><button type="button" class="cq-btn primary" data-cq="retry">Tentar de novo</button><button type="button" class="cq-btn danger" data-cq="delete">Excluir mesmo assim</button></div>`);
        const close = (v) => { root.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
        const onKey = (e) => { if (e.key === 'Escape') close(null); };
        document.addEventListener('keydown', onKey);
        root.addEventListener('click', (e) => {
            if (e.target === root) return close(null);
            const b = e.target.closest('[data-cq]'); if (!b) return;
            close(b.dataset.cq === 'retry' ? 'retry' : b.dataset.cq === 'delete' ? 'delete' : null);
        });
    });
}

/** Selo e botão do QR na lista de receitas. `compact` = versão da tela do médico (botões menores). */
export function qrBadgeHtml(receita, index, { compact = false } = {}) {
    const temDocs = Array.isArray(receita?.documentos) && receita.documentos.length > 0;
    if (!temDocs) return { badge: '', btn: '' };
    const cancelado = !!receita.qr_cancelado;
    const badge = cancelado
        ? `<span class="inline-block text-[10px] font-bold bg-red-100 text-red-700 border border-red-300 px-1.5 py-0.5 rounded-full" title="QR cancelado${receita.qr_cancelado.motivo ? ': ' + esc(receita.qr_cancelado.motivo) : ''}">QR cancelado</span>`
        : `<span class="inline-block text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-300 px-1.5 py-0.5 rounded-full" title="Receita com QR de verificação">QR</span>`;
    const assinada = !cancelado && receita.documentos.every(d => d.assinado);
    const sign = cancelado ? '' : `<button onclick="window.signPrescription(${index})" class="text-blue-700 hover:text-blue-900 ${compact ? 'p-1.5 rounded-lg text-xs' : 'p-2 rounded'} bg-blue-50 hover:bg-blue-100 transition" title="${assinada ? 'Documentos já assinados digitalmente' : 'Assinar digitalmente (ICP-Brasil)'}">${assinada ? '✅' : '✍️'}</button>`;
    const btn = cancelado ? '' : sign + `<button onclick="window.cancelPrescriptionQr(${index})" class="text-red-600 hover:text-red-800 ${compact ? 'p-1.5 rounded-lg text-xs' : 'p-2 rounded'} bg-red-50 hover:bg-red-100 transition" title="Cancelar QR (mantém a receita no histórico)">🚫</button>`;
    return { badge, btn };
}
