// src/verificar.js
// Página pública de verificação de receita (/v/{código}). JS puro, sem Firebase SDK: consulta /api/verificarReceita.
// Todo texto vindo do servidor entra com textContent (nunca innerHTML).

const $ = (id) => document.getElementById(id);

const STATUS = {
    valida: { icon: '✔', title: 'Receita VÁLIDA', sub: 'Documento emitido pelo sistema e dentro da validade.', cls: 'st-valida' },
    expirada: { icon: '⏳', title: 'Receita EXPIRADA', sub: 'O prazo de validade terminou. Não dispense.', cls: 'st-expirada' },
    cancelada: { icon: '✖', title: 'Receita CANCELADA', sub: 'O médico cancelou este documento. Não dispense.', cls: 'st-cancelada' },
    substituida: { icon: '↻', title: 'Receita SUBSTITUÍDA', sub: 'Existe uma versão mais nova deste documento. Não dispense.', cls: 'st-substituida' },
};

export function el(tag, props = {}, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else e.setAttribute(k, v);
    }
    for (const c of children) if (c != null) e.append(c);
    return e;
}

const fmtDate = (iso, withTime = false) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('pt-BR', withTime
        ? { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const MAX_PDF_BYTES = 5 * 1024 * 1024;

/** Envia o PDF recebido para conferência (o servidor compara o hash; nada é guardado). */
export async function conferirPdf(query, file, fetchFn = fetch) {
    if (!file) return { kind: 'erro', msg: 'Escolha um arquivo.' };
    if (file.size > MAX_PDF_BYTES) return { kind: 'erro', msg: 'O arquivo é maior que 5 MB.' };
    if (file.type && file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name || '')) return { kind: 'erro', msg: 'Escolha um arquivo PDF.' };
    const res = await fetchFn(`/api/conferirPdfReceita?${query}`, { method: 'POST', headers: { 'Content-Type': 'application/pdf', Accept: 'application/json' }, body: file });
    if (res.status === 404) return { kind: 'nao-encontrada' };
    if (res.status === 429) return { kind: 'limite' };
    if (res.status === 413) return { kind: 'erro', msg: 'O arquivo é maior que 5 MB.' };
    if (res.status === 400) return { kind: 'erro', msg: 'O arquivo não é um PDF.' };
    if (!res.ok) return { kind: 'erro', msg: 'Não foi possível conferir agora. Tente novamente.' };
    return { kind: 'ok', data: await res.json() };
}

export function renderConferencia(box, r) {
    box.replaceChildren();
    if (r.kind === 'limite') return box.append(el('div', { class: 'alert', text: 'Muitas consultas. Aguarde um minuto e tente de novo.' }));
    if (r.kind === 'nao-encontrada') return box.append(el('div', { class: 'sign sign-no', role: 'status' }, el('span', { class: 'icon', 'aria-hidden': 'true', text: '✖' }), el('div', {}, el('strong', { text: 'Receita não encontrada' }))));
    if (r.kind === 'erro') return box.append(el('div', { class: 'alert', role: 'status', text: r.msg || 'Não foi possível conferir agora.' }));
    const d = r.data || {};
    if (d.resultado === 'confere') {
        const quem = [d.signatario, d.assinadoEm ? fmtDate(d.assinadoEm, true) : ''].filter(Boolean).join(' em ');
        box.append(el('div', { class: 'sign sign-ok', role: 'status' }, el('span', { class: 'icon', 'aria-hidden': 'true', text: '✔' }),
            el('div', {}, el('strong', { text: 'ESTE ARQUIVO É O ORIGINAL assinado digitalmente' }), quem ? el('div', { text: `Por ${quem}` }) : null,
                d.situacao && d.situacao !== 'valida' ? el('div', { text: `Atenção: a receita está ${(STATUS[d.situacao] || STATUS.expirada).title.replace('Receita ', '')}. Não dispense.` }) : null)));
    } else if (d.resultado === 'nao-confere') {
        box.append(el('div', { class: 'sign sign-no', role: 'status' }, el('span', { class: 'icon', 'aria-hidden': 'true', text: '✖' }),
            el('div', {}, el('strong', { text: 'ESTE ARQUIVO NÃO CONFERE' }), el('div', { text: 'Não é o PDF assinado emitido pelo sistema (pode ter sido alterado). Não dispense.' }))));
    } else {
        box.append(el('div', { class: 'alert', role: 'status', text: 'Este documento não tem PDF assinado registrado no sistema.' }));
    }
}

function conferenciaCard(query) {
    const input = el('input', { type: 'file', accept: 'application/pdf,.pdf', 'aria-label': 'PDF recebido' });
    const out = el('div', { 'aria-live': 'polite' });
    const btn = el('button', { type: 'button', text: 'Conferir PDF' });
    btn.addEventListener('click', async () => {
        btn.disabled = true; out.replaceChildren(el('div', { class: 'muted', text: 'Conferindo…' }));
        try { renderConferencia(out, await conferirPdf(query, input.files && input.files[0])); } catch { renderConferencia(out, { kind: 'erro', msg: 'Sem conexão. Verifique a internet.' }); }
        btn.disabled = false;
    });
    return el('div', { class: 'card', id: 'conferir-pdf' }, el('h2', { text: 'Conferir o PDF recebido' }),
        el('div', { class: 'muted', text: 'Recebeu a receita em PDF? Escolha o arquivo para saber se é exatamente o original assinado. O arquivo não é guardado.' }),
        el('div', { style: 'margin:10px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, input, btn), out,
        el('div', { class: 'muted' }, 'Para validade legal, confira também a assinatura em ', el('a', { href: 'https://validar.iti.gov.br', target: '_blank', rel: 'noopener noreferrer', text: 'validar.iti.gov.br' }), '.'));
}

export function render(root, data, query = '') {
    root.replaceChildren();
    const st = STATUS[data.situacao] || STATUS.expirada;
    root.append(el('div', { class: `badge ${st.cls}`, role: 'status' },
        el('span', { class: 'icon', 'aria-hidden': 'true', text: st.icon }),
        el('div', {}, el('div', { text: st.title }), el('small', { text: st.sub }))));

    // Assinatura digital do médico: sem ela, só vale com assinatura manuscrita no papel (o QR confirma apenas o conteúdo)
    const ass = data.assinatura || {};
    if (ass.digital === true) {
        const quem = [ass.signatario, ass.assinadoEm ? fmtDate(ass.assinadoEm, true) : ''].filter(Boolean).join(' em ');
        root.append(el('div', { class: 'sign sign-ok', role: 'note' },
            el('span', { class: 'icon', 'aria-hidden': 'true', text: '✔' }),
            el('div', {}, el('strong', { text: 'Assinada digitalmente (ICP-Brasil)' }), quem ? el('div', { text: `Por ${quem}` }) : null)));
    } else {
        root.append(el('div', { class: 'sign sign-no', role: 'note' },
            el('span', { class: 'icon', 'aria-hidden': 'true', text: '✎' }),
            el('div', {}, el('strong', { text: 'SEM assinatura digital do médico' }),
                el('div', { text: 'Esta receita só tem validade se estiver assinada de próprio punho no papel. O QR confirma apenas que os itens e quantidades conferem com o registro do sistema.' }))));
    }

    const med = data.medico || {};
    const medico = [med.nome, [med.conselho, med.numero, med.uf].filter(Boolean).join(' ')].filter(Boolean).join(' — ');
    const dl = el('dl', {},
        el('dt', { text: 'Tipo' }), el('dd', { text: data.tipo || '—' }),
        el('dt', { text: 'Emissão' }), el('dd', { text: fmtDate(data.emitidoEm, true) }),
        el('dt', { text: 'Válida até' }), el('dd', { text: fmtDate(data.validoAte) }),
        el('dt', { text: 'Médico' }), el('dd', { text: medico || '—' }),
        el('dt', { text: 'Unidade' }), el('dd', { text: data.unidade || '—' }),
        el('dt', { text: 'Paciente' }), el('dd', { text: data.pacienteIniciais || '—' }));
    root.append(el('div', { class: 'card' }, dl));

    const ul = el('ul', { class: 'meds' });
    for (const it of data.itens || []) ul.append(el('li', {}, el('span', { text: it.nome }), el('span', { class: 'qty', text: it.quantidade || '' })));
    root.append(el('div', { class: 'card' }, el('h2', { text: 'Medicamentos' }), ul));

    root.append(el('div', { class: 'card' }, el('h2', { text: 'Conferência' }),
        el('div', { class: 'muted', text: `Hash impresso na receita: ${data.hash8 || '—'}` }),
        el('div', { class: 'hash', text: data.hash || '' })));
    root.append(el('div', { class: 'alert', role: 'note', text: 'Confira se o conteúdo bate com o papel. Se diferir, não dispense.' }));
    if (ass.digital === true && query) root.append(conferenciaCard(query));
}

export function renderMessage(root, cls, title, sub) {
    root.replaceChildren(el('div', { class: `badge ${cls}`, role: 'status' }, el('div', {}, el('div', { text: title }), sub ? el('small', { text: sub }) : null)));
}

export async function consultar(query, fetchFn = fetch) {
    const res = await fetchFn(`/api/verificarReceita?${query}`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) return { kind: 'nao-encontrada' };
    if (res.status === 429) return { kind: 'limite' };
    if (!res.ok) return { kind: 'erro' };
    return { kind: 'ok', data: await res.json() };
}

async function run(query) {
    const root = $('result');
    renderMessage(root, 'st-info', 'Verificando…');
    try {
        const r = await consultar(query);
        if (r.kind === 'ok') render(root, r.data, query);
        else if (r.kind === 'nao-encontrada') renderMessage(root, 'st-erro', 'Receita NÃO encontrada', 'Confira o código. Se o papel traz um QR que não funciona, não dispense.');
        else if (r.kind === 'limite') renderMessage(root, 'st-expirada', 'Muitas consultas', 'Aguarde um minuto e tente de novo.');
        else renderMessage(root, 'st-erro', 'Não foi possível verificar agora', 'Tente novamente em instantes.');
    } catch {
        renderMessage(root, 'st-erro', 'Sem conexão', 'Verifique a internet e tente novamente.');
    }
}

function init() {
    const m = location.pathname.match(/^\/v\/([^/?#]+)/);
    const manual = $('manual');
    const idFromPath = m ? decodeURIComponent(m[1]) : '';
    if (idFromPath) run(`id=${encodeURIComponent(idFromPath)}`);
    else {
        $('result').replaceChildren();
        manual.classList.remove('hidden');
    }
    $('code-form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const code = $('code-input').value.trim();
        if (code) run(`codigo=${encodeURIComponent(code)}`);
    });
    if (idFromPath) manual.classList.remove('hidden');
}

if (typeof document !== 'undefined' && document.getElementById('code-form')) init();
