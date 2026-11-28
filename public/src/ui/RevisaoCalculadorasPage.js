// src/ui/RevisaoCalculadorasPage.js
// Super Admin > Segurança > Revisão das calculadoras. Lista as calculadoras com o estado da revisão e abre uma janela por calculadora:
// interruptor por porção, nome do revisor, data, observações, atualizações da calculadora e histórico de revisões.
// Documento clinical_reviews/{id} (+ subcoleção historico). Ver docs/revisao-calculadoras.md.
import { CALCULADORAS } from '../data/calculadoras/index.js';
import { itensRevisao, estadoRevisao, rotuloEstado, aplicarRevisao, validarRevisao, ACAO_ROTULO } from '../utils/revisaoCalculadoras.js';
import { paginar } from '../utils/paginacao.js';
import { aprimorarCampoData } from './CampoData.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const quandoBR = (ms) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const SEM = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const FILTROS = [['todas', 'Todas'], ['a_conferir', 'A conferir'], ['parcial', 'Revisão parcial'], ['revisada', 'Revisadas']];

export class RevisaoCalculadorasPage {
    /** @param {{carregar?:Function, historico?:Function, salvar?:Function, toast?:object, usuario?:string, uid?:string}} opcoes injetáveis para teste */
    constructor(container, { carregar = null, historico = null, salvar = null, toast = null, usuario = '', uid = null } = {}) {
        this.el = container;
        this.carregarFn = carregar; this.historicoFn = historico; this.salvarFn = salvar; this.toast = toast;
        this.usuario = usuario; this.uid = uid;
        this.revisoes = {}; this.busca = ''; this.filtro = 'todas'; this.pagina = 1;
        this.aberta = null;   // { calc, marcas, revisor, data, obsGeral, aba, hist, pagHist, erro }
        this.erro = '';
    }

    async servicos() {
        if (!this.carregarFn) {
            const s = await import('../services/revisaoCalculadorasService.js');
            this.carregarFn = s.carregarRevisoes; this.historicoFn = s.carregarHistorico; this.salvarFn = s.salvarRevisao;
        }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
        if (!this.usuario && !this.uid) {
            try { const { auth } = await import('../config/firebase.js'); this.usuario = auth.currentUser?.displayName || auth.currentUser?.email || ''; this.uid = auth.currentUser?.uid || null; } catch { /* sem login no teste */ }
        }
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando revisões…</div>';
        try { await this.servicos(); this.revisoes = await this.carregarFn(); }
        catch (e) { this.erro = 'Não consegui ler as revisões: ' + (e?.message || e); }
        this.desenhar();
    }

    estadoDe(calc) { return estadoRevisao(calc, this.revisoes[calc.id]); }

    lista() {
        const b = SEM(this.busca);
        return CALCULADORAS.map(c => ({ c, e: this.estadoDe(c) }))
            .filter(x => (this.filtro === 'todas' || x.e.estado === this.filtro) && (!b || SEM(x.c.nome).includes(b) || SEM(x.c.id).includes(b)));
    }

