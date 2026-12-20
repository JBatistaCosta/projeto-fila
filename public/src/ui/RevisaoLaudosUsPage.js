// Super Admin > Segurança > Modelos de laudo US. Lista os modelos, mostra o texto de cada órgão e permite marcar como
// revisado (um a um ou vários), com nome do revisor e data. Ver docs/laudos-ultrassonografia.md.
import { MODELOS_LAUDO_US } from '../data/laudosUs.js';
import { estadoModeloLaudo, validarMeta, aplicarRevisaoLaudos } from '../utils/revisaoLaudosUs.js';
import { paginar } from '../utils/paginacao.js';
import { aprimorarCampoData } from './CampoData.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const SEM = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ESTADOS = [['todos', 'Todos'], ['a_conferir', 'A conferir'], ['desatualizado', 'Desatualizados'], ['revisado', 'Revisados']];
const ROTULO = { a_conferir: 'a conferir', desatualizado: 'revisão desatualizada', revisado: 'revisado' };
const COR = { a_conferir: 'bg-slate-600/40 text-slate-300', desatualizado: 'bg-amber-500/20 text-amber-300', revisado: 'bg-emerald-500/20 text-emerald-300' };

export class RevisaoLaudosUsPage {
    constructor(container, { carregar = null, salvar = null, toast = null, usuario = '', uid = null, modelos = MODELOS_LAUDO_US } = {}) {
        this.el = container; this.carregarFn = carregar; this.salvarFn = salvar; this.toast = toast;
        this.usuario = usuario; this.uid = uid; this.modelos = modelos;
        this.revisoes = {}; this.busca = ''; this.estado = 'todos'; this.pagina = 1; this.abertos = new Set();
        this.sel = new Set(); this.revisor = usuario; this.data = hojeISO(); this.obs = ''; this.erro = ''; this.erro2 = '';
    }

    async servicos() {
        if (!this.carregarFn) { const s = await import('../services/revisaoLaudosUsService.js'); this.carregarFn = s.carregarRevisoesLaudos; this.salvarFn = s.salvarRevisoesLaudos; }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
        if (!this.usuario && !this.uid) {
            try { const { auth } = await import('../config/firebase.js'); this.usuario = auth.currentUser?.displayName || auth.currentUser?.email || ''; this.uid = auth.currentUser?.uid || null; this.revisor = this.usuario; } catch { /* sem login no teste */ }
        }
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando modelos…</div>';
        try { await this.servicos(); this.revisoes = await this.carregarFn(); }
        catch (e) { this.erro = 'Não consegui ler as revisões: ' + (e?.message || e); }
        this.desenhar();
    }

    estadoDe(m) { return estadoModeloLaudo(m, this.revisoes[m.id]); }

    filtrados() {
        const b = SEM(this.busca);
        return this.modelos.filter((m) => (this.estado === 'todos' || this.estadoDe(m) === this.estado) && (!b || SEM(`${m.titulo} ${m.id}`).includes(b)));
    }

    detalhe(m) {
        return (m.orgaos || []).map((o) => `<div class="mt-2"><div class="text-xs font-semibold text-slate-300">${esc(o.nome)}</div>
            <div class="text-xs text-emerald-200">Normal: ${esc(o.normal || '')}</div>
            ${(o.opcoes || []).map((op) => `<div class="text-xs text-slate-300">• ${esc(op.achado)}${op.impressao ? ` <span class="text-amber-300">→ ${esc(op.impressao)}</span>` : ''}</div>`).join('')}
            ${(o.medidas || []).length ? `<div class="text-xs text-slate-400">Medidas: ${(o.medidas).map((x) => esc(x.rotulo)).join(', ')}</div>` : ''}</div>`).join('');
    }

