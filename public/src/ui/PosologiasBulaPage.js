// src/ui/PosologiasBulaPage.js
// Super Admin > Segurança > Posologias das bulas. Lê as bulas já coletadas (bula_texts), propõe posologias GERAIS (uma por
// faixa de peso/idade/público, cada uma com seu rótulo) e deixa o revisor editar o comando da barra, aprovar ou descartar.
// Nada disso chega ao médico ainda. Ver docs/bulasmed-bulas.md.
import { extrairPosologiasDeSecoes, rastrearApresentacao, TIPOS } from '../utils/posologiaBula.js';
import { candidatoCmed } from '../utils/apresentacaoCmed.js';
import { forcasDaApresentacao } from '../utils/dosePorApresentacao.js';
import { analisarApresentacao } from '../utils/apresentacaoBula.js';
import { parseFases } from '../utils/fasesPosologia.js';
import { mesclarBula, editarComando, decidirItem, validarMeta, itensPlanos, contagem, exportarMarkdown, aplicarIA } from '../utils/posologiasBula.js';
import { itemEstruturadoParaSugestao } from '../utils/posologiaEstruturada.js';
import { paginar } from '../utils/paginacao.js';
import { extrairPosologiasDeProtocolo, montarDocProtocolo, MAX_ITENS_PROTOCOLO } from '../utils/posologiaProtocolo.js';
import { pareceReceita } from '../utils/fraseReceita.js';
import { aprimorarCampoData } from './CampoData.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const SEM = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ESTADOS = [['todos', 'Todas'], ['a_conferir', 'A conferir'], ['aprovada', 'Aprovadas'], ['descartada', 'Descartadas']];
const ROTULO = { a_conferir: 'a conferir', aprovada: 'aprovada', descartada: 'descartada' };
const COR = { a_conferir: 'bg-slate-600/40 text-slate-300', aprovada: 'bg-emerald-500/20 text-emerald-300', descartada: 'bg-red-500/20 text-red-300' };

export class PosologiasBulaPage {
    /** @param {{carregar?:Function, salvar?:Function, lerBulas?:Function, toast?:object, usuario?:string, uid?:string}} opcoes injetáveis para teste */
    constructor(container, { carregar = null, salvar = null, lerBulas = null, interpretarIA = null, listarGov = null, baixarGov = null, toast = null, usuario = '' } = {}) {
        this.listarGovFn = listarGov; this.baixarGovFn = baixarGov; this.gov = { letra: 'a', itens: null, ocupado: false, msg: '' };
        this.el = container; this.carregarFn = carregar; this.salvarFn = salvar; this.lerFn = lerBulas; this.iaFn = interpretarIA; this.ocupadoIA = false; this.toast = toast;
        this.usuario = usuario; this.docs = {}; this.busca = ''; this.estado = 'a_conferir'; this.tipo = 'posologia'; this.pagina = 1; this.somenteOk = false; this.soReceita = true;
        this.revisor = usuario; this.data = hojeISO(); this.erro = ''; this.erro2 = ''; this.ultimo = null; this.acabou = false; this.lote = 30; this.lendo = false; this.relato = '';
        this.prot = { titulo: '', entidade: '', ano: '', link: '', texto: '' }; this.protRelato = ''; this.protAberto = false;
    }

    async servicos() {
        if (!this.carregarFn) { const s = await import('../services/posologiasBulaService.js'); this.carregarFn = s.carregarSugestoes; this.salvarFn = s.salvarSugestoes; this.lerFn = s.lerBulasDoBanco; this.cmedFn = this.cmedFn || s.linhasCmedDaBula; this.iaFn = this.iaFn || s.interpretarTrechosComIA; this.listarGovFn = this.listarGovFn || s.listarProtocolosGov; this.baixarGovFn = this.baixarGovFn || s.baixarProtocoloGov; }
        if (!this.toast) this.toast = (await import('./toast.js')).Toast;
        if (!this.usuario) { try { const { auth } = await import('../config/firebase.js'); this.usuario = auth.currentUser?.displayName || auth.currentUser?.email || ''; this.revisor = this.usuario; } catch { /* sem login no teste */ } }
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando posologias…</div>';
        try { await this.servicos(); this.docs = await this.carregarFn(); }
        catch (e) { this.erro = 'Não consegui ler as sugestões: ' + (e?.message || e); }
        this.desenhar();
    }

