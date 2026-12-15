// src/utils/rotaUrl.js
// Navegação por endereço (URL) comum a todas as páginas: o #endereço reflete a tela aberta.
// Exemplos: prescricao.html#resultados/<id>, clinica.html#agenda, super_admin.html#medications.
// LGPD: o endereço leva só ids internos (letras, números, "_" e "-"), NUNCA nome, CPF ou outro dado do paciente.
// Funções puras (testáveis sem navegador) + `criarRoteador` (liga history.pushState e popstate).

const SEGMENTO_OK = /^[A-Za-z0-9_-]{1,128}$/;

/** Lê "#resultados/abc" → ['resultados','abc']. Segmento fora do padrão (nome, espaço, acento...) invalida o resto. */
export function lerRota(hash = '') {
    const bruto = String(hash || '').replace(/^#\/?/, '');
    if (!bruto) return [];
    const partes = [];
    for (const p of bruto.split('/')) {
        let s = p;
        try { s = decodeURIComponent(p); } catch { return partes; }
        if (!SEGMENTO_OK.test(s)) return partes;   // descarta o que não é id seguro
        partes.push(s);
    }
    return partes;
}

/** ['resultados','abc'] → "#resultados/abc". Segmentos vazios ou inseguros são ignorados (o nome do paciente nunca entra). */
export function montarHash(partes = []) {
    const ok = [];
    for (const p of partes) {
        const s = String(p ?? '');
        if (!SEGMENTO_OK.test(s)) break;
        ok.push(s);
    }
    return ok.length ? '#' + ok.join('/') : '';
}

export const mesmaRota = (a, b) => montarHash(a) === montarHash(b);

/**
 * Liga o endereço a uma página.
 *  - `aoMudar(partes, origem)`: chamado quando o endereço muda por fora (botão Voltar/Avançar, link aberto);
 *    `origem` = 'popstate'. A página redesenha a tela. Pode devolver Promise.
 *  - `precisaConfirmar()`: true se há dado não salvo; então `confirmar()` (Promise<boolean>) decide se sai.
 *  - `ir(partes, {substituir})`: usado pela página quando ELA muda de tela (push; replace se substituir ou igual).
 */
export function criarRoteador({ aoMudar, precisaConfirmar = () => false, confirmar = async () => true, janela = window } = {}) {
    let atual = montarHash(lerRota(janela.location.hash));
    let ignorar = false;

    const escrever = (hash, substituir) => {
        const url = janela.location.pathname + janela.location.search + hash;
        if (substituir) janela.history.replaceState(null, '', url); else janela.history.pushState(null, '', url);
        atual = hash;
    };

    async function aoPopstate() {
        if (ignorar) { ignorar = false; return; }
        const novo = montarHash(lerRota(janela.location.hash));
        if (novo === atual) return;
        if (precisaConfirmar() && !(await confirmar())) {
            ignorar = false;
            escrever(atual, false);   // desfaz: volta ao endereço da tela que continua aberta
            return;
        }
        atual = novo;
        await aoMudar(lerRota(janela.location.hash), 'popstate');
    }
    janela.addEventListener('popstate', aoPopstate);

    return {
        atual: () => lerRota(janela.location.hash),
        /** A página mudou de tela: reflete no endereço. Sem mudança, não faz nada. */
        ir(partes, { substituir = false } = {}) {
            const hash = montarHash(partes);
            if (hash === atual && hash === (janela.location.hash || '')) return;
            escrever(hash, substituir);
        },
        /** Pergunta antes de trocar de tela por clique (a página chama antes de mudar o estado). */
        async podeSair() { return !precisaConfirmar() || (await confirmar()); },
        parar() { janela.removeEventListener('popstate', aoPopstate); },
    };
}
