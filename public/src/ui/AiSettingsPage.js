// src/ui/AiSettingsPage.js
// Edição da configuração de IA (system_config/ai_settings).

import { getAiSettings, updateAiSettings } from '../services/medicationProfileService.js';

const DEFAULTS = {
    providers: {
        gemini:    { enabled: true,  model: 'gemini-2.5-flash-preview-05-20',           input_cost_per_1k_brl: 0.0004, output_cost_per_1k_brl: 0.00165, daily_cap_brl: 50,  monthly_cap_brl: 500 },
        anthropic: { enabled: false, model: 'claude-haiku-4-5-20251001',  input_cost_per_1k_brl: 0.0055, output_cost_per_1k_brl: 0.0275,  daily_cap_brl: 100, monthly_cap_brl: 1000 },
    },
    routing: { simple_tasks: 'gemini', complex_tasks: 'gemini' },
    alert_email: '',
    alert_at_percent: 80,
};

export class AiSettingsPage {
    constructor(container) {
        this.container = container;
        this.settings = null;
    }

    async render() {
        this.container.innerHTML = `<div class="text-slate-500 py-12 text-center">Carregando configurações…</div>`;
        try {
            const remote = await getAiSettings();
            this.settings = mergeDeep(structuredClone(DEFAULTS), remote || {});
        } catch (err) {
            this.container.innerHTML = `<div class="text-rose-400 py-12 text-center">Erro: ${err.message}</div>`;
            return;
        }
        this._renderForm();
    }

    _renderForm() {
        const s = this.settings;
        this.container.innerHTML = `
            <div class="mb-6">
                <h2 class="text-2xl font-bold text-white">Configurações IA</h2>
                <p class="text-sm text-slate-400 mt-1">Caps de gasto, modelos e roteamento entre provedores. Valores são lidos pelas Cloud Functions a cada chamada.</p>
            </div>

            <div id="ai-form" class="space-y-6 max-w-3xl"></div>

            <div class="flex items-center gap-3 mt-6 max-w-3xl">
                <button id="ai-save" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium">Salvar</button>
                <span id="ai-status" class="text-xs text-slate-400"></span>
            </div>
        `;

        const form = this.container.querySelector('#ai-form');
        form.appendChild(this._providerCard('gemini', 'Gemini (Google)'));
        form.appendChild(this._providerCard('anthropic', 'Anthropic (Claude)'));
        form.appendChild(this._routingCard());
        form.appendChild(this._alertsCard());

        this.container.querySelector('#ai-save').addEventListener('click', () => this._save());
    }

    _providerCard(key, title) {
        const p = this.settings.providers[key];
        const wrap = document.createElement('div');
        wrap.className = 'bg-slate-800/40 border border-slate-700 rounded-lg p-4';
        wrap.innerHTML = `
            <div class="flex items-center justify-between mb-3">
                <h3 class="text-sm font-semibold text-white">${title}</h3>
                <label class="flex items-center gap-2 text-xs text-slate-300">
                    <input type="checkbox" data-path="providers.${key}.enabled" ${p.enabled ? 'checked' : ''} class="accent-emerald-500">
                    Habilitado
                </label>
            </div>
            <div class="grid grid-cols-2 gap-3 text-xs">
                ${labeled('Modelo', `<input type="text" data-path="providers.${key}.model" value="${attr(p.model)}" class="${INPUT_CLS}">`)}
                ${labeled('Custo input (BRL/1k tokens)', `<input type="number" step="0.0001" data-path="providers.${key}.input_cost_per_1k_brl" value="${p.input_cost_per_1k_brl}" class="${INPUT_CLS}">`)}
                ${labeled('Custo output (BRL/1k tokens)', `<input type="number" step="0.0001" data-path="providers.${key}.output_cost_per_1k_brl" value="${p.output_cost_per_1k_brl}" class="${INPUT_CLS}">`)}
                ${labeled('Cap diário (BRL)', `<input type="number" step="1" data-path="providers.${key}.daily_cap_brl" value="${p.daily_cap_brl}" class="${INPUT_CLS}">`)}
                ${labeled('Cap mensal (BRL)', `<input type="number" step="1" data-path="providers.${key}.monthly_cap_brl" value="${p.monthly_cap_brl}" class="${INPUT_CLS}">`)}
            </div>
        `;
        this._wireInputs(wrap);
        return wrap;
    }

