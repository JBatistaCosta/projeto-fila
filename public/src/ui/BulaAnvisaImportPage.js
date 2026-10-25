// src/ui/BulaAnvisaImportPage.js
// Super Admin > Catálogo > Bulas da Anvisa. Importa para o banco de bulas (bula_texts) os PDFs da bula profissional
// que o usuário baixa à mão no Bulário da Anvisa (o site não pode ser embutido nem acessado por robô).
// O PDF é lido AQUI, no navegador (pdf.js), sem IA e sem enviar o arquivo a servidor; só o texto vai para o banco, depois do clique em Salvar.
// Também pode vigiar a pasta Downloads (File System Access API, Chrome/Edge): PDF novo entra na fila sozinho.

import { parseBulaAnvisa, montarDocumentoBula, situacaoDaFila } from '../utils/anvisaPdf.js';
import { pdfParaTexto } from '../utils/pdfTexto.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BULARIO_URL = 'https://consultas.anvisa.gov.br/#/bulario/';

const ROTULO = {
    lendo: ['Lendo…', '#94a3b8'],
    pronto: ['Pronto', '#34d399'],
    'ja-existe': ['Já importada', '#fbbf24'],
    'sem-registro': ['Sem registro legível — não dá para importar', '#f87171'],
    'sem-texto': ['PDF sem texto (escaneado?) — não dá para importar', '#f87171'],
    erro: ['Erro ao ler', '#f87171'],
    salvo: ['Salvo ✔', '#34d399'],
};

export class BulaAnvisaImportPage {
    /** @param {{servicos?: object, pdfjs?: object}} opcoes  servicos = { bulaExiste, buscarPerfisPorRegistro, salvarBula } (injetáveis para teste) */
    constructor(container, { servicos = null, pdfjs = null } = {}) {
        this.el = container;
        this.servicosInjetados = servicos;
        this.pdfjs = pdfjs;
        this.fila = [];
        this.chaves = new Set();
        this.seq = 0;
        this.dir = null;
        this.timer = null;
        this.mensagem = '';
    }

    async servicos() {
        if (!this.servicosInjetados) this.servicosInjetados = await import('../services/bulaAnvisaService.js');
        return this.servicosInjetados;
    }

