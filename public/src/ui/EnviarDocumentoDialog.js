// Janela "Enviar ao paciente" (módulo Prescrição do médico). O PDF é gerado no navegador, vai ao servidor e vira um LINK seguro
// (validade + código de acesso). O link segue por e-mail (o servidor envia) ou WhatsApp (mensagem pronta com o link, sem anexo).
// Ver docs/envio-digital-documentos.md.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import {
    normalizarEmail, telefoneWhatsApp, mensagemLink, linkWhatsApp, nomeArquivoPdf, avisoValidade, TIPOS_DOCUMENTO,
} from '../utils/envioDigital.js';
import { criarLinkDocumento, reenviarLinkDocumento, revogarLinkDocumento } from '../services/envioLinkService.js';
import { Toast } from './toast.js';
import { perguntar, avisarErro } from './dialogos.js';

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
.ed-chk input:not(.sw){margin-top:3px}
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
 * @param {'receita'|'atestado'|'exame'|'esquema'} o.tipo
 * @param {{id?:string,name?:string,telefone?:string,email?:string,birthdate?:string}} o.paciente  contato cadastrado (pode estar vazio)
 * @param {string} [o.medico]
 * @param {string} [o.reenvioDe]  id do link já existente: reenvia o PDF que está no servidor (cria link e senha novos), sem gerar o PDF de novo
 * @param {boolean} [o.controleEspecial]
 * @param {(r:{canal:string,contato:string,telefone:string,email:string,salvarContato:boolean,linkId:string,expiraEm_ms:number})=>any} [o.onEnviado]
 */
