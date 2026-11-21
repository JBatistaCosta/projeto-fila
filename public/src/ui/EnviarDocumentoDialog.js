// Janela "Enviar ao paciente" (módulo Prescrição do médico). Etapa 1: o PDF é gerado no navegador e entregue pelo
// compartilhar do aparelho, WhatsApp (wa.me) ou e-mail (mailto). Nada passa pelo servidor. Ver docs/envio-digital-documentos.md.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import {
    normalizarEmail, telefoneWhatsApp, mensagemPadrao, assuntoEmail, linkWhatsApp, linkEmail, nomeArquivoPdf, avisoValidade, TIPOS_DOCUMENTO,
} from '../utils/envioDigital.js';
import { Toast } from './toast.js';

const STYLE_ID = 'envio-digital-style';
const STYLES = `
.ed-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:12px}
.ed-card{background:#fff;border-radius:14px;max-width:520px;width:100%;max-height:94vh;overflow:auto;padding:18px;font-family:inherit;color:#0f172a;box-shadow:0 20px 50px rgba(0,0,0,.3)}
.ed-card h3{margin:0 0 4px;font-size:17px}
.ed-card label{display:block;font-size:12px;font-weight:700;color:#334155;margin:10px 0 3px}
.ed-card input[type=text],.ed-card input[type=tel],.ed-card input[type=email],.ed-card textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:14px;box-sizing:border-box}
.ed-card textarea{min-height:70px;resize:vertical}
.ed-aviso{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;margin:10px 0}
.ed-aviso.forte{background:#fef2f2;border-color:#fecaca;color:#991b1b}
.ed-chk{display:flex;gap:8px;align-items:flex-start;font-size:13px;font-weight:600;margin:10px 0 0}
.ed-chk input{margin-top:3px}
.ed-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.ed-btn{padding:9px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-weight:700;cursor:pointer;font-size:13px}
.ed-btn.prim{background:#2563eb;border-color:#2563eb;color:#fff}
.ed-btn.zap{background:#16a34a;border-color:#16a34a;color:#fff}
.ed-btn:disabled{opacity:.45;cursor:default}
.ed-status{font-size:12px;color:#475569;margin-top:8px}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID; s.textContent = STYLES;
    document.head.appendChild(s);
}

/** Converte o HTML de impressão (uma ou mais folhas `.sheet` A4) em PDF (Blob). Cada folha vira uma página. */
export async function htmlParaPdf(html) {
    const { jspdf, html2canvas } = window;
    if (!jspdf?.jsPDF || typeof html2canvas !== 'function') throw new Error('Biblioteca de PDF não carregada. Confira a internet e recarregue a página.');
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
    document.body.appendChild(frame);
    try {
        await new Promise((ok) => { frame.onload = ok; frame.srcdoc = html; });
        const doc = frame.contentDocument;
        const imgs = Array.from(doc.images);
        await Promise.all(imgs.map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = r; im.onerror = r; }))));
        if (doc.fonts?.ready) await doc.fonts.ready;
        let folhas = Array.from(doc.querySelectorAll('.sheet'));
        if (!folhas.length) folhas = [doc.body];
        const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
        for (let i = 0; i < folhas.length; i++) {
            const canvas = await html2canvas(folhas[i], { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 794 });
            const altura = Math.min(297, (canvas.height / canvas.width) * 210);
            if (i) pdf.addPage();
            pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, altura);
        }
        return pdf.output('blob');
    } finally { frame.remove(); }
}

function baixar(blob, nome) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * @param {object} o
 * @param {string} o.html  documento pronto para imprimir (o mesmo que vai para a impressora)
 * @param {'receita'|'atestado'|'exame'} o.tipo
 * @param {{id?:string,name?:string,telefone?:string,email?:string}} o.paciente  contato cadastrado (pode estar vazio)
 * @param {string} [o.medico]
 * @param {boolean} [o.controleEspecial]
 * @param {(r:{canal:string,contato:string,telefone:string,email:string,salvarContato:boolean})=>any} [o.onEnviado]
 */
export function abrirEnvioDigital(o) {
    ensureStyles();
    const tipo = TIPOS_DOCUMENTO[o.tipo] ? o.tipo : 'receita';
    const p = o.paciente || {};
    const arquivo = nomeArquivoPdf({ tipo, paciente: p.name });
    let blob = null;
    const root = document.createElement('div');
    root.className = 'ed-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Enviar ao paciente');
    root.innerHTML = `<div class="ed-card">
        <h3>📤 Enviar ${esc(TIPOS_DOCUMENTO[tipo].rotulo)} ao paciente</h3>
        <div style="font-size:13px;color:#475569">${esc(p.name || 'Paciente')}</div>
        <label for="ed-tel">Telefone (WhatsApp)</label><input id="ed-tel" type="tel" value="${esc(p.telefone || '')}" placeholder="(00) 00000-0000" autocomplete="off">
        <label for="ed-email">E-mail</label><input id="ed-email" type="email" value="${esc(p.email || '')}" placeholder="paciente@exemplo.com" autocomplete="off">
        <label for="ed-msg">Mensagem (sem dados clínicos)</label><textarea id="ed-msg">${esc(mensagemPadrao({ tipo, paciente: p.name, medico: o.medico }))}</textarea>
        <div class="ed-aviso${o.controleEspecial ? ' forte' : ''}">${esc(avisoValidade({ tipo, controleEspecial: !!o.controleEspecial }))}</div>
        <div class="ed-aviso">O PDF contém dados de saúde. Envie só para o paciente ou o responsável, e confira o número ou o e-mail antes.</div>
        <label class="ed-chk"><input type="checkbox" id="ed-ok"> Conferi que este contato é do paciente (ou do responsável).</label>
        ${p.id ? '<label class="ed-chk"><input type="checkbox" id="ed-salvar"> Guardar este telefone/e-mail no cadastro do paciente</label>' : ''}
        <div class="ed-btns">
            <button type="button" class="ed-btn prim" id="ed-share" disabled>📲 Compartilhar PDF</button>
            <button type="button" class="ed-btn zap" id="ed-zap" disabled>WhatsApp</button>
            <button type="button" class="ed-btn" id="ed-mail" disabled>✉ E-mail</button>
            <button type="button" class="ed-btn" id="ed-baixar" disabled>⬇ Só baixar PDF</button>
            <button type="button" class="ed-btn" id="ed-fechar">Fechar</button>
        </div>
        <div class="ed-status" id="ed-status">Preparando o PDF…</div>
    </div>`;
    document.body.appendChild(root);
    const q = (id) => root.querySelector('#' + id);
    const fechar = () => { root.remove(); document.removeEventListener('keydown', aoTecla, true); };
    const aoTecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', aoTecla, true);
    q('ed-fechar').onclick = fechar;
    root.onclick = (e) => { if (e.target === root) fechar(); };

    const pode = () => !!blob && q('ed-ok').checked;
    const atualizar = () => {
        const ok = pode();
        const file = blob ? new File([blob], arquivo, { type: 'application/pdf' }) : null;
        const compart = ok && file && navigator.canShare?.({ files: [file] });
        q('ed-share').disabled = !compart;
        q('ed-share').title = compart ? '' : (navigator.canShare ? 'Marque a confirmação do contato.' : 'Este aparelho/navegador não compartilha arquivos: use WhatsApp ou e-mail.');
        q('ed-zap').disabled = !(ok && telefoneWhatsApp(q('ed-tel').value));
        q('ed-mail').disabled = !(ok && normalizarEmail(q('ed-email').value));
        q('ed-baixar').disabled = !blob;
    };
    ['ed-ok', 'ed-tel', 'ed-email'].forEach((id) => { q(id).addEventListener('input', atualizar); q(id).addEventListener('change', atualizar); });

    const concluir = async (canal) => {
        const tel = q('ed-tel').value, email = q('ed-email').value;
        const contato = canal === 'email' ? email : tel;
        try { await o.onEnviado?.({ canal, contato, telefone: tel, email, salvarContato: !!q('ed-salvar')?.checked }); }
        catch (e) { console.warn('[Envio] histórico não gravado:', e); }
    };

    q('ed-share').onclick = async () => {
        try {
            await navigator.share({ files: [new File([blob], arquivo, { type: 'application/pdf' })], text: q('ed-msg').value });
            await concluir('compartilhar');
            Toast.success('Documento compartilhado.');
            fechar();
        } catch (e) { if (e?.name !== 'AbortError') Toast.error('Não foi possível compartilhar. Use WhatsApp ou e-mail.'); }
    };
    q('ed-zap').onclick = async () => {
        baixar(blob, arquivo);
        window.open(linkWhatsApp(q('ed-tel').value, q('ed-msg').value), '_blank', 'noopener');
        await concluir('whatsapp');
        q('ed-status').textContent = `O PDF foi baixado (${arquivo}). No WhatsApp, anexe esse arquivo (clipe) e envie.`;
    };
    q('ed-mail').onclick = async () => {
        baixar(blob, arquivo);
        window.location.href = linkEmail(q('ed-email').value, assuntoEmail({ tipo }), q('ed-msg').value);
        await concluir('email');
        q('ed-status').textContent = `O PDF foi baixado (${arquivo}). No e-mail, anexe esse arquivo e envie.`;
    };
    q('ed-baixar').onclick = () => baixar(blob, arquivo);

    htmlParaPdf(o.html).then((b) => {
        blob = b;
        q('ed-status').textContent = `PDF pronto (${Math.max(1, Math.round(b.size / 1024))} KB). Marque a confirmação do contato para liberar o envio.`;
        atualizar();
    }).catch((e) => {
        console.warn('[Envio] PDF não gerado:', e);
        q('ed-status').textContent = 'Não foi possível gerar o PDF: ' + (e?.message || 'erro desconhecido');
    });
    return { fechar };
}