    render() {
        const podePasta = typeof window.showDirectoryPicker === 'function';
        this.el.innerHTML = `
            <div class="p-6 max-w-5xl space-y-4">
                <h1 class="text-xl font-bold text-white">Bulas da Anvisa — importar</h1>
                <p class="text-sm text-slate-400">
                    Abra o Bulário da Anvisa ao lado, baixe a <strong>Bula do profissional</strong> (PDF) e arraste para cá
                    (ou deixe a pasta Downloads vigiada). O PDF é lido <strong>neste navegador</strong>, sem IA; nada é salvo sem o seu clique.
                    Na receita, a bula da Anvisa passa a aparecer no lugar da do BulasMed (pelo número de registro).
                </p>
                <div class="flex flex-wrap gap-2 items-center text-sm">
                    <a id="ba-abrir" href="${BULARIO_URL}" target="anvisa_bulario" rel="noopener"
                       class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white">Abrir Bulário da Anvisa ↗</a>
                    <label class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white cursor-pointer">
                        Escolher PDFs…
                        <input id="ba-input" type="file" accept="application/pdf,.pdf" multiple style="display:none">
                    </label>
                    ${podePasta ? `<button id="ba-pasta" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white">${this.dir ? 'Parar de vigiar a pasta' : 'Vigiar pasta Downloads…'}</button>` : ''}
                    <span id="ba-pasta-info" class="text-xs text-slate-400">${this.dir ? 'Vigiando a pasta escolhida: PDFs novos entram na fila sozinhos.' : (podePasta ? '' : 'Vigiar pasta só funciona no Chrome/Edge; aqui, arraste os PDFs.')}</span>
                </div>
                <div id="ba-drop" style="border:2px dashed #475569;border-radius:12px;padding:28px;text-align:center;color:#94a3b8" tabindex="0">
                    Arraste aqui um ou vários PDFs de bula da Anvisa
                </div>
                <div id="ba-msg" class="text-sm text-slate-200" aria-live="polite">${esc(this.mensagem)}</div>
                <div id="ba-lista"></div>
                <div id="ba-acoes" class="flex gap-2"></div>
            </div>`;
        const input = this.el.querySelector('#ba-input');
        input.addEventListener('change', () => { this.addFiles([...input.files]); input.value = ''; });
        const drop = this.el.querySelector('#ba-drop');
        ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.style.borderColor = '#34d399'; }));
        ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.style.borderColor = '#475569'; }));
        drop.addEventListener('drop', (e) => this.addFiles([...(e.dataTransfer?.files || [])]));
        this.el.querySelector('#ba-pasta')?.addEventListener('click', () => (this.dir ? this.pararPasta() : this.vigiarPasta()));
        this.renderLista();
    }

    renderLista() {
        const lista = this.el.querySelector('#ba-lista');
        const acoes = this.el.querySelector('#ba-acoes');
        if (!lista) return;
        if (!this.fila.length) { lista.innerHTML = ''; acoes.innerHTML = ''; return; }
        lista.innerHTML = `
            <table class="w-full text-sm text-slate-200" style="border-collapse:collapse">
                <thead><tr class="text-left text-xs text-slate-400">
                    <th style="padding:4px"></th><th>Arquivo</th><th>Bula</th><th>Registro</th><th>Data</th><th>Atende</th><th>Situação</th>
                </tr></thead>
                <tbody>${this.fila.map((it) => this.linha(it)).join('')}</tbody>
            </table>`;
        lista.querySelectorAll('input[data-sel]').forEach((cb) => cb.addEventListener('change', () => {
            const it = this.fila.find((x) => String(x.id) === cb.dataset.sel);
            if (it) it.sel = cb.checked;
            this.atualizarAcoes();
        }));
        this.atualizarAcoes();
    }

    linha(it) {
        const [rotulo, cor] = ROTULO[it.estado] || ['', '#94a3b8'];
        const p = it.parsed;
        const atende = it.perfis?.length
            ? `${it.perfis.length}: ${esc(it.perfis.slice(0, 3).map((x) => x.nome).join(', '))}${it.perfis.length > 3 ? '…' : ''}`
            : (p?.registros?.length ? 'nenhum no catálogo' : '—');
        const podeMarcar = ['pronto', 'ja-existe'].includes(it.estado);
        return `<tr data-arquivo="${esc(it.arquivo)}" style="border-top:1px solid #334155">
            <td style="padding:4px"><input type="checkbox" data-sel="${it.id}" ${it.sel ? 'checked' : ''} ${podeMarcar ? '' : 'disabled'}></td>
            <td style="word-break:break-all">${esc(it.arquivo)}${it.origem === 'pasta' ? ' <span class="text-xs text-slate-500">(pasta)</span>' : ''}</td>
            <td>${esc(p?.name || '—')}<div class="text-xs text-slate-500">${esc(p?.audience || '')} · ${p?.sections?.length || 0} seções</div></td>
            <td>${esc((p?.registros || []).join(', ') || '—')}</td>
            <td>${esc(p?.bula_date || '—')}</td>
            <td class="text-xs">${atende}</td>
            <td style="color:${cor}">${esc(rotulo)}${it.erro ? `<div class="text-xs">${esc(it.erro)}</div>` : ''}${(p?.avisos?.length && it.estado === 'pronto') ? `<div class="text-xs text-amber-400">${esc(p.avisos.join('; '))}</div>` : ''}</td>
        </tr>`;
    }

    atualizarAcoes() {
        const acoes = this.el.querySelector('#ba-acoes');
        const n = this.fila.filter((x) => x.sel && ['pronto', 'ja-existe'].includes(x.estado)).length;
        acoes.innerHTML = `
            <button id="ba-salvar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm" ${n ? '' : 'disabled'}>Salvar selecionados (${n})</button>
            <button id="ba-limpar" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">Limpar fila</button>`;
        acoes.querySelector('#ba-salvar').addEventListener('click', () => this.salvar());
        acoes.querySelector('#ba-limpar').addEventListener('click', () => { this.fila = []; this.chaves.clear(); this.dizer(''); this.renderLista(); });
    }

    dizer(texto) {
        this.mensagem = texto;
        const el = this.el.querySelector('#ba-msg');
        if (el) el.textContent = texto;
    }

