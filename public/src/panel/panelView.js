// src/panel/panelView.js
// Monta um painel num host DOM, escolhendo dinamicamente o layout configurado.
// Retorna { update(state), destroy() } — usado tanto pela TV standalone quanto
// pelo modal Painel embutido no SPA.

const _layoutCache = {};

async function _loadLayout(layoutId) {
    if (_layoutCache[layoutId]) return _layoutCache[layoutId];
    let mod;
    switch (layoutId) {
        case 'model1': mod = await import('./layouts/layoutModel1.js'); break;
        case 'model2': mod = await import('./layouts/layoutModel2.js'); break;
        case 'model3': mod = await import('./layouts/layoutModel3.js'); break;
        default:       mod = await import('./layouts/layoutModel1.js'); break;
    }
    _layoutCache[layoutId] = mod;
    return mod;
}

/**
 * Lista de layouts disponíveis (para selects e previews em telas admin).
 */
export const AVAILABLE_LAYOUTS = [
    { id: 'model1', name: 'Modelo 1 — Modal SPA (claro, com logos)' },
    { id: 'model2', name: 'Modelo 2 — TV Standalone (escuro, ticker)' },
    { id: 'model3', name: 'Modelo 3 — Anúncios + Histórico + Faixa' },
];

/**
 * Monta o painel.
 * @param {HTMLElement} host
 * @param {object} options
 * @param {object} options.panelConfig  - { layout, name, historyLimit, showTicker, showClock, ... }
 * @param {object} [options.meta]       - { instName, locationName, logo1, logo2 }
 */
export async function mountPanelView(host, options = {}) {
    if (!host) throw new Error('mountPanelView: host element required');
    const cfg = options.panelConfig || { layout: 'model1' };
    const meta = options.meta || {};

    let currentState = { currentCall: null, history: [], announcement: null, waitingCount: 0, clock: '', dateStr: '' };
    let layoutMod = await _loadLayout(cfg.layout || 'model1');

    function _layoutOpts() {
        return {
            instName: meta.instName,
            locationName: meta.locationName,
            logo1: meta.logo1,
            logo2: meta.logo2,
            showTicker: cfg.showTicker,
            showClock: cfg.showClock,
            historyLimit: cfg.historyLimit,
        };
    }

    function _renderClock() {
        const now = new Date();
        currentState.clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = now.getFullYear();
        currentState.dateStr = `${days[now.getDay()]}, ${dd}/${mm}/${yyyy}`;
    }
    _renderClock();
    const clockTimer = setInterval(() => {
        _renderClock();
        layoutMod.patch(host, currentState, _layoutOpts());
    }, 15000);

    // Render inicial vazio
    host.innerHTML = layoutMod.render(currentState, _layoutOpts());

    return {
        /** Atualiza o estado e re-renderiza. */
        update(newState) {
            currentState = { ...currentState, ...newState };
            _renderClock();
            layoutMod.patch(host, currentState, _layoutOpts());
        },
        /** Troca o layout em runtime (útil em preview). */
        async setLayout(layoutId) {
            layoutMod = await _loadLayout(layoutId);
            cfg.layout = layoutId;
            layoutMod.patch(host, currentState, _layoutOpts());
        },
        /** Atualiza meta (nome inst, local, logos). */
        setMeta(newMeta) {
            Object.assign(meta, newMeta || {});
            layoutMod.patch(host, currentState, _layoutOpts());
        },
        destroy() {
            clearInterval(clockTimer);
            if (host) host.innerHTML = '';
        },
    };
}

/**
 * Helper sync para preview estático (sem ciclo de vida) — útil em modais admin.
 */
export async function renderPreview(layoutId, mockState, opts) {
    const mod = await _loadLayout(layoutId);
    return mod.render(mockState, { ...opts, preview: true });
}