    desenhar() {
        const todas = CALCULADORAS.map(c => this.estadoDe(c));
        const cont = (k) => todas.filter(e => e.estado === k).length;
        const p = paginar(this.lista(), this.pagina);
        this.pagina = p.pagina;
        const cor = { revisada: 'bg-emerald-500/20 text-emerald-300', parcial: 'bg-amber-500/20 text-amber-300', a_conferir: 'bg-slate-600/40 text-slate-300' };
        const linhas = p.itens.map(({ c, e }) => `<div class="flex items-center gap-3 p-3 rounded-lg border border-slate-700 bg-slate-800/60" data-rev-linha="${esc(c.id)}">
            <div class="flex-1 min-w-0"><div class="text-sm font-semibold text-white truncate">${esc(c.nome)}</div>
                <div class="text-xs text-slate-400">Versão ${esc(c.versao)} · ${esc(rotuloEstado(e))}</div></div>
            <span class="text-xs px-2 py-1 rounded-full ${cor[e.estado]}">${e.revisadas}/${e.total}</span>
            <button class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold" data-rev-abrir="${esc(c.id)}">Revisar</button></div>`).join('') || '<div class="text-sm text-slate-400 p-3">Nenhuma calculadora nesse filtro.</div>';
        this.el.innerHTML = `<div class="p-6 max-w-4xl space-y-4">
            <div><h2 class="text-2xl font-bold text-white">Revisão das calculadoras</h2>
                <p class="text-sm text-slate-400 mt-1">Marque cada porção como revisada, com seu nome, a data e observações. A revisão vale para a versão atual da calculadora; se a calculadora mudar, a porção volta a "desatualizada". No módulo do médico a calculadora só deixa de aparecer como "a conferir" quando todas as porções estiverem revisadas.</p></div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <div class="flex flex-wrap items-center gap-2">
                <input id="rev-busca" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white" placeholder="Buscar calculadora" value="${esc(this.busca)}">
                <select id="rev-filtro" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white">${FILTROS.map(([k, t]) => `<option value="${k}"${k === this.filtro ? ' selected' : ''}>${t}${k === 'todas' ? ` (${todas.length})` : ` (${cont(k)})`}</option>`).join('')}</select></div>
            <div class="space-y-2">${linhas}</div>
            <div class="flex items-center gap-3 text-xs text-slate-400">
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="rev-ant" ${p.pagina <= 1 ? 'disabled' : ''}>← Anterior</button>
                <span>${p.de}–${p.ate} de ${p.total} · página ${p.pagina} de ${p.paginas}</span>
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="rev-prox" ${p.pagina >= p.paginas ? 'disabled' : ''}>Próxima →</button></div>
            <div id="rev-janela"></div></div>`;
        this.ligarLista();
        if (this.aberta) this.desenharJanela();
    }