    desenhar() {
        const todos = this.modelos.map((m) => this.estadoDe(m));
        const cont = (k) => todos.filter((e) => e === k).length;
        const lista = this.filtrados();
        const p = paginar(lista, this.pagina); this.pagina = p.pagina;
        const linhas = p.itens.map((m) => {
            const e = this.estadoDe(m), r = this.revisoes[m.id], aberto = this.abertos.has(m.id);
            return `<div class="p-3 rounded-lg border border-slate-700 bg-slate-800/60" data-lus-linha="${esc(m.id)}">
                <label class="flex items-start gap-3"><input type="checkbox" class="mt-1" data-lus-sel="${esc(m.id)}" ${this.sel.has(m.id) ? 'checked' : ''}>
                    <span class="flex-1 min-w-0"><span class="block text-sm font-semibold text-white">${esc(m.titulo)}</span>
                        <span class="block text-xs text-slate-400">${(m.orgaos || []).length} órgão(s)</span>
                        ${r?.revisado ? `<span class="block text-xs text-slate-500">${e === 'desatualizado' ? 'Revisado antes de o modelo mudar: ' : 'Revisado por '}${esc(r.revisor)}, ${esc(br(r.data))}${r.obs ? ' · ' + esc(r.obs) : ''}</span>` : ''}</span>
                    <span class="text-xs px-2 py-1 rounded-full ${COR[e]} whitespace-nowrap">${ROTULO[e]}</span></label>
                <button class="text-xs text-sky-300 mt-1" data-lus-ver="${esc(m.id)}">${aberto ? 'Esconder texto' : 'Ver texto do modelo'}</button>
                ${aberto ? this.detalhe(m) : ''}</div>`;
        }).join('') || '<div class="text-sm text-slate-400 p-3">Nenhum modelo nesse filtro.</div>';
        const sel = (id, k, opcoes) => `<select id="${id}" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white">${opcoes.map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
        this.el.innerHTML = `<div class="p-6 max-w-4xl space-y-4">
            <div><h2 class="text-2xl font-bold text-white">Modelos de laudo de ultrassonografia</h2>
                <p class="text-sm text-slate-400 mt-1">Todos nascem "a conferir". Abra o texto, confira frases e medidas, marque os corretos e salve com seu nome e a data. Se um modelo mudar depois, a revisão vira "desatualizada".</p></div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <div class="flex flex-wrap items-center gap-2">
                <input id="lus-busca" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white" placeholder="Buscar exame" value="${esc(this.busca)}">
                ${sel('lus-estado', this.estado, ESTADOS.map(([k, t]) => [k, k === 'todos' ? `${t} (${todos.length})` : `${t} (${cont(k)})`]))}</div>
            <div class="p-3 rounded-lg border border-slate-700 bg-slate-800/40 space-y-2">
                <div class="grid grid-cols-2 gap-3"><label class="text-xs text-slate-300">Nome do revisor<input id="lus-nome" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.revisor)}"></label>
                    <label class="text-xs text-slate-300">Data da revisão<input id="lus-data" type="date" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.data)}"></label></div>
                <label class="block text-xs text-slate-300">Observação<input id="lus-obs" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.obs)}"></label>
                <div class="flex flex-wrap items-center gap-2 text-xs">
                    <button id="lus-pag" class="px-3 py-1.5 rounded bg-slate-700 text-white">Selecionar esta página</button>
                    <button id="lus-limpar" class="px-3 py-1.5 rounded bg-slate-700 text-white">Limpar seleção</button>
                    <span class="text-slate-400">${this.sel.size} selecionado(s)</span></div>
                <div class="flex flex-wrap items-center gap-2">
                    <button id="lus-revisar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-40" ${this.sel.size ? '' : 'disabled'}>Marcar selecionados como revisados</button>
                    <button id="lus-desfazer" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-xs disabled:opacity-40" ${this.sel.size ? '' : 'disabled'}>Voltar a "a conferir"</button></div>
                ${this.erro2 ? `<div class="text-sm text-red-300">${esc(this.erro2)}</div>` : ''}</div>
            <div class="space-y-2">${linhas}</div>
            <div class="flex items-center gap-3 text-xs text-slate-400">
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="lus-ant" ${p.pagina <= 1 ? 'disabled' : ''}>← Anterior</button>
                <span>${p.de}–${p.ate} de ${p.total} · página ${p.pagina} de ${p.paginas}</span>
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="lus-prox" ${p.pagina >= p.paginas ? 'disabled' : ''}>Próxima →</button></div></div>`;
        this.ligar(p);
    }

    guardar() {
        const g = (id) => this.el.querySelector(id);
        if (g('#lus-nome')) this.revisor = g('#lus-nome').value;
        if (g('#lus-data')) this.data = g('#lus-data').value;
        if (g('#lus-obs')) this.obs = g('#lus-obs').value;
    }

    ligar(p) {
        const q = (s) => this.el.querySelector(s);
        const b = q('#lus-busca');
        b?.addEventListener('input', () => { this.guardar(); this.busca = b.value; this.pagina = 1; this.desenhar(); const n = q('#lus-busca'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
        q('#lus-estado')?.addEventListener('change', (e) => { this.guardar(); this.estado = e.target.value; this.pagina = 1; this.desenhar(); });
        q('#lus-ant')?.addEventListener('click', () => { this.guardar(); this.pagina--; this.desenhar(); });
        q('#lus-prox')?.addEventListener('click', () => { this.guardar(); this.pagina++; this.desenhar(); });
        this.el.querySelectorAll('[data-lus-sel]').forEach((c) => c.addEventListener('change', () => { this.guardar(); c.checked ? this.sel.add(c.dataset.lusSel) : this.sel.delete(c.dataset.lusSel); this.desenhar(); }));
        this.el.querySelectorAll('[data-lus-ver]').forEach((c) => c.addEventListener('click', () => { this.guardar(); const id = c.dataset.lusVer; this.abertos.has(id) ? this.abertos.delete(id) : this.abertos.add(id); this.desenhar(); }));
        q('#lus-pag')?.addEventListener('click', () => { this.guardar(); p.itens.forEach((m) => this.sel.add(m.id)); this.desenhar(); });
        q('#lus-limpar')?.addEventListener('click', () => { this.guardar(); this.sel.clear(); this.desenhar(); });
        const d = q('#lus-data'); if (d) { aprimorarCampoData(d); d.addEventListener('change', () => this.guardar()); }
        q('#lus-revisar')?.addEventListener('click', () => this.salvar(true));
        q('#lus-desfazer')?.addEventListener('click', () => this.salvar(false));
    }

    async salvar(revisado) {
        this.guardar(); this.erro2 = '';
        const erro = validarMeta({ revisor: this.revisor, data: this.data });
        if (erro) { this.erro2 = erro; return this.desenhar(); }
        const itens = aplicarRevisaoLaudos(this.modelos.filter((m) => this.sel.has(m.id)), revisado, { revisor: this.revisor, data: this.data, obs: this.obs, uid: this.uid });
        try {
            await this.salvarFn(itens);
            itens.forEach(({ id, doc }) => { this.revisoes[id] = doc; });
            this.toast?.success?.(revisado ? `${itens.length} modelo(s) marcados como revisados.` : `${itens.length} modelo(s) voltaram a "a conferir".`);
            this.sel.clear(); this.obs = '';
        } catch (e) { this.erro2 = 'Não consegui salvar: ' + (e?.message || e); }
        this.desenhar();
    }
}
