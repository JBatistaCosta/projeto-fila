// src/utils/versionChecker.js
// Gerenciamento de versão: avisa o usuário quando há uma versão nova do sistema e SÓ atualiza (recarrega a página)
// depois que ele autorizar. Nunca recarrega sozinho: quem está digitando uma receita não perde o que fez.
//
// Como funciona: o deploy grava public/version.json (scripts/updateVersion.mjs, chamado pelo predeploy do firebase.json).
// A página guarda a versão que carregou; a cada 5 min (aba visível) e ao voltar para a aba, compara com o servidor.
// Se mudou, aparece um aviso fixo com "Atualizar agora" e "Depois" (volta a avisar em 10 min).
// Não depende de Firebase nem de SweetAlert2, então vale para qualquer página. Ver docs/versao-do-sistema.md.

const POLL_MS = 5 * 60 * 1000;      // verificação periódica
const ADIAR_MS = 10 * 60 * 1000;    // "Depois": não incomoda de novo por este tempo
const VERSION_URL = '/version.json';
const ID_AVISO = 'aviso-nova-versao';

/** Pura: o que fazer com a versão lida. 'nada' (igual/sem leitura), 'adiado' (usuário disse "Depois") ou 'avisar'. */
export function decidirAviso({ atual, nova, adiadoAte = 0, agora = Date.now() } = {}) {
    if (!atual || !nova || atual === nova) return 'nada';
    return agora < adiadoAte ? 'adiado' : 'avisar';
}

/** Pura: texto do aviso. `temAlteracoes` troca a dica pelo alerta de dado não salvo. */
export function textoAviso({ temAlteracoes = false } = {}) {
    return {
        titulo: '🔄 Nova versão disponível',
        detalhe: temAlteracoes
            ? '⚠️ Você tem alterações não salvas. Salve antes de atualizar, senão elas se perdem.'
            : 'Há melhorias prontas. Se estiver no meio de algo, termine e salve antes de atualizar.',
    };
}

let _atual = null;
let _adiadoAte = 0;
let _verificando = false;
let _opcoes = {};

async function lerVersao() {
    try {
        const r = await fetch(`${VERSION_URL}?_=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return null;
        return (await r.json()).version ?? null;
    } catch { return null; }
}

function mostrarAviso() {
    const { temAlteracoes, onBeforeReload } = _opcoes;
    const t = textoAviso({ temAlteracoes: !!temAlteracoes?.() });
    let caixa = document.getElementById(ID_AVISO);
    if (!caixa) {
        caixa = document.createElement('div');
        caixa.id = ID_AVISO;
        caixa.setAttribute('role', 'alertdialog');
        caixa.setAttribute('aria-live', 'polite');
        caixa.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99990;background:#fff;border:1px solid #93c5fd;border-left:5px solid #2563eb;border-radius:10px;padding:12px 14px;box-shadow:0 10px 30px rgba(15,23,42,.3);width:calc(100vw - 24px);max-width:460px;box-sizing:border-box;font:14px/1.4 system-ui,Arial,sans-serif;color:#0f172a';
        document.body.appendChild(caixa);
    }
    caixa.innerHTML = '';
    const tit = document.createElement('b'); tit.textContent = t.titulo; tit.style.display = 'block';
    const det = document.createElement('div'); det.textContent = t.detalhe; det.style.cssText = 'margin:4px 0 10px;color:#334155;font-size:13px';
    const linha = document.createElement('div'); linha.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
    const depois = document.createElement('button'); depois.type = 'button'; depois.textContent = 'Depois';
    depois.style.cssText = 'padding:8px 14px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;cursor:pointer;font-size:14px';
    const ok = document.createElement('button'); ok.type = 'button'; ok.textContent = 'Atualizar agora'; ok.id = 'btn-atualizar-versao';
    ok.style.cssText = 'padding:8px 14px;border:0;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600';
    depois.addEventListener('click', () => { _adiadoAte = Date.now() + ADIAR_MS; caixa.remove(); });
    ok.addEventListener('click', () => { try { onBeforeReload?.(); } catch (e) { console.warn('[versão] onBeforeReload:', e); } location.reload(); });
    if (typeof _opcoes.aoVerNovidades === 'function') {   // link para a área de novidades (não recarrega nada)
        const ver = document.createElement('button'); ver.type = 'button'; ver.textContent = 'Ver o que mudou'; ver.id = 'btn-ver-novidades';
        ver.style.cssText = 'margin-right:auto;border:0;background:none;color:#2563eb;cursor:pointer;font-size:13px;text-decoration:underline';
        ver.addEventListener('click', () => { try { _opcoes.aoVerNovidades(); } catch (e) { console.warn('[versão] novidades:', e); } });
        linha.append(ver);
    }
    linha.append(depois, ok);
    caixa.append(tit, det, linha);
}

async function verificar() {
    if (_verificando) return;
    _verificando = true;
    try {
        const nova = await lerVersao();
        const acao = decidirAviso({ atual: _atual, nova, adiadoAte: _adiadoAte });
        if (acao === 'avisar') mostrarAviso();
    } finally { _verificando = false; }
}

/**
 * Liga o gerenciamento de versão na página.
 * `onBeforeReload`: chamado logo antes de recarregar (ex.: guardar contexto). `temAlteracoes`: devolve true se há dado não salvo (muda a dica do aviso).
 */
export async function initVersionChecker({ onBeforeReload, temAlteracoes, aoVerNovidades } = {}) {
    _opcoes = { onBeforeReload, temAlteracoes, aoVerNovidades };
    _atual = await lerVersao();
    if (!_atual) return;   // sem version.json (ex.: servidor local): não avisa nada
    setInterval(() => { if (!document.hidden) verificar(); }, POLL_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) verificar(); });
}

/** Alça de teste/diagnóstico: versão com que esta página abriu. */
export const versaoCarregada = () => _atual;
