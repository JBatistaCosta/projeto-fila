// src/ui/GerenciadorClinicoPage.js
// Super Admin > Segurança > Gerenciador clínico. Liga/desliga as recomendações das calculadoras (global e por calculadora)
// e alguns avisos. Nada muda no módulo do médico até o clique em Salvar. Padrão: recomendações desligadas, avisos ligados.
// O aviso fixo "Apoio à decisão clínica ... a conferir" não é configurável. Documento: clinical_settings/calculadoras. Ver docs/gerenciador-clinico.md.

import { CALCULADORAS } from '../data/calculadoras/index.js';
import { AVISOS_CALCULADORAS, normalizarConfig, temRecomendacao } from '../utils/configClinica.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class GerenciadorClinicoPage {
    /** @param {{carregar?: Function, salvar?: Function, toast?: object}} opcoes  injetáveis para teste */
    constructor(container, { carregar = null, salvar = null, toast = null } = {}) {
        this.el = container;
        this.carregarFn = carregar;
        this.salvarFn = salvar;
        this.toast = toast;
        this.cfg = normalizarConfig(null);
        this.sujo = false;
        this.erro = '';
    }

    async servicos() {
        if (!this.carregarFn) {
            const s = await import('../services/configClinicaService.js');
            this.carregarFn = s.carregarConfigClinica; this.salvarFn = s.salvarConfigClinica;
        }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando configuração clínica…</div>';
        try { await this.servicos(); this.cfg = normalizarConfig(await this.carregarFn()); }
        catch (e) { this.erro = 'Não consegui ler a configuração: ' + (e?.message || e); }
        this.desenhar();
    }

    comRecomendacao() { return CALCULADORAS.filter(temRecomendacao); }

    linhaInterruptor({ id, rotulo, descricao, marcado, desabilitado = false, tom = 'ok' }) {
        return `<label class="flex items-start gap-3 p-3 rounded-lg border border-slate-700 bg-slate-800/60 ${desabilitado ? 'opacity-60' : ''}">
            <input type="checkbox" class="sw mt-0.5" data-tom="${tom}" data-gc="${esc(id)}" ${marcado ? 'checked' : ''} ${desabilitado ? 'disabled' : ''}>
            <span class="flex-1"><span class="block text-sm font-semibold text-white">${esc(rotulo)}</span>${descricao ? `<span class="block text-xs text-slate-400 mt-0.5">${esc(descricao)}</span>` : ''}</span></label>`;
    }

    desenhar() {
        const ativas = this.cfg.recomendacoes.ativas;
        const calcs = this.comRecomendacao().map(c => `<details class="rounded-lg border border-slate-700 bg-slate-800/40">
            <summary class="list-none cursor-pointer">${this.linhaInterruptor({ id: 'calc:' + c.id, rotulo: c.nome, descricao: 'Clique na seta para ver o texto das recomendações.', marcado: this.cfg.recomendacoes.porCalculadora[c.id] !== false, desabilitado: !ativas })}</summary>
            <div class="px-4 pb-3 text-xs text-slate-300 space-y-1">${c.faixas.filter(f => f.recomendacao).map(f => `<div><b class="text-white">${esc(f.rotulo)}:</b> ${esc(f.recomendacao)}</div>`).join('')}
                <div class="text-slate-500">Fonte: ${esc(c.recomendacoesFonte)} · a conferir</div></div></details>`).join('');
        const avisos = AVISOS_CALCULADORAS.map(a => this.linhaInterruptor({ id: 'aviso:' + a.chave, rotulo: a.rotulo, descricao: a.descricao, marcado: this.cfg.avisos[a.chave] })).join('');
        this.el.innerHTML = `<div class="p-6 max-w-3xl space-y-6">
            <div>
                <h2 class="text-2xl font-bold text-white">Gerenciador clínico</h2>
                <p class="text-sm text-slate-400 mt-1">Personaliza o que aparece nas calculadoras do módulo do médico. As mudanças só valem depois de <b>Salvar</b>. O aviso fixo "Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir." sempre aparece.</p>
            </div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <section class="space-y-2">
                <h3 class="text-sm font-bold uppercase tracking-wide text-slate-300">Recomendações das calculadoras</h3>
                ${this.linhaInterruptor({ id: 'rec:global', rotulo: 'Mostrar recomendações nos resultados', descricao: 'Chave geral. Desligada, nenhuma calculadora mostra recomendação nem a inclui no texto copiado. Padrão: desligada.', marcado: ativas })}
                <div class="space-y-2 pl-2" id="gc-calcs">${calcs}</div>
                <p class="text-xs text-slate-500">Recomendações escritas a partir das fontes citadas, ainda "a conferir" (só o responsável clínico marca como revisadas). Calculadoras sem recomendação nos dados não aparecem aqui.</p>
            </section>
            <section class="space-y-2">
                <h3 class="text-sm font-bold uppercase tracking-wide text-slate-300">Avisos das calculadoras</h3>${avisos}
            </section>
            <div class="flex items-center gap-3">
                <button id="gc-salvar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold ${this.sujo ? '' : 'opacity-50'}" ${this.sujo ? '' : 'disabled'}>Salvar</button>
                <span class="text-xs ${this.sujo ? 'text-amber-300' : 'text-slate-500'}" id="gc-estado">${this.sujo ? 'Alterações ainda não salvas' : 'Tudo salvo'}</span>
            </div></div>`;
        this.ligar();
    }

    ligar() {
        this.el.querySelectorAll('input[data-gc]').forEach(inp => inp.addEventListener('change', () => {
            const [tipo, chave] = inp.dataset.gc.split(':');
            if (tipo === 'rec') this.cfg.recomendacoes.ativas = inp.checked;
            else if (tipo === 'calc') { if (inp.checked) delete this.cfg.recomendacoes.porCalculadora[chave]; else this.cfg.recomendacoes.porCalculadora[chave] = false; }
            else if (tipo === 'aviso') this.cfg.avisos[chave] = inp.checked;
            this.sujo = true; this.desenhar();
        }));
        this.el.querySelector('#gc-salvar')?.addEventListener('click', async () => {
            try {
                await this.salvarFn(this.cfg);
                this.sujo = false; this.erro = '';
                this.toast?.success?.('Configuração clínica salva.');
            } catch (e) { this.erro = 'Não consegui salvar: ' + (e?.message || e); this.toast?.error?.(this.erro); }
            this.desenhar();
        });
    }
}