    /** Frase que parece prescrição, ou item que o revisor já mexeu (decidido, comando editado, sugestão da IA): nunca escondemos esses. */
    mostraComoReceita(i) {
        if (i.tipo && i.tipo !== 'posologia') return true;
        if (i.status !== 'a_conferir' || (i.comando && i.comando !== i.comando_bula) || (i.ia?.sugestoes || []).length) return true;
        return pareceReceita(i.trecho);
    }

    itens() {
        const b = SEM(this.busca);
        return itensPlanos(this.docs).filter((i) =>
            (this.estado === 'todos' || i.status === this.estado)
            && (this.tipo === 'todos' || i.tipo === this.tipo)
            && (!this.somenteOk || i.completo)
            && (!this.soReceita || this.mostraComoReceita(i))
            && (!b || SEM(`${i.nome} ${i.label} ${i.trecho}`).includes(b)));
    }

    desenhar() {
        const todos = itensPlanos(this.docs);
        const c = contagem(todos);
        const lista = this.itens();
        this.escondidas = this.soReceita ? itensPlanos(this.docs).filter((i) => (this.estado === 'todos' || i.status === this.estado) && (this.tipo === 'todos' || i.tipo === this.tipo) && !this.mostraComoReceita(i)).length : 0;
        const p = paginar(lista, this.pagina); this.pagina = p.pagina;
        const linhas = p.itens.map((i) => {
            const posologia = i.tipo === 'posologia';
            const r = posologia ? parseFases(i.comando || '') : { frase: '' };
            const desc = (r.desconhecidos || []);
            const pend = posologia ? [...desc.slice(0, 6).map((d) => `não entendi: ${d}`), ...(desc.length > 6 ? [`… e mais ${desc.length - 6} palavra(s)`] : []), ...(r.erros || [])] : [];
            return `<div class="p-3 rounded-lg border border-slate-700 bg-slate-800/60 space-y-1.5" data-pos-linha="${esc(i.id)}">
                <div class="flex items-start gap-2"><div class="flex-1 min-w-0">
                    <div class="text-sm font-semibold text-white">${esc(i.nome)}${i.label ? ` <span class="ml-1 px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 text-xs">${esc(i.label)}</span>` : ''}${i.apresentacao?.resumo ? ` <span class="ml-1 text-xs text-slate-400" title="De onde saiu a via deduzida: nome da bula, seção de apresentações ou texto">💊 ${esc(i.apresentacao.resumo)}</span>${i.apresentacao.texto_completo ? ` <details class="inline text-xs text-slate-400"><summary class="inline cursor-pointer">apresentação completa</summary><div class="mt-1 p-2 rounded bg-slate-900 border border-slate-700 whitespace-pre-wrap">${esc(i.apresentacao.texto_completo)}</div></details>` : ''}` : ''}${/^https?:\/\//i.test(i.link || '') ? ` <a href="${esc(i.link)}" target="_blank" rel="noopener noreferrer" class="ml-1 text-xs text-sky-300 underline">fonte ↗</a>` : ''}</div>
                    <div class="text-xs text-slate-500">${esc(i.fonte || '?')} · ${esc(i.publico_bula || '?')}${i.data_bula ? ' · ' + esc(i.data_bula) : ''} · ${esc(i.secao || '')}${i.sumiu ? ' · <b class="text-amber-300">não aparece mais na bula</b>' : ''}</div></div>
                    <span class="text-xs px-2 py-1 rounded-full ${COR[i.status]} whitespace-nowrap">${ROTULO[i.status]}</span></div>
                <div class="text-xs text-slate-300"><span class="text-slate-500">Trecho da bula:</span> ${esc(i.trecho)}</div>
                ${posologia ? `<label class="block text-xs text-slate-400">Comando da barra<input data-pos-cmd="${esc(i.id)}" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-sm text-white font-mono" value="${esc(i.comando)}"></label>
                <div class="text-sm text-emerald-200">${esc(r.frase || '—')}</div>` : `<div class="text-xs text-sky-300">${esc(TIPOS[i.tipo] || i.tipo)}: ${esc(i.nota || '')}</div>`}
                ${i.via_inferida ? '<div class="text-xs text-sky-300">Via oral inferida da apresentação da bula: confira.</div>' : ''}
                ${pend.length ? `<div class="text-xs text-amber-300">⚠ ${esc(pend.join('; '))}</div>` : ''}
                ${(i.ia?.sugestoes || []).map((sg, k) => `<div class="p-2 rounded border border-violet-500/30 bg-violet-500/10 text-xs space-y-0.5" data-pos-iabloco="${esc(i.id)}">
                    <div class="text-violet-200 font-semibold">🤖 IA (a conferir)${sg.medicamento ? ' · ' + esc(sg.medicamento) : ''}${sg.rotulo ? ' · ' + esc(sg.rotulo) : ''}${sg.tipo && sg.tipo !== 'posologia' ? ' · ' + esc(TIPOS[sg.tipo] || sg.tipo) : ''}</div>
                    ${sg.comando ? `<div class="font-mono text-white">${esc(sg.comando)}</div><div class="text-emerald-200">${esc(sg.frase || '')}</div>` : '<div class="text-slate-400">A IA não gerou linha de dose para este trecho.</div>'}
                    ${sg.avisos?.length ? `<div class="text-amber-300">⚠ ${esc(sg.avisos.join('; '))}</div>` : ''}
                    ${sg.comando && posologia ? `<button data-pos-iausar="${esc(i.id)}:${k}" class="px-2 py-0.5 rounded bg-violet-600 hover:bg-violet-500 text-white">Usar esta linha</button>` : ''}</div>`).join('')}
                ${i.status !== 'a_conferir' ? `<div class="text-xs text-slate-500">${ROTULO[i.status][0].toUpperCase() + ROTULO[i.status].slice(1)} por ${esc(i.revisor)}, ${esc(br(i.data))}${i.obs ? ' · ' + esc(i.obs) : ''}</div>` : ''}
                <div class="flex flex-wrap gap-2 pt-1">
                    <button data-pos-ap="${esc(i.id)}" class="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">Aprovar</button>
                    <button data-pos-ds="${esc(i.id)}" class="px-3 py-1 rounded bg-red-700 hover:bg-red-600 text-white text-xs">Descartar</button>
                    ${posologia ? `<button data-pos-ia="${esc(i.id)}" class="px-3 py-1 rounded bg-violet-700 hover:bg-violet-600 text-white text-xs disabled:opacity-40" ${this.ocupadoIA ? 'disabled' : ''} title="Pede à IA (Gemini) para interpretar este trecho; só o texto da bula é enviado">🤖 Interpretar com IA</button>` : ''}
                    ${i.status !== 'a_conferir' ? `<button data-pos-vc="${esc(i.id)}" class="px-3 py-1 rounded bg-slate-700 text-white text-xs">Voltar a "a conferir"</button>` : ''}</div></div>`;
        }).join('') || '<div class="text-sm text-slate-400 p-3">Nenhuma posologia nesse filtro. Use "Ler próximas bulas do banco" para buscar candidatas.</div>';
        const sel = (id, k, opcoes) => `<select id="${id}" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white">${opcoes.map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
        this.el.innerHTML = `<div class="p-6 max-w-4xl space-y-4">
            <div><h2 class="text-2xl font-bold text-white">Posologias das bulas</h2>
                <p class="text-sm text-slate-400 mt-1">Posologias <b>gerais</b> sugeridas pelas bulas já coletadas (BulasMed e Anvisa): cada faixa de peso, idade ou público é uma prescrição distinta, com seu rótulo. São sugestões "a conferir", não a prescrição de um paciente. Edite o comando, confira a frase e aprove ou descarte, com seu nome e a data. Nada disso aparece para o médico ainda.</p></div>
            ${this.erro ? `<div class="rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-sm p-3">${esc(this.erro)}</div>` : ''}
            <div class="p-3 rounded-lg border border-slate-700 bg-slate-800/40 space-y-2">
                <div class="flex flex-wrap items-center gap-2 text-sm text-slate-200">
                    <button id="pos-ler" class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40" ${this.lendo || this.acabou ? 'disabled' : ''}>${this.lendo ? 'Lendo…' : this.acabou ? 'Todas as bulas já foram lidas' : 'Ler próximas bulas do banco'}</button>
                    ${sel('pos-lote', String(this.lote), [['10', '10 bulas'], ['30', '30 bulas'], ['60', '60 bulas'], ['100', '100 bulas']])}
                    <span class="text-xs text-slate-400">cada bula pode ser grande; leia poucas por vez</span></div>
                ${this.relato ? `<div class="text-xs text-slate-300">${esc(this.relato)}</div>` : ''}
                <div class="grid grid-cols-2 gap-3"><label class="text-xs text-slate-300">Nome do revisor<input id="pos-nome" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.revisor)}"></label>
                    <label class="text-xs text-slate-300">Data da revisão<input id="pos-data" type="date" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.data)}"></label></div>
                ${this.erro2 ? `<div class="text-sm text-red-300">${esc(this.erro2)}</div>` : ''}</div>
            <details class="p-3 rounded-lg border border-slate-700 bg-slate-800/40" id="pos-prot" ${this.protAberto ? 'open' : ''}>
                <summary class="text-sm font-semibold text-slate-200 cursor-pointer">📚 Protocolos e consensos (PCDT, sociedades)</summary>
                <div class="mt-2 space-y-2 text-xs text-slate-300">
                    <p>Cole o texto ou escolha o PDF (lido no seu navegador, sem IA e sem envio). O leitor divide por tópico e usa o título do tópico como rótulo. Tudo fica "a conferir". Informe sempre a fonte e o link.</p>
                    <div class="p-2 rounded border border-slate-700 space-y-2" id="gov-quadro">
                        <div class="flex flex-wrap items-center gap-2"><b class="text-slate-200">PCDTs do Ministério da Saúde</b>
                            <select id="gov-letra" class="px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-white">${'abcdefghijlmnopqrstuvxz'.split('').map((l) => `<option value="${l}" ${l === this.gov.letra ? 'selected' : ''}>${l.toUpperCase()}</option>`).join('')}</select>
                            <button id="gov-buscar" class="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold disabled:opacity-40" ${this.gov.ocupado ? 'disabled' : ''}>${this.gov.ocupado ? 'Aguarde…' : '🔎 Buscar PCDTs desta letra'}</button>
                            <span class="text-slate-400">o servidor lê o índice do gov.br, devagar; só PDFs do Ministério</span></div>
                        ${this.gov.msg ? `<div class="text-slate-200">${esc(this.gov.msg)}</div>` : ''}
                        ${this.gov.itens ? `<div class="max-h-48 overflow-y-auto space-y-1">${this.gov.itens.map((g, k) => `<div class="flex items-center gap-2"><span class="flex-1 min-w-0 truncate">${esc(g.nome)}</span><button data-gov-importar="${k}" class="px-2 py-0.5 rounded bg-indigo-700 hover:bg-indigo-600 text-white" ${this.gov.ocupado ? 'disabled' : ''}>Usar este PDF</button></div>`).join('') || '<div class="text-slate-400">Nenhum PDF nesta letra.</div>'}</div>` : ''}</div>
                    <div class="grid grid-cols-2 gap-2">
                        <label>Título do documento<input id="prot-titulo" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.prot.titulo)}" placeholder="Ex.: PCDT Artrite Reumatoide"></label>
                        <label>Entidade<input id="prot-entidade" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.prot.entidade)}" placeholder="Ex.: Ministério da Saúde / Conitec"></label>
                        <label>Ano<input id="prot-ano" inputmode="numeric" maxlength="4" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.prot.ano)}"></label>
                        <label>Link da fonte<input id="prot-link" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-sm text-white" value="${esc(this.prot.link)}" placeholder="https://…"></label></div>
                    <label class="block">PDF<input id="prot-pdf" type="file" accept="application/pdf" class="mt-1 block text-xs"></label>
                    <label class="block">…ou texto colado<textarea id="prot-texto" rows="5" class="mt-1 w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-white font-mono">${esc(this.prot.texto)}</textarea></label>
                    <button id="prot-ler" class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40" ${this.lendo ? 'disabled' : ''}>Ler documento</button>
                    ${this.protRelato ? `<div class="text-slate-200">${esc(this.protRelato)}</div>` : ''}</div></details>
            <div class="flex flex-wrap items-center gap-2">
                <input id="pos-busca" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white" placeholder="Buscar medicação, rótulo ou trecho" value="${esc(this.busca)}">
                ${sel('pos-tipo', this.tipo, [['posologia', 'Posologias'], ['titulacao', 'Titulações'], ['excecao', 'Com exceção'], ['limite', 'Limites de dose'], ['ajuste', 'Ajustes renal/hepático'], ['todos', 'Todos os tipos']])}
                ${sel('pos-estado', this.estado, ESTADOS.map(([k, t]) => [k, k === 'todos' ? `${t} (${todos.length})` : `${t} (${c[k] || 0})`]))}
                <label class="flex items-center gap-2 text-xs text-slate-300" title="Esconde frases que explicam, descrevem estudo ou exame e não prescrevem dose; nada é apagado"><input type="checkbox" id="pos-receita" class="sw" ${this.soReceita ? 'checked' : ''}> só frases que parecem prescrição${this.escondidas ? ` (${this.escondidas} escondida(s))` : ''}</label>
                <label class="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" id="pos-ok" class="sw" ${this.somenteOk ? 'checked' : ''}> só as que o leitor entendeu por inteiro</label>
                <button id="pos-ia-lote" class="px-3 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold disabled:opacity-40" ${this.ocupadoIA || !p.itens.some((x) => x.tipo === 'posologia' && !x.completo) ? 'disabled' : ''} title="Envia à IA (Gemini) os itens a revisar desta página, em lotes de até 8 trechos">${this.ocupadoIA ? 'IA trabalhando…' : '🤖 IA nos itens a revisar desta página'}</button>
                <button id="pos-exportar" class="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold disabled:opacity-40" ${lista.length ? '' : 'disabled'} title="Baixa o resultado da pesquisa (todas as páginas) em um arquivo">⬇ Exportar resultado (${lista.length})</button></div>
            <div class="space-y-2">${linhas}</div>
            <div class="flex items-center gap-3 text-xs text-slate-400">
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="pos-ant" ${p.pagina <= 1 ? 'disabled' : ''}>← Anterior</button>
                <span>${p.de}–${p.ate} de ${p.total} · página ${p.pagina} de ${p.paginas}</span>
                <button class="px-2 py-1 rounded bg-slate-700 text-white disabled:opacity-40" id="pos-prox" ${p.pagina >= p.paginas ? 'disabled' : ''}>Próxima →</button></div></div>`;
        this.ligar();
    }

    guardar() {
        const g = (id) => this.el.querySelector(id);
        if (g('#pos-nome')) this.revisor = g('#pos-nome').value;
        if (g('#pos-data')) this.data = g('#pos-data').value;
    }

    ligar() {
        const q = (s) => this.el.querySelector(s);
        const b = q('#pos-busca');
        b?.addEventListener('input', () => { this.guardar(); this.busca = b.value; this.pagina = 1; this.desenhar(); const n = q('#pos-busca'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
        q('#pos-estado')?.addEventListener('change', (e) => { this.guardar(); this.estado = e.target.value; this.pagina = 1; this.desenhar(); });
        q('#pos-tipo')?.addEventListener('change', (e) => { this.guardar(); this.tipo = e.target.value; this.pagina = 1; this.desenhar(); });
        q('#pos-lote')?.addEventListener('change', (e) => { this.lote = Number(e.target.value) || 30; });
        q('#pos-receita')?.addEventListener('change', (e) => { this.guardar(); this.soReceita = e.target.checked; this.pagina = 1; this.desenhar(); });
        q('#pos-ok')?.addEventListener('change', (e) => { this.guardar(); this.somenteOk = e.target.checked; this.pagina = 1; this.desenhar(); });
        q('#pos-ant')?.addEventListener('click', () => { this.guardar(); this.pagina--; this.desenhar(); });
        q('#pos-prox')?.addEventListener('click', () => { this.guardar(); this.pagina++; this.desenhar(); });
        const d = q('#pos-data'); if (d) { aprimorarCampoData(d); d.addEventListener('change', () => this.guardar()); }
        q('#pos-ler')?.addEventListener('click', () => this.lerProximas());
        q('#prot-ler')?.addEventListener('click', () => this.lerProtocolo());
        q('#gov-letra')?.addEventListener('change', (e) => { this.gov.letra = e.target.value; });
        q('#gov-buscar')?.addEventListener('click', () => this.buscarGov());
        this.el.querySelectorAll('[data-gov-importar]').forEach((bt) => bt.addEventListener('click', () => this.usarGov(Number(bt.dataset.govImportar))));
        q('#pos-prot')?.addEventListener('toggle', (e) => { this.protAberto = e.target.open; });
        q('#prot-pdf')?.addEventListener('change', (e) => this.lerPdfProtocolo(e.target.files?.[0]));
        q('#pos-exportar')?.addEventListener('click', () => this.exportar());
        q('#pos-ia-lote')?.addEventListener('click', () => { const ids = paginar(this.itens(), this.pagina).itens.filter((x) => x.tipo === 'posologia' && !x.completo).map((x) => x.id); this.interpretarComIA(ids); });
        this.el.querySelectorAll('[data-pos-ia]').forEach((bt) => bt.addEventListener('click', () => this.interpretarComIA([bt.dataset.posIa])));
        this.el.querySelectorAll('[data-pos-iausar]').forEach((bt) => bt.addEventListener('click', () => {
            const [id, k] = bt.dataset.posIausar.split(':');
            const it = this.achar(id)?.item; const sg = it?.ia?.sugestoes?.[Number(k)];
            if (sg?.comando) this.mudar(id, (x) => editarComando(x, sg.comando));
        }));
        this.el.querySelectorAll('[data-pos-cmd]').forEach((i) => i.addEventListener('change', () => this.mudar(i.dataset.posCmd, (it) => editarComando(it, i.value))));
        for (const [attr, st] of [['data-pos-ap', 'aprovada'], ['data-pos-ds', 'descartada'], ['data-pos-vc', 'a_conferir']]) {
            this.el.querySelectorAll(`[${attr}]`).forEach((bt) => bt.addEventListener('click', () => {
                this.guardar();
                if (st !== 'a_conferir') { const erro = validarMeta({ revisor: this.revisor, data: this.data }); if (erro) { this.erro2 = erro; return this.desenhar(); } }
                this.mudar(bt.getAttribute(attr), (it) => decidirItem(it, st, { revisor: this.revisor, data: this.data }));
            }));
        }
    }

    guardarProt() {
        const v = (id) => this.el.querySelector(id)?.value ?? '';
        this.prot = { titulo: v('#prot-titulo'), entidade: v('#prot-entidade'), ano: v('#prot-ano').replace(/\D/g, '').slice(0, 4), link: v('#prot-link'), texto: v('#prot-texto') };
    }

    async buscarGov() {
        this.guardarProt(); this.protAberto = true;
        this.gov.ocupado = true; this.gov.msg = 'Lendo o índice do Ministério (pode levar 1 a 2 minutos)…'; this.gov.itens = null; this.desenhar();
        try { const r = await this.listarGovFn(this.gov.letra); this.gov.itens = r.itens || []; this.gov.msg = `${this.gov.itens.length} PDF(s) na letra ${this.gov.letra.toUpperCase()}.${r.avisos ? ` ${r.avisos} pasta(s) não lida(s).` : ''}`; }
        catch (e) { this.gov.msg = 'Não consegui: ' + (e?.message || e); }
        this.gov.ocupado = false; this.desenhar();
    }

    /** Baixa o PDF escolhido (servidor), lê o texto no navegador e preenche o formulário; o revisor confere e clica em "Ler documento". */
    async usarGov(k) {
        const g = this.gov.itens?.[k]; if (!g) return;
        this.guardarProt(); this.gov.ocupado = true; this.gov.msg = `Baixando "${g.nome}"…`; this.desenhar();
        try {
            const r = await this.baixarGovFn(g.url);
            const bin = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
            const { carregarPdfjs, pdfParaTexto } = await import('../utils/pdfTexto.js');
            this.prot = { ...this.prot, titulo: g.nome, entidade: 'Ministério da Saúde', link: g.url, texto: await pdfParaTexto(bin.buffer, await carregarPdfjs()) };
            this.gov.msg = `"${g.nome}" lido (${this.prot.texto.length} caracteres). Informe o ano e clique em "Ler documento".`;
        } catch (e) { this.gov.msg = 'Não consegui: ' + (e?.message || e); }
        this.gov.ocupado = false; this.desenhar();
    }

    async lerPdfProtocolo(arquivo) {
        if (!arquivo) return;
        this.guardarProt(); this.protAberto = true; this.protRelato = 'Lendo o PDF…'; this.desenhar();
        try {
            const { carregarPdfjs, pdfParaTexto } = await import('../utils/pdfTexto.js');
            this.prot.texto = await pdfParaTexto(await arquivo.arrayBuffer(), await carregarPdfjs());
            if (!this.prot.titulo) this.prot.titulo = arquivo.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
            this.protRelato = `PDF lido (${this.prot.texto.length} caracteres). Confira os dados e clique em "Ler documento".`;
        } catch (e) { this.protRelato = 'Não consegui ler o PDF: ' + (e?.message || e); }
        this.desenhar();
    }

    async lerProtocolo() {
        this.guardarProt(); this.protAberto = true; this.erro2 = '';
        const { titulo, entidade, ano, link, texto } = this.prot;
        if (!titulo.trim()) { this.protRelato = 'Informe o título do documento.'; return this.desenhar(); }
        if (!entidade.trim() || !/^https?:\/\//i.test(link.trim())) { this.protRelato = 'Informe a entidade e o link da fonte (começa com https://).'; return this.desenhar(); }
        if (!texto.trim()) { this.protRelato = 'Cole o texto ou escolha um PDF.'; return this.desenhar(); }
        this.lendo = true; this.desenhar();
        try {
            const achados = extrairPosologiasDeProtocolo(texto, { titulo });
            const probe = montarDocProtocolo(this.prot, achados, null);
            const { id, doc, cortados } = montarDocProtocolo(this.prot, achados, this.docs[probe.id] || null);
            await this.salvarFn([{ id, doc }]); this.docs[id] = doc;
            this.protRelato = `${doc.itens.length} posologia(s) reconhecida(s) em "${titulo}".${cortados ? ` Passou de ${MAX_ITENS_PROTOCOLO}: ${cortados} ficaram de fora; divida o documento.` : ''} Veja na lista abaixo (busque pelo título).`;
            this.busca = titulo; this.estado = 'todos'; this.pagina = 1;
        } catch (e) { this.protRelato = 'Não consegui ler: ' + (e?.message || e); }
        this.lendo = false; this.desenhar();
    }

    /** Baixa a lista filtrada (todas as páginas) em Markdown, para o revisor compartilhar. */
    exportar() {
        const lista = this.itens();
        const filtro = [this.tipo !== 'todos' ? (TIPOS[this.tipo] || this.tipo) : '', this.estado !== 'todos' ? `situação ${ROTULO[this.estado]}` : '', this.somenteOk ? 'só as entendidas por inteiro' : '', this.soReceita ? 'só frases que parecem prescrição' : '', this.busca ? `busca "${this.busca}"` : ''].filter(Boolean).join(', ');
        const texto = exportarMarkdown(lista, { filtro, geradoEm: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) }, (cmd) => parseFases(cmd || '').frase);
        this.ultimaExportacao = texto;
        const url = URL.createObjectURL(new Blob([texto], { type: 'text/markdown;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url; a.download = `posologias-bulas-${hojeISO()}.md`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.toast?.success?.(`${lista.length} posologia(s) exportadas.`);
    }

    achar(idItemAlvo) {
        const bulaId = Object.keys(this.docs).find((k) => (this.docs[k].itens || []).some((i) => i.id === idItemAlvo));
        return bulaId ? { bulaId, item: this.docs[bulaId].itens.find((i) => i.id === idItemAlvo), nome: this.docs[bulaId].nome } : null;
    }

    /** Manda à IA (saída estruturada) os trechos dos itens `ids`, em lotes de até 8; guarda as sugestões no item. Nada é aprovado. */
    async interpretarComIA(ids) {
        if (this.ocupadoIA || !ids.length) return;
        this.erro2 = ''; this.ocupadoIA = true; this.desenhar();
        let feitos = 0;
        try {
            for (let k = 0; k < ids.length; k += 8) {
                const grupo = ids.slice(k, k + 8).map((id) => this.achar(id)).filter(Boolean);
                const nome = [...new Set(grupo.map((g) => g.nome))].join(', ');
                const fonte = grupo.every((g) => this.docs[g.bulaId]?.tipo_fonte === 'protocolo') ? 'protocolo' : 'bula';
                const r = await this.iaFn({ trechos: grupo.map((g) => ({ id: g.item.id, texto: g.item.trecho })), nome, fonte });
                const porTrecho = {};
                for (const it of r.itens || []) (porTrecho[it.trecho_id] = porTrecho[it.trecho_id] || []).push(itemEstruturadoParaSugestao(it));
                for (const g of grupo) {
                    const sugestoes = porTrecho[g.item.id] || [];
                    await this.mudar(g.item.id, (x) => aplicarIA(x, sugestoes, { modelo: r.modelo || '' }), true);
                    feitos++;
                }
            }
            this.toast?.success?.(`IA interpretou ${feitos} trecho(s). Confira cada sugestão.`);
        } catch (e) { this.erro2 = 'A IA não conseguiu: ' + (e?.message || e); }
        this.ocupadoIA = false; this.desenhar();
    }

    /** Aplica `fn` ao item e grava o documento da bula dele. */
    async mudar(idItemAlvo, fn, silencioso = false) {
        if (!silencioso) this.erro2 = '';
        const bulaId = Object.keys(this.docs).find((k) => (this.docs[k].itens || []).some((i) => i.id === idItemAlvo));
        if (!bulaId) return;
        const doc = { ...this.docs[bulaId], itens: this.docs[bulaId].itens.map((i) => (i.id === idItemAlvo ? fn(i) : i)), atualizado_ms: Date.now() };
        try { await this.salvarFn([{ id: bulaId, doc }]); this.docs[bulaId] = doc; }
        catch (e) { this.erro2 = 'Não consegui salvar: ' + (e?.message || e); }
        if (!silencioso) this.desenhar();
    }

    async lerProximas() {
        this.guardar(); this.lendo = true; this.erro2 = ''; this.desenhar();
        try {
            const { bulas, ultimo, acabou } = await this.lerFn({ n: this.lote, depois: this.ultimo });
            const grava = []; let achadas = 0;
            for (const bl of bulas) {
                // apresentação que o texto da bula não declara: tenta o catálogo CMED (candidato "a conferir"; falha nunca trava)
                let cmed = null;
                try { if (this.cmedFn && !analisarApresentacao(bl.name, bl.sections).entradas.length) cmed = candidatoCmed(await this.cmedFn(bl), { mgsBula: forcasDaApresentacao(bl.name, bl.sections)?.mgs || [] }); } catch { cmed = null; }
                const ach = extrairPosologiasDeSecoes(bl.sections, { nome: bl.name, cmed });
                if (!ach.length && !this.docs[bl.id]) continue;
                const doc = mesclarBula(this.docs[bl.id] || null, { ...bl, apresentacao: rastrearApresentacao(bl.name, bl.sections, cmed) }, ach);
                achadas += ach.length; grava.push({ id: bl.id, doc });
            }
            if (grava.length) await this.salvarFn(grava);
            grava.forEach(({ id, doc }) => { this.docs[id] = doc; });
            this.ultimo = ultimo; this.acabou = acabou;
            this.relato = `Li ${bulas.length} bula(s): ${grava.length} com posologia reconhecida (${achadas} frase(s)).`;
        } catch (e) { this.erro2 = 'Não consegui ler as bulas: ' + (e?.message || e); }
        this.lendo = false; this.desenhar();
    }
}