    ligarLista() {
        const b = this.el.querySelector('#rev-busca');
        b?.addEventListener('input', () => { this.busca = b.value; this.pagina = 1; this.desenhar(); const n = this.el.querySelector('#rev-busca'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
        this.el.querySelector('#rev-filtro')?.addEventListener('change', (e) => { this.filtro = e.target.value; this.pagina = 1; this.desenhar(); });
        this.el.querySelector('#rev-ant')?.addEventListener('click', () => { this.pagina--; this.desenhar(); });
        this.el.querySelector('#rev-prox')?.addEventListener('click', () => { this.pagina++; this.desenhar(); });
        this.el.querySelectorAll('[data-rev-abrir]').forEach(bt => bt.addEventListener('click', () => this.abrir(bt.dataset.revAbrir)));
    }

    abrir(id) {
        const calc = CALCULADORAS.find(c => c.id === id); if (!calc) return;
        const est = this.estadoDe(calc);
        const marcas = {}; for (const i of est.itens) marcas[i.id] = { revisado: i.revisado, obs: i.obs };
        this.aberta = { calc, marcas, original: JSON.parse(JSON.stringify(marcas)), revisor: this.usuario || '', data: hojeISO(), obsGeral: est.obsGeral, obsGeralOrig: est.obsGeral, aba: 'revisao', hist: null, pagHist: 1, erro: '' };
        this.desenharJanela();
    }

    alterou() {
        const a = this.aberta;
        return Object.keys(a.marcas).some(k => a.marcas[k].revisado !== a.original[k].revisado || String(a.marcas[k].obs).trim() !== String(a.original[k].obs).trim()) || a.obsGeral.trim() !== (a.obsGeralOrig || '').trim();
    }

    desenharJanela() {
        const a = this.aberta; const host = this.el.querySelector('#rev-janela'); if (!a || !host) return;
        const { calc } = a;
        const est = estadoRevisao(calc, this.revisoes[calc.id]);
        const itens = itensRevisao(calc).map(i => {
            const m = a.marcas[i.id]; const ant = est.itens.find(x => x.id === i.id);
            return `<div class="p-3 rounded-lg border border-slate-700 bg-slate-800/60 space-y-2" data-rev-item="${esc(i.id)}">
                <label class="flex items-start gap-3"><input type="checkbox" class="sw mt-0.5" data-tom="ok" data-rev-sw="${esc(i.id)}" ${m.revisado ? 'checked' : ''}>
                    <span class="flex-1"><span class="block text-sm font-semibold text-white">${esc(i.rotulo)}${i.especifico ? ' <span class="text-xs font-normal text-amber-300">(pendência desta calculadora)</span>' : ''}</span>
                    <span class="block text-xs text-slate-400">${esc(i.descricao)}</span>
                    ${ant.alterado ? `<span class="block text-xs text-amber-300">O conteúdo desta porção mudou depois da última revisão (mesma versão): revisar de novo.</span>` : ant.desatualizado ? `<span class="block text-xs text-amber-300">Revisada na versão ${esc(ant.versao)}; a calculadora está na ${esc(calc.versao)}: revisar de novo.</span>` : ant.revisor ? `<span class="block text-xs text-slate-500">Última marcação: ${esc(ant.revisor)}, ${esc(br(ant.data))}</span>` : ''}</span></label>
                <details class="text-xs"><summary class="cursor-pointer text-sky-300">Ver o que está sendo revisado (fórmula, regras, texto)</summary><pre class="mt-1 p-2 rounded bg-slate-950 border border-slate-700 text-slate-200 whitespace-pre-wrap break-words max-h-64 overflow-auto" data-rev-conteudo="${esc(i.id)}">${esc(ant.conteudo || '(sem conteúdo)')}</pre></details>
                <textarea class="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white" rows="2" placeholder="Observações desta porção" data-rev-obs="${esc(i.id)}">${esc(m.obs)}</textarea></div>`;
        }).join('');
        const mudancas = (calc.mudancas || []).map(m => `<li><b class="text-white">v${esc(m.versao)}</b> · ${esc(br(m.data))}: ${esc(m.texto)}</li>`).join('') || '<li>Sem registro de mudanças além da versão e data abaixo.</li>';
        let corpoHist = '<div class="text-sm text-slate-400">Carregando histórico…</div>';
        if (a.hist) {
            const p = paginar(a.hist, a.pagHist); a.pagHist = p.pagina;
            corpoHist = a.hist.length ? `<ul class="space-y-1.5">${p.itens.map(h => `<li class="text-xs text-slate-300 p-2 rounded border border-slate-700 bg-slate-800/50"><b class="text-white">${esc(h.revisor)}</b> ${esc(ACAO_ROTULO[h.acao] || h.acao)}: <b>${esc(h.item_rotulo)}</b> <span class="text-slate-500">(v${esc(h.versao)}, ${esc(quandoBR(h.quando_ms))})</span>${h.obs ? `<div class="text-slate-400">Obs.: ${esc(h.obs)}</div>` : ''}${h.trecho ? `<details><summary class="cursor-pointer text-sky-300">Ver o texto revisado${h.impressao ? ` (impressão ${esc(h.impressao)})` : ''}</summary><pre class="mt-1 p-2 rounded bg-slate-950 text-slate-200 whitespace-pre-wrap break-words max-h-48 overflow-auto">${esc(h.trecho)}</pre></details>` : ''}</li>`).join('')}</ul>
                <div class="flex items-center gap-3 text-xs text-slate-400 mt-2"><button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="rev-hant" ${p.pagina <= 1 ? 'disabled' : ''}>← Anterior</button><span>${p.de}–${p.ate} de ${p.total}</span><button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="rev-hprox" ${p.pagina >= p.paginas ? 'disabled' : ''}>Próxima →</button></div>` : '<div class="text-sm text-slate-400">Ainda não há revisões registradas.</div>';
        }
        const aba = (k, t) => `<button class="px-3 py-1.5 rounded-lg text-xs font-semibold ${a.aba === k ? 'bg-sky-600 text-white' : 'bg-slate-700 text-slate-200'}" data-rev-aba="${k}">${t}</button>`;
        host.innerHTML = `<div class="fixed inset-0 z-50 bg-black/60 flex items-start justify-center overflow-auto p-4" id="rev-fundo"><div class="w-full max-w-2xl rounded-xl border border-slate-600 bg-slate-900 p-5 space-y-4 mt-6" role="dialog" aria-modal="true" aria-label="Revisar ${esc(calc.nome)}">
            <div class="flex items-start gap-3"><div class="flex-1"><h3 class="text-lg font-bold text-white">${esc(calc.nome)}</h3>
                <p class="text-xs text-slate-400">Versão ${esc(calc.versao)} · atualizada em ${esc(br(calc.atualizadoEm))} · ${esc(rotuloEstado(est))}</p></div>
                <button class="text-slate-300 text-xl leading-none px-2" id="rev-fechar" aria-label="Fechar">×</button></div>
            <div class="flex gap-2">${aba('revisao', 'Revisão')}${aba('historico', 'Histórico de revisões')}${aba('mudancas', 'Atualizações da calculadora')}</div>
            ${a.aba === 'revisao' ? `
                <div class="grid grid-cols-2 gap-3"><label class="text-xs text-slate-300">Nome do revisor<input id="rev-nome" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(a.revisor)}"></label>
                    <label class="text-xs text-slate-300">Data da revisão<input id="rev-data" type="date" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(a.data)}"></label></div>
                <div class="space-y-2">${itens}</div>
                <label class="block text-xs text-slate-300">Observação geral<textarea id="rev-geral" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" rows="2">${esc(a.obsGeral)}</textarea></label>
                ${a.erro ? `<div class="text-sm text-red-300">${esc(a.erro)}</div>` : ''}
                <div class="flex items-center gap-3"><button id="rev-salvar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold">Salvar revisão</button>
                    <button id="rev-todas" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-xs">Marcar todas como revisadas</button>
                    <span class="text-xs ${this.alterou() ? 'text-amber-300' : 'text-slate-500'}">${this.alterou() ? 'Alterações ainda não salvas' : 'Sem alterações'}</span></div>`
            : a.aba === 'historico' ? corpoHist
            : `<ul class="text-xs text-slate-300 space-y-1.5 list-disc pl-5">${mudancas}</ul>`}
        </div></div>`;
        this.ligarJanela();
    }

    ligarJanela() {
        const a = this.aberta, host = this.el.querySelector('#rev-janela');
        const redesenhar = () => this.desenharJanela();
        host.querySelector('#rev-fechar')?.addEventListener('click', () => { this.aberta = null; host.innerHTML = ''; });
        host.querySelectorAll('[data-rev-aba]').forEach(b => b.addEventListener('click', async () => {
            this.guardarCampos(); a.aba = b.dataset.revAba; redesenhar();
            if (a.aba === 'historico' && !a.hist) {
                try { a.hist = await this.historicoFn(a.calc.id); } catch (e) { a.hist = []; a.erro = 'Não consegui ler o histórico: ' + (e?.message || e); }
                redesenhar();
            }
        }));
        host.querySelector('#rev-hant')?.addEventListener('click', () => { a.pagHist--; redesenhar(); });
        host.querySelector('#rev-hprox')?.addEventListener('click', () => { a.pagHist++; redesenhar(); });
        host.querySelectorAll('[data-rev-sw]').forEach(i => i.addEventListener('change', () => { this.guardarCampos(); redesenhar(); }));
        host.querySelectorAll('[data-rev-obs], #rev-nome, #rev-geral').forEach(i => i.addEventListener('input', () => this.guardarCampos()));
        const d = host.querySelector('#rev-data');
        if (d) { aprimorarCampoData(d); d.addEventListener('change', () => this.guardarCampos()); }
        host.querySelector('#rev-todas')?.addEventListener('click', () => { this.guardarCampos(); for (const k of Object.keys(a.marcas)) a.marcas[k].revisado = true; redesenhar(); });
        host.querySelector('#rev-salvar')?.addEventListener('click', () => this.salvar());
    }

    /** Copia o que está nos campos da janela para o estado (assim trocar de aba ou redesenhar não perde o que foi digitado). */
    guardarCampos() {
        const a = this.aberta, host = this.el.querySelector('#rev-janela'); if (!a || !host) return;
        const nome = host.querySelector('#rev-nome'); if (nome) a.revisor = nome.value;
        const data = host.querySelector('#rev-data'); if (data) a.data = data.value;
        const geral = host.querySelector('#rev-geral'); if (geral) a.obsGeral = geral.value;
        host.querySelectorAll('[data-rev-sw]').forEach(i => { a.marcas[i.dataset.revSw].revisado = i.checked; });
        host.querySelectorAll('[data-rev-obs]').forEach(i => { a.marcas[i.dataset.revObs].obs = i.value; });
    }

    async salvar() {
        const a = this.aberta; this.guardarCampos();
        const meta = { revisor: a.revisor.trim(), data: a.data, uid: this.uid, obsGeral: a.obsGeral };
        const erro = validarRevisao(meta, this.alterou());
        if (erro) { a.erro = erro; this.desenharJanela(); return; }
        const { doc, historico } = aplicarRevisao(a.calc, this.revisoes[a.calc.id], a.marcas, meta);
        try {
            await this.salvarFn(a.calc.id, doc, historico);
            this.revisoes[a.calc.id] = doc;
            this.toast?.success?.('Revisão salva.');
            this.aberta = null; this.desenhar();
        } catch (e) { a.erro = 'Não consegui salvar: ' + (e?.message || e); this.desenharJanela(); }
    }
}
