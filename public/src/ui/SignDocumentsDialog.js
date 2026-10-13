// src/ui/SignDocumentsDialog.js
// Diálogo "Assinar digitalmente" de uma receita salva (DOM puro, CSS próprio).
// Por documento: (a) baixar o PDF, assiná-lo em outro programa e enviá-lo de volta; (b) assinar com
// certificado em nuvem (provedor escolhido pelo médico, autorização no app dele).
// `actions` é injetado (testável): baixarPdf, enviarPdf(docId, file), iniciarNuvem(docId) → provedores, abrirProvedor(url), baixarAssinado.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const STYLE_ID = 'sd-style';
const CSS = `
.sd-overlay{position:fixed;inset:0;z-index:130;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.sd-card{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35);width:100%;max-width:560px;max-height:90vh;overflow:auto;padding:18px;font-size:13px;color:#1e293b;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.sd-card h3{margin:0 0 6px;font-size:16px;font-weight:700}
.sd-note{background:#eff6ff;border-left:4px solid #2563eb;color:#1e3a8a;border-radius:6px;padding:8px 10px;margin:8px 0;line-height:1.45}
.sd-doc{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-top:10px}
.sd-doc h4{margin:0 0 6px;font-size:13px;font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.sd-tag{font-size:10px;font-weight:700;border-radius:999px;padding:1px 8px;border:1px solid}
.sd-tag.ok{background:#d1fae5;color:#065f46;border-color:#6ee7b7}
.sd-row{display:flex;gap:6px;flex-wrap:wrap}
.sd-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 11px;font-weight:700;cursor:pointer;font-size:12px}
.sd-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.sd-btn[disabled]{opacity:.5;cursor:default}
.sd-msg{min-height:16px;margin-top:6px;font-size:12px}
.sd-msg.err{color:#b91c1c}.sd-msg.ok{color:#047857}
.sd-prov{margin-top:6px;display:flex;flex-direction:column;gap:4px}
.sd-a1{margin-top:8px;border:1px dashed #cbd5e1;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px}
.sd-a1[hidden]{display:none}
.sd-a1 input{font:inherit;padding:6px;border:1px solid #cbd5e1;border-radius:6px}
.sd-a1 small{color:#475569;line-height:1.4}
.sd-actions{display:flex;justify-content:flex-end;margin-top:12px}
`;

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style'); st.id = STYLE_ID; st.textContent = CSS; document.head.appendChild(st);
}

/**
 * @param {Array<{doc_id:string, grupo?:string, codigoCurto?:string, assinado?:boolean}>} documentos
 * @param {object} actions
 * @returns {Promise<string[]>} ids dos documentos assinados neste diálogo
 */
