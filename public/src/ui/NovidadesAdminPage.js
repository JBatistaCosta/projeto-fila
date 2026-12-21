// Super Admin > Segurança > Novidades do sistema. Escrever, editar, publicar e despublicar as entradas da área de novidades
// (janela "🆕 Novidades" de todas as telas). Nunca apaga: despublicar esconde. Ver docs/novidades-do-sistema.md.
import { validarNovidade, ordenarNovidades, mudancasDoTexto, dataBr } from '../utils/novidades.js';
import { paginar } from '../utils/paginacao.js';
import { NOVIDADES_INICIAIS } from '../data/novidadesIniciais.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const IN = 'w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white';

export class NovidadesAdminPage {
    constructor(container, { carregar = null, salvar = null, semear = null, toast = null } = {}) {
        this.el = container; this.carregarFn = carregar; this.salvarFn = salvar; this.semearFn = semear; this.toast = toast;
        this.itens = []; this.pagina = 1; this.edit = null; this.erros = []; this.erro = '';
    }

    async servicos() {
        if (!this.carregarFn) {
            const s = await import('../services/novidadesService.js');
            this.carregarFn = () => s.carregarNovidades({ todas: true }); this.salvarFn = s.salvarNovidade; this.semearFn = s.semearNovidades;
        }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando…</div>';
        try { await this.servicos(); this.itens = ordenarNovidades(await this.carregarFn()); } catch (e) { this.erro = 'Não consegui ler as novidades: ' + (e?.message || e); }
        this.desenhar();
    }

    desenhar() {
        const p = paginar(this.itens, this.pagina); this.pagina = p.pagina;
        const linhas = p.itens.map((n) => `<div class="p-3 rounded-lg border border-slate-700 bg-slate-800/60 flex items-start gap-3" data-nov-linha="${esc(n.id)}">
            <div class="flex-1 min-w-0"><div class="text-sm font-semibold text-white">${esc(n.titulo)}</div>
                <div class="text-xs text-slate-400">${esc(dataBr(n.data))}${n.versao ? ' · v' + esc(n.versao) : ''} · ${(n.mudancas || []).length} mudança(s)</div>
                <div class="text-xs text-slate-300 mt-1">${esc(n.resumo)}</div></div>
            <span class="text-xs px-2 py-1 rounded-full whitespace-nowrap ${n.publicado ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-600/40 text-slate-300'}">${n.publicado ? 'publicada' : 'rascunho'}</span>
            <div class="flex flex-col gap-1"><button class="text-xs text-sky-300" data-nov-edit="${esc(n.id)}">Editar</button>
                <button class="text-xs ${n.publicado ? 'text-amber-300' : 'text-emerald-300'}" data-nov-pub="${esc(n.id)}">${n.publicado ? 'Despublicar' : 'Publicar'}</button></div></div>`).join('')
            || '<div class="text-sm text-slate-400 p-3">Nenhuma novidade ainda. Use "Carregar histórico inicial" ou "+ Nova novidade".</div>';
        const nav = p.paginas > 1 ? `<div class="flex items-center gap-3 text-sm text-slate-300"><button data-nov-pg="${p.pagina - 1}" ${p.pagina <= 1 ? 'disabled' : ''} class="px-2 py-1 rounded bg-slate-800 disabled:opacity-40">‹</button>${p.de}–${p.ate} de ${p.total}<button data-nov-pg="${p.pagina + 1}" ${p.pagina >= p.paginas ? 'disabled' : ''} class="px-2 py-1 rounded bg-slate-800 disabled:opacity-40">›</button></div>` : '';
        this.el.innerHTML = `<div class="p-6 max-w-4xl space-y-4">
            <div><h2 class="text-2xl font-bold text-white">Novidades do sistema</h2>
                <p class="text-sm text-slate-400 mt-1">O que você publicar aparece na janela "🆕 Novidades" de todos os usuários logados, com bolinha para quem ainda não leu. Escreva em linguagem simples, sem dado de paciente. Nada é apagado: "Despublicar" só esconde.</p></div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <div class="flex gap-2"><button id="nov-nova" class="px-3 py-2 rounded-lg bg-sky-600 text-white text-sm">+ Nova novidade</button>
                <button id="nov-semear" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-sm">Carregar histórico inicial (rascunhos)</button></div>
            ${this.edit ? this.formulario() : ''}
            <div class="space-y-2">${linhas}</div>${nav}</div>`;
        this.ligar();
    }

