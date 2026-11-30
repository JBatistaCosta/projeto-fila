// src/ui/GerenciadorClinicoPage.js
// Super Admin > Segurança > Gerenciador clínico. Liga/desliga as recomendações das calculadoras (global e por calculadora)
// e alguns avisos. Nada muda no módulo do médico até o clique em Salvar. Padrão: recomendações desligadas, avisos ligados.
// Também controla quais calculadoras aparecem na página pública (calculadoras.html; link curto /c/código): documento clinical_settings/publico (códigos ocultos).
// O aviso fixo "Apoio à decisão clínica ... a conferir" não é configurável. Documento: clinical_settings/calculadoras. Ver docs/gerenciador-clinico.md.

import { CALCULADORAS } from '../data/calculadoras/index.js';
import { AVISOS_CALCULADORAS, normalizarConfig, temRecomendacao, ocultasDoDocumento } from '../utils/configClinica.js';
import { paginar } from '../utils/paginacao.js';
import { filtrarCalculadoras } from './CalculadorasView.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class GerenciadorClinicoPage {
    /** @param {{carregar?: Function, salvar?: Function, toast?: object}} opcoes  injetáveis para teste */
    constructor(container, { carregar = null, salvar = null, toast = null, carregarOcultas = null, salvarOcultas = null, origem = null } = {}) {
        this.el = container;
        this.carregarFn = carregar;
        this.salvarFn = salvar;
        this.toast = toast;
        this.carregarOcultasFn = carregarOcultas;
        this.salvarOcultasFn = salvarOcultas;
        this.origem = origem;   // endereço do site para montar os links (padrão: o da página)
        this.ocultas = [];      // calculadoras escondidas da página pública
        this.pub = { busca: '', pagina: 1, mostrar: '' };   // busca, página e filtro (''|'visiveis'|'ocultas') da lista de links
        this.cfg = normalizarConfig(null);
        this.sujo = false;
        this.erro = '';
    }

    async servicos() {
        if (!this.carregarFn) {
            const s = await import('../services/configClinicaService.js');
            this.carregarFn = s.carregarConfigClinica; this.salvarFn = s.salvarConfigClinica;
            this.carregarOcultasFn ||= s.carregarOcultasPublico; this.salvarOcultasFn ||= s.salvarOcultasPublico;
        }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando configuração clínica…</div>';
        try {
            await this.servicos(); this.cfg = normalizarConfig(await this.carregarFn());
            this.ocultas = ocultasDoDocumento({ ocultas: this.carregarOcultasFn ? await this.carregarOcultasFn() : [] }, CALCULADORAS.map(c => c.id));
        }
        catch (e) { this.erro = 'Não consegui ler a configuração: ' + (e?.message || e); }
        this.desenhar();
    }

    linkDe(c) { return `${(this.origem ?? (typeof location !== 'undefined' ? location.origin : '')).replace(/\/$/, '')}/c/${c.id}`; }

    /** Lista dos links (nome + endereço) das calculadoras visíveis ao público, em texto. */
    textoLinks() {
        return CALCULADORAS.filter(c => !this.ocultas.includes(c.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(c => `${c.nome}: ${this.linkDe(c)}`).join('\n');
    }

    /** Seção "Calculadoras na página pública": quem aparece, com o link curto de cada uma (paginada, com busca). */
    htmlPublico() {
        let lista = filtrarCalculadoras(this.pub.busca, [...CALCULADORAS].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
        if (this.pub.mostrar === 'visiveis') lista = lista.filter(c => !this.ocultas.includes(c.id));
        if (this.pub.mostrar === 'ocultas') lista = lista.filter(c => this.ocultas.includes(c.id));
        const pg = paginar(lista, this.pub.pagina);
        this.pub.pagina = pg.pagina;
        const linhas = pg.itens.map(c => `<div class="flex items-center gap-3 p-3 rounded-lg border border-slate-700 bg-slate-800/60">
            <input type="checkbox" class="sw" data-gc="pub:${esc(c.id)}" ${this.ocultas.includes(c.id) ? '' : 'checked'} aria-label="Visível ao público: ${esc(c.nome)}">
            <span class="flex-1 min-w-0"><span class="block text-sm font-semibold text-white">${esc(c.nome)}${c.status === 'a_conferir' ? ' <span class="text-xs font-normal text-amber-300">· a conferir</span>' : ''}</span>
                <span class="block text-xs text-slate-400 break-all">${esc(this.linkDe(c))}</span></span>
            <button type="button" class="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs text-white" data-gc-copiar="${esc(c.id)}">Copiar link</button></div>`).join('');
        const nav = pg.paginas > 1 ? `<div class="flex items-center gap-3 text-xs text-slate-300">
            <button type="button" class="px-3 py-1 rounded bg-slate-700 disabled:opacity-40" data-gc-pag="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span>${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button type="button" class="px-3 py-1 rounded bg-slate-700 disabled:opacity-40" data-gc-pag="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '';
        const visiveis = CALCULADORAS.length - this.ocultas.length;
        return `<section class="space-y-2" id="gc-publico">
            <h3 class="text-sm font-bold uppercase tracking-wide text-slate-300">Calculadoras na página pública</h3>
            <p class="text-xs text-slate-400">A página <b>calculadoras.html</b> é aberta a qualquer pessoa, sem login. Ligado = a calculadora aparece na lista e abre pelo link curto; desligado = fica só no módulo do médico (quem abrir o link vê um aviso). Padrão: todas visíveis. <b data-gc-contagem>${visiveis} de ${CALCULADORAS.length} visíveis.</b></p>
            <div class="flex flex-wrap items-center gap-2">
                <input id="gc-pub-busca" class="flex-1 min-w-[180px] px-3 py-2 rounded bg-slate-800 border border-slate-700 text-sm text-white" placeholder="Buscar calculadora" value="${esc(this.pub.busca)}" autocomplete="off">
                <select id="gc-pub-filtro" class="px-3 py-2 rounded bg-slate-800 border border-slate-700 text-sm text-white"><option value="" ${this.pub.mostrar === '' ? 'selected' : ''}>Todas</option><option value="visiveis" ${this.pub.mostrar === 'visiveis' ? 'selected' : ''}>Só visíveis</option><option value="ocultas" ${this.pub.mostrar === 'ocultas' ? 'selected' : ''}>Só ocultas</option></select>
            </div>
            <div class="flex flex-wrap gap-2">
                <button type="button" id="gc-pub-todas" class="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs text-white">Mostrar todas</button>
                <button type="button" id="gc-pub-nenhuma" class="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs text-white">Ocultar todas</button>
                <button type="button" id="gc-pub-copiar-lista" class="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs text-white">Copiar a lista de links (visíveis)</button>
            </div>
            <div class="space-y-2" id="gc-pub-lista">${linhas || '<p class="text-xs text-slate-500">Nenhuma calculadora encontrada.</p>'}</div>${nav}
        </section>`;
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
            ${this.htmlPublico()}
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
            else if (tipo === 'pub') { this.ocultas = inp.checked ? this.ocultas.filter(x => x !== chave) : [...new Set([...this.ocultas, chave])]; }
            this.sujo = true; this.desenhar();
        }));
        const busca = this.el.querySelector('#gc-pub-busca');
        busca?.addEventListener('input', () => {
            this.pub.busca = busca.value; this.pub.pagina = 1; this.desenhar();
            const novo = this.el.querySelector('#gc-pub-busca'); novo.focus(); novo.setSelectionRange(novo.value.length, novo.value.length);
        });
        this.el.querySelector('#gc-pub-filtro')?.addEventListener('change', (e) => { this.pub.mostrar = e.target.value; this.pub.pagina = 1; this.desenhar(); });
        this.el.querySelectorAll('[data-gc-pag]').forEach(b => b.addEventListener('click', () => { this.pub.pagina = Number(b.dataset.gcPag); this.desenhar(); }));
        this.el.querySelector('#gc-pub-todas')?.addEventListener('click', () => { this.ocultas = []; this.sujo = true; this.desenhar(); });
        this.el.querySelector('#gc-pub-nenhuma')?.addEventListener('click', () => { this.ocultas = CALCULADORAS.map(c => c.id); this.sujo = true; this.desenhar(); });
        const copiar = async (texto, ok) => {
            try { await navigator.clipboard.writeText(texto); this.toast?.success?.(ok); } catch { this.toast?.error?.('Não foi possível copiar. Selecione o texto e copie à mão.'); }
        };
        this.el.querySelectorAll('[data-gc-copiar]').forEach(b => b.addEventListener('click', () => copiar(this.linkDe({ id: b.dataset.gcCopiar }), 'Link copiado.')));
        this.el.querySelector('#gc-pub-copiar-lista')?.addEventListener('click', () => copiar(this.textoLinks(), 'Lista de links copiada.'));
        this.el.querySelector('#gc-salvar')?.addEventListener('click', async () => {
            try {
                await this.salvarFn(this.cfg);
                if (this.salvarOcultasFn) await this.salvarOcultasFn(this.ocultas);
                this.sujo = false; this.erro = '';
                this.toast?.success?.('Configuração clínica salva.');
            } catch (e) { this.erro = 'Não consegui salvar: ' + (e?.message || e); this.toast?.error?.(this.erro); }
            this.desenhar();
        });
    }
}
