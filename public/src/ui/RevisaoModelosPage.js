// src/ui/RevisaoModelosPage.js
// Super Admin > Segurança > Modelos de prescrição. Lista os modelos por lote, mostra a receita gerada e permite marcar
// como revisado (um a um, a página ou o filtro inteiro), com nome do revisor e data. Ver docs/modelos-prescricao.md.
import { MODELOS_PRESCRICAO } from '../data/modelosPrescricao.js';
import { textoModelo, estadoModelo, validarMeta, aplicarRevisaoLote, exportarModelosMarkdown, LOTES } from '../utils/revisaoModelos.js';
import { paginar } from '../utils/paginacao.js';
import { aprimorarCampoData } from './CampoData.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const SEM = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ESTADOS = [['todos', 'Todos'], ['a_conferir', 'A conferir'], ['desatualizado', 'Desatualizados'], ['revisado', 'Revisados']];
const ROTULO = { a_conferir: 'a conferir', desatualizado: 'revisão desatualizada', revisado: 'revisado' };
const COR = { a_conferir: 'bg-slate-600/40 text-slate-300', desatualizado: 'bg-amber-500/20 text-amber-300', revisado: 'bg-emerald-500/20 text-emerald-300' };

export class RevisaoModelosPage {
    /** @param {{carregar?:Function, salvar?:Function, toast?:object, usuario?:string, uid?:string, modelos?:object[]}} opcoes injetáveis para teste */
    constructor(container, { carregar = null, salvar = null, toast = null, usuario = '', uid = null, modelos = MODELOS_PRESCRICAO } = {}) {
        this.el = container; this.carregarFn = carregar; this.salvarFn = salvar; this.toast = toast;
        this.usuario = usuario; this.uid = uid; this.modelos = modelos;
        this.revisoes = {}; this.busca = ''; this.estado = 'todos'; this.lote = 'todos'; this.publico = 'todos'; this.pagina = 1;
        this.sel = new Set(); this.revisor = usuario; this.data = hojeISO(); this.obs = ''; this.erro = '';
    }