export function abrirEnvioDigital(o) {
    ensureStyles();
    const tipo = TIPOS_DOCUMENTO[o.tipo] ? o.tipo : 'receita';
    const p = o.paciente || {};
    const arquivo = nomeArquivoPdf({ tipo, paciente: p.name });
    const reenvio = !!o.reenvioDe;
    let blob = null;
    let criado = null;   // { id, link, expiraEm_ms }
    const root = document.createElement('div');
    root.className = 'ed-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Enviar ao paciente');
    root.innerHTML = `<div class="ed-card">
        <h3>${reenvio ? '🔁 Reenviar' : '📤 Enviar'} ${esc(TIPOS_DOCUMENTO[tipo].rotulo)} ao paciente</h3>
        <div style="font-size:13px;color:#475569">${esc(p.name || 'Paciente')}</div>
        <div id="ed-passo1">
        <label for="ed-tel">Telefone (WhatsApp)</label><input id="ed-tel" type="tel" value="${esc(p.telefone || '')}" placeholder="(00) 00000-0000" autocomplete="off">
        <label for="ed-email">E-mail</label><input id="ed-email" type="email" value="${esc(p.email || '')}" placeholder="paciente@exemplo.com" autocomplete="off">
        <div style="font-size:12px;color:#475569;margin-top:8px">O sistema gera uma <b>senha de 4 caracteres</b>. Ela vai junto do link, no e-mail e na mensagem do WhatsApp.</div>
        <label for="ed-dias">O link vale por</label>
        <select id="ed-dias" style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:14px"><option value="3">3 dias</option><option value="7" selected>7 dias</option><option value="14">14 dias</option><option value="30">30 dias</option></select>
        <div class="ed-aviso${o.controleEspecial ? ' forte' : ''}">${esc(avisoValidade({ tipo, controleEspecial: !!o.controleEspecial }))}</div>
        <div class="ed-aviso">O PDF fica guardado no servidor até o link vencer (ou até você revogar) e só abre com a senha. Envie só para o paciente ou o responsável.</div>
        <label class="ed-chk"><input type="checkbox" class="sw" id="ed-ok"> Conferi que este contato é do paciente (ou do responsável).</label>
        ${reenvio ? '<label class="ed-chk"><input type="checkbox" class="sw" id="ed-cancelar-antigo" checked> Cancelar o link anterior (o paciente só poderá abrir o novo).</label>' : ''}
        ${p.id ? '<label class="ed-chk"><input type="checkbox" class="sw" id="ed-salvar"> Guardar este telefone/e-mail no cadastro do paciente</label>' : ''}
        <label class="ed-chk"><input type="checkbox" class="sw" id="ed-mandar-email" checked> Enviar o link por e-mail agora (se houver e-mail válido)</label>
        <div class="ed-btns"><button type="button" class="ed-btn prim" id="ed-criar" disabled>${reenvio ? '🔁 Gerar novo link' : '🔒 Criar link seguro'}</button>
            ${reenvio ? '' : '<button type="button" class="ed-btn" id="ed-baixar" disabled>⬇ Só baixar PDF</button>'}
            <button type="button" class="ed-btn" id="ed-fechar">Fechar</button></div>
        </div>
        <div id="ed-passo2" hidden>
            <div class="ed-aviso" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46" id="ed-resultado"></div>
            <label>Link</label><input id="ed-link" type="text" readonly>
            <div class="ed-aviso">Senha do paciente: <b id="ed-senha-mostra" style="font-size:18px;letter-spacing:.15em"></b></div>
            <label for="ed-msg">Mensagem do WhatsApp (sem dados clínicos)</label><textarea id="ed-msg"></textarea>
            <div class="ed-btns">
                <button type="button" class="ed-btn zap" id="ed-zap">WhatsApp</button>
                <button type="button" class="ed-btn" id="ed-copiar">📋 Copiar link</button>
                <button type="button" class="ed-btn" id="ed-revogar" style="color:#b91c1c">Revogar link</button>
                <button type="button" class="ed-btn" id="ed-fechar2">Fechar</button>
            </div>
        </div>
        <div class="ed-status" id="ed-status">Preparando o PDF…</div>
    </div>`;
    document.body.appendChild(root);
    const q = (id) => root.querySelector('#' + id);
    const fechar = () => { root.remove(); document.removeEventListener('keydown', aoTecla, true); };
    const aoTecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', aoTecla, true);
    q('ed-fechar').onclick = fechar; q('ed-fechar2').onclick = fechar;
    root.onclick = (e) => { if (e.target === root) fechar(); };

    const atualizar = () => {
        q('ed-criar').disabled = !((blob || reenvio) && q('ed-ok').checked);
        if (q('ed-baixar')) q('ed-baixar').disabled = !blob;
    };
    ['ed-ok'].forEach((id) => { q(id).addEventListener('input', atualizar); q(id).addEventListener('change', atualizar); });
    const mailOk = () => !!normalizarEmail(q('ed-email').value);
    const registrar = async (canal, contato) => {
        const tel = q('ed-tel').value, email = q('ed-email').value;
        try { await o.onEnviado?.({ canal, contato, telefone: tel, email, salvarContato: !!q('ed-salvar')?.checked, linkId: criado.id, expiraEm_ms: criado.expiraEm_ms, cancelouAntigo: reenvio && !!q('ed-cancelar-antigo')?.checked }); }
        catch (e) { console.warn('[Envio] histórico não gravado:', e); }
    };

    if (q('ed-baixar')) q('ed-baixar').onclick = () => baixar(blob, arquivo);
    q('ed-criar').onclick = async () => {
        const email = mailOk() && q('ed-mandar-email').checked ? normalizarEmail(q('ed-email').value) : '';
        q('ed-criar').disabled = true;
        q('ed-status').textContent = 'Criando o link seguro…';
        const r = reenvio
            ? await reenviarLinkDocumento({ id: o.reenvioDe, dias: Number(q('ed-dias').value), email, pacienteNome: p.name || '', medicoNome: o.medico || '', cancelarAntigo: !!q('ed-cancelar-antigo')?.checked })
            : await criarLinkDocumento({
                pdfBlob: blob, tipo, dias: Number(q('ed-dias').value), email,
                pacienteId: p.id || '', pacienteNome: p.name || '', medicoNome: o.medico || '', resumo: o.resumo || null,
            });
        if (!r.ok) { q('ed-status').textContent = 'Não foi possível criar o link: ' + r.error; q('ed-criar').disabled = false; return; }
        criado = r;
        q('ed-passo1').hidden = true; q('ed-passo2').hidden = false;
        q('ed-link').value = r.link;
        q('ed-senha-mostra').textContent = r.senha;
        q('ed-msg').value = mensagemLink({ tipo, paciente: p.name, medico: o.medico, link: r.link, senha: r.senha, expiraEm_ms: r.expiraEm_ms });
        q('ed-zap').disabled = !telefoneWhatsApp(q('ed-tel').value);
        q('ed-zap').title = q('ed-zap').disabled ? 'Informe um telefone válido (com DDD) para abrir o WhatsApp.' : '';
        let txt = `Link criado, válido até ${new Date(r.expiraEm_ms).toLocaleDateString('pt-BR')}.`;
        if (email) {
            if (r.email?.enviado) { txt += ' E-mail enviado ao paciente.'; await registrar('email', email); }
            else txt += ` ${r.email?.erro || 'O e-mail não foi enviado.'}${r.email?.motivo ? ` (Motivo: ${r.email.motivo})` : ''} Use o WhatsApp ou copie o link.`;
        }
        q('ed-resultado').textContent = txt;
        q('ed-status').textContent = '';
        if (!(email && r.email?.enviado)) await registrar('link', '');   // criar o link já fica no histórico (e permite revogar depois)
    };
    q('ed-zap').onclick = async () => {
        window.open(linkWhatsApp(q('ed-tel').value, q('ed-msg').value), '_blank', 'noopener');
        await registrar('whatsapp', q('ed-tel').value);
        q('ed-status').textContent = 'WhatsApp aberto com a mensagem pronta: é só enviar.';
    };
    q('ed-copiar').onclick = async () => {
        try { await navigator.clipboard.writeText(criado.link); Toast.success('Link copiado.'); }
        catch { q('ed-link').select(); Toast.info('Selecione e copie o link.'); }
    };
    q('ed-revogar').onclick = async () => {
        if (!(await perguntar('Cancelar este link?', 'O paciente não conseguirá mais abrir o documento.', { confirmar: 'Sim, cancelar link', perigo: true }))) return;
        const r = await revogarLinkDocumento(criado.id);
        if (r.ok) { Toast.success('Link cancelado e PDF apagado.'); fechar(); } else Toast.error('Não foi possível revogar: ' + r.error);
    };

    if (reenvio) {
        q('ed-status').textContent = 'O documento já está guardado no servidor: marque a confirmação do contato e gere o novo link.';
        atualizar();
        return { fechar };
    }
    htmlParaPdf(o.html).then((b) => {
        blob = b;
        q('ed-status').textContent = `PDF pronto (${Math.max(1, Math.round(b.size / 1024))} KB). Marque a confirmação do contato para liberar.`;
        atualizar();
    }).catch((e) => {
        console.warn('[Envio] PDF não gerado:', e);
        q('ed-status').textContent = 'Não foi possível gerar o PDF: ' + (e?.message || 'erro desconhecido');
    });
    return { fechar };
}