    formulario() {
        const e = this.edit;
        return `<div class="p-4 rounded-lg border border-sky-500/40 bg-slate-800/60 space-y-2" id="nov-form">
            <div class="text-sm font-semibold text-white">${e.id ? 'Editar novidade' : 'Nova novidade'}</div>
            ${this.erros.length ? `<div class="rounded border border-red-500/40 bg-red-500/10 text-red-200 text-xs p-2">${this.erros.map(esc).join('<br>')}</div>` : ''}
            <label class="block text-xs text-slate-300">Título<input id="nov-titulo" class="${IN}" value="${esc(e.titulo)}" maxlength="90"></label>
            <label class="block text-xs text-slate-300">Resumo (uma ou duas frases)<textarea id="nov-resumo" rows="2" class="${IN}" maxlength="280">${esc(e.resumo)}</textarea></label>
            <label class="block text-xs text-slate-300">Mudanças (uma por linha)<textarea id="nov-mud" rows="5" class="${IN}">${esc(e.mudancasTexto)}</textarea></label>
            <div class="grid grid-cols-2 gap-3"><label class="text-xs text-slate-300">Data<input id="nov-data" type="date" class="${IN}" value="${esc(e.data)}"></label>
                <label class="text-xs text-slate-300">Versão (opcional)<input id="nov-versao" class="${IN}" value="${esc(e.versao)}" maxlength="40"></label></div>
            <label class="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" id="nov-pub" ${e.publicado ? 'checked' : ''}> Publicar agora</label>
            <div class="flex gap-2"><button id="nov-salvar" class="px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm">Salvar</button>
                <button id="nov-cancelar" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-sm">Cancelar</button></div></div>`;
    }

    lerForm() {
        const v = (id) => this.el.querySelector(id)?.value ?? '';
        return { id: this.edit.id, titulo: v('#nov-titulo'), resumo: v('#nov-resumo'), mudancas: mudancasDoTexto(v('#nov-mud')), data: v('#nov-data'), versao: v('#nov-versao'), publicado: !!this.el.querySelector('#nov-pub')?.checked };
    }

    async gravar(id, doc, msg) {
        try { await this.salvarFn(id, doc); this.toast?.show(msg, 'success'); await this.render(); }
        catch (e) { this.erro = 'Não consegui salvar: ' + (e?.message || e); this.desenhar(); }
    }

    ligar() {
        const q = (s) => this.el.querySelector(s);
        q('#nov-nova')?.addEventListener('click', () => { this.edit = { id: null, titulo: '', resumo: '', mudancasTexto: '', data: hojeISO(), versao: '', publicado: false }; this.erros = []; this.desenhar(); });
        q('#nov-semear')?.addEventListener('click', async () => {
            try { const n = await this.semearFn(NOVIDADES_INICIAIS, this.itens); this.toast?.show(n ? `${n} rascunho(s) criado(s). Revise e publique.` : 'O histórico inicial já estava carregado.', n ? 'success' : 'info'); await this.render(); }
            catch (e) { this.erro = 'Não consegui carregar: ' + (e?.message || e); this.desenhar(); }
        });
        q('#nov-cancelar')?.addEventListener('click', () => { this.edit = null; this.erros = []; this.desenhar(); });
        q('#nov-salvar')?.addEventListener('click', async () => {
            const d = this.lerForm(), r = validarNovidade(d);
            if (!r.ok) { this.erros = r.erros; this.edit = { ...this.edit, ...d, mudancasTexto: d.mudancas.join('\n') }; this.desenhar(); return; }
            this.edit = null; this.erros = []; await this.gravar(d.id, r.doc, d.publicado ? 'Novidade salva e publicada.' : 'Rascunho salvo.');
        });
        this.el.querySelectorAll('[data-nov-edit]').forEach((b) => b.addEventListener('click', () => {
            const n = this.itens.find((x) => x.id === b.dataset.novEdit); if (!n) return;
            this.edit = { id: n.id, titulo: n.titulo, resumo: n.resumo, mudancasTexto: (n.mudancas || []).join('\n'), data: n.data, versao: n.versao || '', publicado: n.publicado === true }; this.erros = []; this.desenhar();
            this.el.querySelector('#nov-form')?.scrollIntoView?.({ block: 'nearest' });
        }));
        this.el.querySelectorAll('[data-nov-pub]').forEach((b) => b.addEventListener('click', () => {
            const n = this.itens.find((x) => x.id === b.dataset.novPub); if (!n) return;
            this.gravar(n.id, { publicado: !n.publicado }, n.publicado ? 'Novidade despublicada.' : 'Novidade publicada.');
        }));
        this.el.querySelectorAll('[data-nov-pg]').forEach((b) => b.addEventListener('click', () => { if (!b.disabled) { this.pagina = Number(b.dataset.novPg); this.desenhar(); } }));
    }
}