    _routingCard() {
        const wrap = document.createElement('div');
        wrap.className = 'bg-slate-800/40 border border-slate-700 rounded-lg p-4';
        wrap.innerHTML = `
            <h3 class="text-sm font-semibold text-white mb-3">Roteamento automático</h3>
            <p class="text-xs text-slate-400 mb-3">Quando o cliente pedir <code>provider: 'auto'</code>, qual provedor usar conforme complexidade do campo.</p>
            <div class="grid grid-cols-2 gap-3 text-xs">
                ${labeled('Tarefas simples', selectProvider('routing.simple_tasks',  this.settings.routing.simple_tasks))}
                ${labeled('Tarefas complexas', selectProvider('routing.complex_tasks', this.settings.routing.complex_tasks))}
            </div>
        `;
        this._wireInputs(wrap);
        return wrap;
    }

    _alertsCard() {
        const wrap = document.createElement('div');
        wrap.className = 'bg-slate-800/40 border border-slate-700 rounded-lg p-4';
        wrap.innerHTML = `
            <h3 class="text-sm font-semibold text-white mb-3">Alertas (soft cap)</h3>
            <div class="grid grid-cols-2 gap-3 text-xs">
                ${labeled('Email para alerta', `<input type="email" data-path="alert_email" value="${attr(this.settings.alert_email || '')}" class="${INPUT_CLS}">`)}
                ${labeled('Threshold (% do cap)', `<input type="number" min="50" max="99" data-path="alert_at_percent" value="${this.settings.alert_at_percent}" class="${INPUT_CLS}">`)}
            </div>
        `;
        this._wireInputs(wrap);
        return wrap;
    }

    _wireInputs(root) {
        root.querySelectorAll('[data-path]').forEach(el => {
            el.addEventListener('change', () => {
                const path = el.dataset.path;
                let value;
                if (el.type === 'checkbox')      value = el.checked;
                else if (el.type === 'number')    value = el.value === '' ? null : Number(el.value);
                else                              value = el.value;
                setByPath(this.settings, path, value);
            });
        });
    }

    async _save() {
        const status = this.container.querySelector('#ai-status');
        try {
            status.textContent = 'Salvando…';
            await updateAiSettings(this.settings);
            status.textContent = '✓ Salvo';
            setTimeout(() => { status.textContent = ''; }, 2000);
        } catch (err) {
            status.textContent = `✗ ${err.message}`;
        }
    }
}

const INPUT_CLS = 'w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-white';

function selectProvider(path, current) {
    return `
        <select data-path="${path}" class="${INPUT_CLS}">
            <option value="gemini"    ${current === 'gemini'    ? 'selected' : ''}>Gemini</option>
            <option value="anthropic" ${current === 'anthropic' ? 'selected' : ''}>Anthropic</option>
        </select>
    `;
}

function labeled(label, html) {
    return `<label class="block"><span class="block text-slate-400 mb-1">${label}</span>${html}</label>`;
}

function attr(s) {
    return String(s ?? '').replace(/"/g, '&quot;');
}

function setByPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = {};
        cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
}

function mergeDeep(target, source) {
    if (typeof target !== 'object' || target == null) return source;
    if (typeof source !== 'object' || source == null) return target;
    const out = Array.isArray(target) ? [...target] : { ...target };
    for (const k of Object.keys(source)) {
        out[k] = (typeof out[k] === 'object' && typeof source[k] === 'object')
            ? mergeDeep(out[k], source[k])
            : source[k];
    }
    return out;
}