    async servicos() {
        if (!this.carregarFn) { const s = await import('../services/revisaoModelosService.js'); this.carregarFn = s.carregarRevisoesModelos; this.salvarFn = s.salvarRevisoesModelos; }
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

    estadoDe(m) { return estadoModelo(m, this.revisoes[m.id]); }

    filtrados() {
        const b = SEM(this.busca);
        return this.modelos.filter((m) =>
            (this.estado === 'todos' || this.estadoDe(m) === this.estado)
            && (this.lote === 'todos' || String(m.lote) === this.lote)
            && (this.publico === 'todos' || m.publico === this.publico)
            && (!b || SEM(`${m.ativo} ${m.titulo} ${m.indicacao}`).includes(b)));
    }

    desenhar() {
        const todos = this.modelos.map((m) => this.estadoDe(m));
        const cont = (k) => todos.filter((e) => e === k).length;
        const lista = this.filtrados();
        const p = paginar(lista, this.pagina); this.pagina = p.pagina;
        const linhas = p.itens.map((m) => {
            const e = this.estadoDe(m), r = this.revisoes[m.id];
            return `<div class="p-3 rounded-lg border border-slate-700 bg-slate-800/60 space-y-1" data-mod-linha="${esc(m.id)}">
                <label class="flex items-start gap-3"><input type="checkbox" class="mt-1" data-mod-sel="${esc(m.id)}" ${this.sel.has(m.id) ? 'checked' : ''}>
                    <span class="flex-1 min-w-0"><span class="block text-sm font-semibold text-white">${esc(m.ativo.replace(/_/g, ' '))} · ${esc(m.titulo)}</span>
                        <span class="block text-xs text-slate-400">Lote ${esc(m.lote)} · ${m.publico === 'pediatrico' ? 'pediatria' : 'adulto'} · ${esc(m.apresentacao)} · ${esc(m.indicacao)}</span>
                        <span class="block text-sm text-emerald-200 mt-1">${esc(textoModelo(m))}</span>
                        ${m.alerta ? `<span class="block text-xs text-amber-300">⚠ ${esc(m.alerta)}</span>` : ''}
                        ${r?.revisado ? `<span class="block text-xs text-slate-500">${e === 'desatualizado' ? 'Revisado antes de o modelo mudar: ' : 'Revisado por '}${esc(r.revisor)}, ${esc(br(r.data))}${r.obs ? ' · ' + esc(r.obs) : ''}</span>` : ''}</span>
                    <span class="text-xs px-2 py-1 rounded-full ${COR[e]} whitespace-nowrap">${ROTULO[e]}</span></label></div>`;
        }).join('') || '<div class="text-sm text-slate-400 p-3">Nenhum modelo nesse filtro.</div>';
        const sel = (id, k, opcoes) => `<select id="${id}" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white">${opcoes.map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
        this.el.innerHTML = `<div class="p-6 max-w-4xl space-y-4">
            <div><h2 class="text-2xl font-bold text-white">Modelos de prescrição</h2>
                <p class="text-sm text-slate-400 mt-1">Modelos de posologia por medicação, em lotes. Todos nascem "a conferir". Leia a receita gerada, marque os que estão corretos e salve com seu nome e a data. Se um modelo mudar depois, a revisão vira "desatualizada". Nada disso aparece para o médico ainda.</p></div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <div class="flex flex-wrap items-center gap-2">
                <input id="mod-busca" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white" placeholder="Buscar medicação" value="${esc(this.busca)}">
                ${sel('mod-lote', this.lote, [['todos', 'Todos os lotes'], ...LOTES(this.modelos).map((l) => [String(l), `Lote ${l} (${this.modelos.filter((m) => m.lote === l).length})`])])}
                ${sel('mod-estado', this.estado, ESTADOS.map(([k, t]) => [k, k === 'todos' ? `${t} (${todos.length})` : `${t} (${cont(k)})`]))}
                ${sel('mod-publico', this.publico, [['todos', 'Adulto e pediatria'], ['adulto', 'Adulto'], ['pediatrico', 'Pediatria']])}
                <button id="mod-exportar" class="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm" ${lista.length ? '' : 'disabled'}>⬇ Exportar resultado (${lista.length})</button></div>
            <div class="p-3 rounded-lg border border-slate-700 bg-slate-800/40 space-y-2">
                <div class="grid grid-cols-2 gap-3"><label class="text-xs text-slate-300">Nome do revisor<input id="mod-nome" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.revisor)}"></label>
                    <label class="text-xs text-slate-300">Data da revisão<input id="mod-data" type="date" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.data)}"></label></div>
                <label class="block text-xs text-slate-300">Observação (vale para os modelos marcados agora)<input id="mod-obs" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.obs)}"></label>
                <div class="flex flex-wrap items-center gap-2 text-xs">
                    <button id="mod-pag" class="px-3 py-1.5 rounded bg-slate-700 text-white">Selecionar esta página</button>
                    <button id="mod-todos" class="px-3 py-1.5 rounded bg-slate-700 text-white">Selecionar todos do filtro (${lista.length})</button>
                    <button id="mod-limpar" class="px-3 py-1.5 rounded bg-slate-700 text-white">Limpar seleção</button>
                    <span class="text-slate-400">${this.sel.size} selecionado(s)</span></div>
                <div class="flex flex-wrap items-center gap-2">
                    <button id="mod-revisar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-40" ${this.sel.size ? '' : 'disabled'}>Marcar selecionados como revisados</button>
                    <button id="mod-desfazer" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-xs disabled:opacity-40" ${this.sel.size ? '' : 'disabled'}>Voltar a "a conferir"</button></div>
                ${this.erro2 ? `<div class="text-sm text-red-300">${esc(this.erro2)}</div>` : ''}</div>
            <div class="space-y-2">${linhas}</div>
            <div class="flex items-center gap-3 text-xs text-slate-400">
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="mod-ant" ${p.pagina <= 1 ? 'disabled' : ''}>← Anterior</button>
                <span>${p.de}–${p.ate} de ${p.total} · página ${p.pagina} de ${p.paginas}</span>
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="mod-prox" ${p.pagina >= p.paginas ? 'disabled' : ''}>Próxima →</button></div></div>`;
        this.ligar(p, lista);
    }

    guardar() {
        const g = (id) => this.el.querySelector(id);
        if (g('#mod-nome')) this.revisor = g('#mod-nome').value;
        if (g('#mod-data')) this.data = g('#mod-data').value;
        if (g('#mod-obs')) this.obs = g('#mod-obs').value;
    }

    ligar(p, lista) {
        const q = (s) => this.el.querySelector(s);
        const b = q('#mod-busca');
        b?.addEventListener('input', () => { this.guardar(); this.busca = b.value; this.pagina = 1; this.desenhar(); const n = q('#mod-busca'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
        for (const [id, campo] of [['#mod-lote', 'lote'], ['#mod-estado', 'estado'], ['#mod-publico', 'publico']]) q(id)?.addEventListener('change', (e) => { this.guardar(); this[campo] = e.target.value; this.pagina = 1; this.desenhar(); });
        q('#mod-ant')?.addEventListener('click', () => { this.guardar(); this.pagina--; this.desenhar(); });
        q('#mod-prox')?.addEventListener('click', () => { this.guardar(); this.pagina++; this.desenhar(); });
        this.el.querySelectorAll('[data-mod-sel]').forEach((c) => c.addEventListener('change', () => { this.guardar(); c.checked ? this.sel.add(c.dataset.modSel) : this.sel.delete(c.dataset.modSel); this.desenhar(); }));
        q('#mod-pag')?.addEventListener('click', () => { this.guardar(); p.itens.forEach((m) => this.sel.add(m.id)); this.desenhar(); });
        q('#mod-todos')?.addEventListener('click', () => { this.guardar(); lista.forEach((m) => this.sel.add(m.id)); this.desenhar(); });
        q('#mod-limpar')?.addEventListener('click', () => { this.guardar(); this.sel.clear(); this.desenhar(); });
        const d = q('#mod-data'); if (d) { aprimorarCampoData(d); d.addEventListener('change', () => this.guardar()); }
        q('#mod-exportar')?.addEventListener('click', () => this.exportar());
        q('#mod-revisar')?.addEventListener('click', () => this.salvar(true));
        q('#mod-desfazer')?.addEventListener('click', () => this.salvar(false));
    }

    /** Baixa o resultado do filtro (todas as páginas) em Markdown, para o revisor compartilhar. */
    exportar() {
        const lista = this.filtrados();
        const filtro = [this.lote !== 'todos' ? `lote ${this.lote}` : '', this.estado !== 'todos' ? `situação ${ROTULO[this.estado]}` : '', this.publico !== 'todos' ? (this.publico === 'pediatrico' ? 'pediatria' : 'adulto') : '', this.busca ? `busca "${this.busca}"` : ''].filter(Boolean).join(', ');
        const texto = exportarModelosMarkdown(lista, this.revisoes, { filtro, geradoEm: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) });
        this.ultimaExportacao = texto;
        const url = URL.createObjectURL(new Blob([texto], { type: 'text/markdown;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url; a.download = `modelos-prescricao-${hojeISO()}.md`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.toast?.success?.(`${lista.length} modelo(s) exportados.`);
    }

    async salvar(revisado) {
        this.guardar(); this.erro2 = '';
        const erro = validarMeta({ revisor: this.revisor, data: this.data });
        if (erro) { this.erro2 = erro; return this.desenhar(); }
        const escolhidos = this.modelos.filter((m) => this.sel.has(m.id));
        const itens = aplicarRevisaoLote(escolhidos, revisado, { revisor: this.revisor, data: this.data, obs: this.obs, uid: this.uid });
        try {
            await this.salvarFn(itens);
            itens.forEach(({ id, doc }) => { this.revisoes[id] = doc; });
            this.toast?.success?.(revisado ? `${itens.length} modelo(s) marcados como revisados.` : `${itens.length} modelo(s) voltaram a "a conferir".`);
            this.sel.clear(); this.obs = '';
        } catch (e) { this.erro2 = 'Não consegui salvar: ' + (e?.message || e); }
        this.desenhar();
    }
}