export function openSignDocumentsDialog(documentos, actions, { rotulo = (g) => g || 'Documento', a1 = false, ativo = null, avisoTeste = '' } = {}) {
    ensureStyles();
    return new Promise((resolve) => {
        const signedNow = [];
        const root = document.createElement('div');
        root.className = 'sd-overlay'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
        const docsHtml = documentos.map((d) => `
            <div class="sd-doc" data-doc="${esc(d.doc_id)}">
                <h4>${esc(rotulo(d.grupo))} <span style="font-weight:400;color:#64748b">${esc(d.codigoCurto || '')}</span>
                    <span class="sd-tag ok" data-sd="tag" ${d.assinado ? '' : 'hidden'}>Assinado digitalmente</span></h4>
                <div class="sd-row" data-sd="acoes">
                    ${ativo ? `<button type="button" class="sd-btn primary" data-sd="ativo">Assinar com certificado ativo (${esc(ativo.rotulo)})</button>` : ''}
                    <button type="button" class="sd-btn" data-sd="baixar">1. Baixar PDF</button>
                    <button type="button" class="sd-btn" data-sd="enviar">2. Enviar PDF assinado</button>
                    <input type="file" accept="application/pdf,.pdf" data-sd="arquivo" hidden>
                    <button type="button" class="sd-btn primary" data-sd="nuvem">Assinar com certificado em nuvem</button>
                    ${a1 ? '<button type="button" class="sd-btn" data-sd="a1">Assinar com certificado A1 (arquivo)</button>' : ''}
                    <button type="button" class="sd-btn" data-sd="baixar-assinado" ${d.assinado ? '' : 'hidden'}>Baixar assinado</button>
                </div>
                <div class="sd-a1" data-sd="a1form" hidden>
                    <small>O arquivo do certificado e a senha ficam <b>só neste aparelho</b>: nada disso é enviado nem guardado. Só a assinatura gerada é enviada ao servidor.</small>
                    <input type="file" accept=".pfx,.p12,application/x-pkcs12" data-sd="p12" aria-label="Arquivo do certificado A1 (.pfx ou .p12)">
                    <input type="password" autocomplete="off" data-sd="senha" placeholder="Senha do certificado" aria-label="Senha do certificado">
                    <div class="sd-row"><button type="button" class="sd-btn primary" data-sd="a1-assinar">Assinar</button></div>
                </div>
                <div class="sd-prov" data-sd="provedores"></div>
                <div class="sd-msg" data-sd="msg" role="status"></div>
            </div>`).join('');
        root.innerHTML = `<div class="sd-card">
            <h3>Assinar digitalmente (ICP-Brasil)</h3>
            <div class="sd-note">A assinatura é ato do médico: o sistema <b>não guarda seu certificado nem sua senha</b>.
                Use o certificado que você já tem (token, nuvem ou arquivo) em outro programa e envie o PDF assinado,
                ou autorize no aplicativo do provedor em nuvem. A receita só aparece como "assinada digitalmente"
                depois que o servidor conferir a assinatura.</div>
            ${avisoTeste ? `<div class="sd-note" style="background:#fef3c7;border-color:#d97706;color:#92400e" data-sd="aviso-teste">⚠ ${esc(avisoTeste)}</div>` : ''}
            ${docsHtml}
            <div class="sd-actions">${ativo && documentos.length > 1 ? '<button type="button" class="sd-btn primary" data-sd="todos" style="margin-right:auto">Assinar todos com o certificado ativo</button>' : ''}<button type="button" class="sd-btn" data-sd="fechar">Fechar</button></div></div>`;
        document.body.appendChild(root);

        const close = () => { root.remove(); document.removeEventListener('keydown', onKey); resolve(signedNow); };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', onKey);

        const setMsg = (box, text, kind = '') => { const m = box.querySelector('[data-sd="msg"]'); m.textContent = text; m.className = `sd-msg ${kind}`; };
        const busy = (box, on) => box.querySelectorAll('button').forEach((b) => { b.disabled = on; });
        const markSigned = (box, id) => {
            box.querySelector('[data-sd="tag"]').hidden = false;
            box.querySelector('[data-sd="baixar-assinado"]').hidden = false;
            box.querySelector('[data-sd="provedores"]').innerHTML = '';
            if (!signedNow.includes(id)) signedNow.push(id);
        };

        root.addEventListener('change', async (e) => {
            const input = e.target.closest('[data-sd="arquivo"]');
            if (!input || !input.files?.[0]) return;
            const box = input.closest('.sd-doc'); const id = box.dataset.doc;
            busy(box, true); setMsg(box, 'Conferindo a assinatura no servidor...');
            const r = await actions.enviarPdf(id, input.files[0]);
            input.value = ''; busy(box, false);
            if (r.ok) { markSigned(box, id); setMsg(box, `Assinatura conferida${r.data?.signatario ? ` (${r.data.signatario})` : ''}.`, 'ok'); } else setMsg(box, r.message, 'err');
        });

        root.addEventListener('click', async (e) => {
            if (e.target === root) return close();
            const b = e.target.closest('[data-sd]'); if (!b) return;
            const act = b.dataset.sd;
            if (act === 'fechar') return close();
            if (act === 'todos') {
                for (const bx of root.querySelectorAll('.sd-doc')) {
                    if (!bx.querySelector('[data-sd="tag"]').hidden) continue; // já assinado
                    const bid = bx.dataset.doc;
                    busy(bx, true); setMsg(bx, 'Assinando com o certificado ativo...');
                    const r = await actions.assinarAtivo(bid);
                    busy(bx, false);
                    if (r.ok) { markSigned(bx, bid); setMsg(bx, 'Assinatura conferida.', 'ok'); } else { setMsg(bx, r.message, 'err'); break; }
                }
                return;
            }
            const box = b.closest('.sd-doc'); if (!box) return;
            const id = box.dataset.doc;
            if (act === 'ativo') {
                busy(box, true); setMsg(box, 'Assinando com o certificado ativo e conferindo no servidor...');
                const r = await actions.assinarAtivo(id);
                busy(box, false);
                if (r.ok) { markSigned(box, id); return setMsg(box, `Assinatura conferida${r.data?.signatario ? ` (${r.data.signatario})` : ''}.`, 'ok'); }
                return setMsg(box, r.message, 'err');
            }
            if (act === 'a1') { const f = box.querySelector('[data-sd="a1form"]'); f.hidden = !f.hidden; return; }
            if (act === 'a1-assinar') {
                const file = box.querySelector('[data-sd="p12"]').files?.[0];
                const senhaEl = box.querySelector('[data-sd="senha"]');
                busy(box, true); setMsg(box, 'Assinando neste aparelho e conferindo no servidor...');
                const r = await actions.assinarA1(id, file, senhaEl.value);
                senhaEl.value = ''; busy(box, false); // a senha sempre é apagada do campo
                if (r.ok) { box.querySelector('[data-sd="p12"]').value = ''; box.querySelector('[data-sd="a1form"]').hidden = true; markSigned(box, id); return setMsg(box, `Assinatura conferida${r.data?.signatario ? ` (${r.data.signatario})` : ''}.`, 'ok'); }
                return setMsg(box, r.message, 'err');
            }
            if (act === 'enviar') return box.querySelector('[data-sd="arquivo"]').click();
            if (act === 'baixar' || act === 'baixar-assinado') {
                busy(box, true); setMsg(box, 'Preparando o PDF...');
                const r = await (act === 'baixar' ? actions.baixarPdf(id) : actions.baixarAssinado(id));
                busy(box, false);
                return r.ok ? setMsg(box, 'PDF baixado.', 'ok') : setMsg(box, r.message, 'err');
            }
            if (act === 'nuvem') {
                busy(box, true); setMsg(box, 'Procurando seus certificados em nuvem...');
                const r = await actions.iniciarNuvem(id);
                busy(box, false);
                if (!r.ok) return setMsg(box, r.message, 'err');
                setMsg(box, 'Escolha o provedor onde está o seu certificado:');
                const list = box.querySelector('[data-sd="provedores"]');
                list.innerHTML = (r.data.provedores || []).map((p, i) =>
                    `<button type="button" class="sd-btn" data-sd="provedor" data-i="${i}">${esc(p.produto || p.provedor || 'Provedor')} ${p.provedor && p.produto ? `(${esc(p.provedor)})` : ''}</button>`).join('');
                list._provedores = r.data.provedores || []; list._sessao = r.data.sessao;
                return;
            }
            if (act === 'provedor') {
                const list = box.querySelector('[data-sd="provedores"]');
                const p = (list._provedores || [])[Number(b.dataset.i)];
                if (p?.endpoint) actions.abrirProvedor({ docId: id, sessao: list._sessao, endpoint: p.endpoint });
            }
        });
    });
}