    /** Coloca PDFs na fila e lê cada um (em paralelo limitado pela própria leitura; são poucos). */
    async addFiles(arquivos, origem = 'arrastado') {
        const pdfs = arquivos.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
        if (arquivos.length > pdfs.length) this.dizer('Ignorei arquivos que não são PDF.');
        const novos = [];
        for (const f of pdfs) {
            const chave = `${f.name}|${f.size}|${f.lastModified}`;
            if (this.chaves.has(chave)) continue;
            this.chaves.add(chave);
            const it = { id: ++this.seq, arquivo: f.name, estado: 'lendo', parsed: null, doc: null, perfis: [], sel: false, origem, erro: '' };
            this.fila.push(it);
            novos.push([it, f]);
        }
        this.renderLista();
        for (const [it, f] of novos) await this.ler(it, f);
        this.renderLista();
    }

    async ler(it, arquivo) {
        try {
            const serv = await this.servicos();
            const texto = await pdfParaTexto(await arquivo.arrayBuffer(), this.pdfjs);
            it.parsed = parseBulaAnvisa(texto, arquivo.name);
            it.doc = montarDocumentoBula(it.parsed);
            const jaExiste = it.doc ? await serv.bulaExiste(it.doc.id).catch(() => false) : false;
            if (it.doc) {
                const grupos = await Promise.all(it.parsed.registros.map((r) => serv.buscarPerfisPorRegistro(r).catch(() => [])));
                const vistos = new Map();
                grupos.flat().forEach((p) => vistos.set(p.id, p));
                it.perfis = [...vistos.values()];
            }
            it.estado = situacaoDaFila(it.parsed, jaExiste);
            it.sel = it.estado === 'pronto'; // "já importada" só substitui se a pessoa marcar
        } catch (e) {
            it.estado = /sem texto/i.test(e.message) ? 'sem-texto' : 'erro';
            it.erro = it.estado === 'erro' ? String(e.message || e).slice(0, 160) : '';
        }
        this.renderLista();
    }

    async salvar() {
        const serv = await this.servicos();
        const alvos = this.fila.filter((x) => x.sel && ['pronto', 'ja-existe'].includes(x.estado) && x.doc);
        let ok = 0; let falhas = 0;
        for (const it of alvos) {
            try {
                await serv.salvarBula({ id: it.doc.id, data: { ...it.doc.data, perfis_casados: it.perfis.length } });
                it.estado = 'salvo'; it.sel = false; ok++;
            } catch (e) {
                it.estado = 'erro'; it.erro = String(e.message || e).slice(0, 160); falhas++;
            }
        }
        this.dizer(`${ok} bula(s) salva(s) no banco de bulas${falhas ? `; ${falhas} com erro` : ''}.`);
        this.renderLista();
    }

    // ── pasta Downloads ──
    async vigiarPasta() {
        try {
            this.dir = await window.showDirectoryPicker({ mode: 'read' });
        } catch (_) { return; } // a pessoa cancelou
        this.desde = Date.now();
        this.vistos = new Set();
        this.timer = setInterval(() => this.varrerPasta(), 3000);
        this.render();
        this.varrerPasta();
    }

    pararPasta() {
        clearInterval(this.timer);
        this.timer = null; this.dir = null;
        this.render();
    }

    async varrerPasta() {
        if (!this.dir || this.varrendo) return;
        this.varrendo = true;
        try {
            for await (const [nome, h] of this.dir.entries()) {
                if (h.kind !== 'file' || !/\.pdf$/i.test(nome)) continue; // download em andamento termina em .crdownload
                const f = await h.getFile();
                if (!f.size || f.lastModified < this.desde - 2000) continue; // só o que chegou depois de começar a vigiar
                const chave = `${nome}|${f.size}|${f.lastModified}`;
                if (this.vistos.has(chave)) continue;
                this.vistos.add(chave);
                await this.addFiles([f], 'pasta');
            }
        } catch (e) {
            this.dizer('Não consegui ler a pasta (permissão?). Escolha a pasta de novo.');
            this.pararPasta();
        } finally { this.varrendo = false; }
    }

    destroy() { clearInterval(this.timer); this.timer = null; }
}
