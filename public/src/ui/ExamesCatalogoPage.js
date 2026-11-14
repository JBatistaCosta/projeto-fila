// src/ui/ExamesCatalogoPage.js
// Super Admin > Catálogo > Exames TUSS/SUS. Atualiza o catálogo de exames (laboratório e imagem) usado nos pedidos de exame.
// Cada exame tem 3 colunas: 1) COMO O MÉDICO PEDE (nome do pedido + apelidos de busca), 2) TUSS (oficial, só leitura), 3) SIGTAP/SUS.
// "Pacotes" juntam vários exames sob um nome (ex.: Perfil lipídico): escolher o pacote no pedido adiciona todos.
//  - importa a planilha OFICIAL da ANS "Mapeamento TUSS x SIGTAP" (.xlsx baixado à mão), com pré-visualização das diferenças;
//  - edita à mão nome do pedido, apelidos e código SUS de um exame (a edição manual NÃO é apagada nas importações seguintes);
//  - exporta CSV e permite voltar ao catálogo embutido.
// Nada vai ao banco sem o clique em Publicar. Documento: docs/prescricao-medico.md (Catálogo de exames).

import {
    construirCatalogos, comparar, resumo, buscar, preservarManuais, susValido, paraCsv,
    nomeDoPedido, normalizarApelidos, validarPacote, novoIdPacote, importarModelos, mesclarModelos,
} from '../utils/examesCatalogo.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ANS_URL = 'https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-tabelas-relacionadas';
const NOME = { lab: 'Laboratório', imagem: 'Imagem e métodos diagnósticos' };

export class ExamesCatalogoPage {
    /** @param {{servicos?: object, xlsx?: object}} opcoes  servicos = { carregar, publicar, restaurar, embutido } (injetáveis para teste) */
    constructor(container, { servicos = null, xlsx = null } = {}) {
        this.el = container;
        this.servicosInjetados = servicos;
        this.xlsx = xlsx;
        this.estado = { lab: null, imagem: null };   // { itens, meta, publicado }
        this.novo = null;                            // resultado da importação aguardando Publicar
        this.mensagem = '';
        this.erro = '';
        this.busca = { tipo: 'lab', texto: '', filtro: 'todos' };
        this.pacotes = [];
        this.pacForm = null;   // pacote em edição: { id, n, a, tp, t: [], k, d, cid, fonte, rev, falt }
        this.previaModelos = null;   // { modelos, erros, avisos } aguardando Publicar
    }

    async servicos() {
        if (!this.servicosInjetados) {
            const s = await import('../services/catalogoExamesService.js');
            this.servicosInjetados = {
                carregar: () => s.carregarCatalogoExames({ recarregar: true }),
                publicar: s.publicarCatalogo, publicarPacotes: s.publicarPacotes, conferirCid10: s.conferirCid10, restaurar: s.restaurarEmbutido, embutido: s.embutido,
            };
        }
        return this.servicosInjetados;
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando catálogo de exames…</div>';
        try {
            const sv = await this.servicos();
            const c = await sv.carregar();
            this.pacotes = c.pacotes || [];
            for (const tipo of ['lab', 'imagem']) {
                const pub = c[tipo]?.itens;
                this.estado[tipo] = { itens: pub || sv.embutido(tipo), meta: c[tipo]?.meta || null, publicado: !!pub };
            }
        } catch (e) { this.erro = 'Não consegui ler o catálogo: ' + (e?.message || e); }
        this.desenhar();
    }

    cartao(tipo) {
        const e = this.estado[tipo];
        if (!e) return '';
        const r = resumo(e.itens);
        const fonte = e.publicado
            ? `Publicado${e.meta?.versao ? ' — ' + esc(e.meta.versao) : ''}${e.meta?.atualizado_em_ms ? ' em ' + new Date(e.meta.atualizado_em_ms).toLocaleDateString('pt-BR') : ''}`
            : 'Embutido no aplicativo (TUSS 22 de 06/2016; mapeamento ANS de 04/2017)';
        return `<div class="rounded-xl border border-slate-700 bg-slate-800/60 p-4" data-cartao="${tipo}">
            <div class="font-bold text-white">${NOME[tipo]}</div>
            <div class="text-xs text-slate-400 mt-1">${fonte}</div>
            <div class="text-sm text-slate-200 mt-2"><span data-total>${r.total}</span> exames · <span data-com-sus>${r.comSus}</span> com código SUS · <span data-manuais>${r.manuais}</span> SUS editados à mão · ${r.apelidos} com nome/apelidos próprios</div>
            <div class="flex gap-2 mt-3 text-xs">
                <button data-csv="${tipo}" class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white">Exportar CSV</button>
                ${e.publicado ? `<button data-restaurar="${tipo}" class="px-3 py-1.5 rounded bg-rose-700 hover:bg-rose-600 text-white">Voltar ao embutido</button>` : ''}
            </div></div>`;
    }

    previa() {
        if (!this.novo) return '';
        const n = this.novo;
        const linha = (tipo) => {
            const d = n.dif[tipo];
            const r = resumo(n.itens[tipo]);
            return `<tr><td class="py-1 pr-4 text-white">${NOME[tipo]}</td><td class="pr-4">${r.total}</td><td class="pr-4">${r.comSus}</td>
                <td class="pr-4 text-emerald-300">+${d.adicionados.length}</td><td class="pr-4 text-rose-300">−${d.removidos.length}</td>
                <td class="pr-4 text-amber-300">${d.susMudou.length}</td><td>${d.nomeMudou.length}</td></tr>`;
        };
        return `<div class="rounded-xl border border-sky-700 bg-slate-800/60 p-4 space-y-2" data-previa>
            <div class="font-bold text-white">Pré-visualização: ${esc(n.arquivo)}</div>
            <table class="text-xs text-slate-300"><thead class="text-slate-400"><tr>
                <th class="text-left pr-4">Catálogo</th><th class="text-left pr-4">Exames</th><th class="text-left pr-4">Com SUS</th>
                <th class="text-left pr-4">Novos</th><th class="text-left pr-4">Removidos</th><th class="text-left pr-4">SUS mudou</th><th class="text-left">Nome mudou</th></tr></thead>
                <tbody>${linha('lab')}${linha('imagem')}</tbody></table>
            ${n.avisos.length ? `<div class="text-xs text-amber-300">${n.avisos.map(esc).join('<br>')}</div>` : ''}
            <div class="text-xs text-slate-400">SUS editado à mão é mantido. Os pedidos já emitidos não mudam.</div>
            <div class="flex flex-wrap gap-2 items-center text-sm">
                <input id="ec-versao" value="${esc(n.versao)}" class="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white w-72" placeholder="Identificação da versão">
                <button id="ec-publicar" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">Publicar</button>
                <button id="ec-cancelar" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white">Cancelar</button>
            </div></div>`;
    }

    tabelaBusca() {
        const e = this.estado[this.busca.tipo];
        const filtro = this.busca.filtro;
        if (!e) return '';
        if (this.busca.texto.trim().length < 2 && filtro === 'todos') return '<div class="text-xs text-slate-500">Digite ao menos 2 letras (nome, apelido), um código TUSS ou um código SUS. Ou use o filtro "sem SUS".</div>';
        let base = e.itens;
        if (filtro === 'sem-sus') base = base.filter((i) => !i.s);
        if (filtro === 'editados') base = base.filter((i) => i.p || i.a?.length || i.man);
        const achados = this.busca.texto.trim().length >= 2 ? buscar(base, this.busca.texto, 30) : base.slice(0, 30);
        if (!achados.length) return '<div class="text-xs text-slate-500">Nada encontrado.</div>';
        return `<table class="w-full text-xs text-slate-200"><thead class="text-slate-400"><tr>
            <th class="text-left w-2/5">1. Como o médico pede (nome e apelidos)</th><th class="text-left w-1/4">2. TUSS (oficial)</th><th class="text-left">3. SIGTAP / SUS (10 dígitos)</th><th></th></tr></thead><tbody>
            ${achados.map((i) => `<tr class="border-t border-slate-700 align-top" data-linha="${i.t}">
                <td class="py-1 pr-2"><input data-nome="${i.t}" value="${esc(nomeDoPedido(i))}" class="w-full px-1 py-0.5 rounded bg-slate-900 border border-slate-600">
                    <input data-apel="${i.t}" value="${esc((i.a || []).join(', '))}" placeholder="apelidos de busca, separados por vírgula" class="w-full mt-1 px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300"></td>
                <td class="pr-2"><span class="font-mono">${i.t}</span><div class="text-slate-400">${esc(i.n)}</div></td>
                <td class="pr-2"><input data-sus="${i.t}" value="${esc(i.s || '')}" maxlength="10" inputmode="numeric" class="w-28 px-1 py-0.5 rounded bg-slate-900 border border-slate-600 font-mono">
                    <div class="text-slate-400">${esc(i.sn || '')}${i.man ? ' <span class="text-amber-300">(à mão)</span>' : ''}</div></td>
                <td><button data-salvar="${i.t}" class="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white">Salvar</button></td></tr>`).join('')}
            </tbody></table>`;
    }

    // ── Pacotes ────────────────────────────────────────────────────────────────────────────────
    htmlPacotes() {
        const lista = this.pacotes.length
            ? this.pacotes.map((p) => `<div class="flex items-center gap-2 text-xs py-1 border-t border-slate-700" data-pacote="${esc(p.id)}">
                <span class="flex-1"><b class="text-white">${p.k === 'modelo' ? '📋' : '📦'} ${esc(p.n)}</b> <span class="text-slate-400">${p.tp === 'lab' ? 'laboratório' : 'imagem'} · ${p.t.length} exames${p.a.length ? ' · apelidos: ' + esc(p.a.join(', ')) : ''}${p.cid?.length ? ' · CID-10: ' + esc(p.cid.join(', ')) : ''}</span>
                    ${p.k === 'modelo' ? `<span data-rev="${esc(p.id)}" class="ml-1 px-1.5 rounded ${p.rev ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}">${p.rev ? 'revisado' : 'a conferir'}</span>` : ''}</span>
                ${p.k === 'modelo' ? `<button data-pk-rev="${esc(p.id)}" class="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white">${p.rev ? 'Desmarcar revisão' : 'Marcar revisado'}</button>` : ''}
                <button data-pk-editar="${esc(p.id)}" class="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white">Editar</button>
                <button data-pk-excluir="${esc(p.id)}" class="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-white">Excluir</button></div>`).join('')
            : '<div class="text-xs text-slate-500">Nenhum pacote ou modelo ainda.</div>';
        const f = this.pacForm;
        const form = f ? `<div class="mt-2 p-3 rounded-lg bg-slate-900/60 border border-slate-600 space-y-2" data-pk-form>
                <div class="flex flex-wrap gap-2 text-sm">
                    <input id="pk-nome" value="${esc(f.n)}" placeholder="Nome do pedido (ex.: Perfil lipídico)" class="flex-1 min-w-[200px] px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white">
                    <select id="pk-tipo" ${f.t.length ? 'disabled' : ''} class="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white">
                        <option value="lab"${f.tp === 'lab' ? ' selected' : ''}>Laboratório</option><option value="imagem"${f.tp === 'imagem' ? ' selected' : ''}>Imagem</option></select></div>
                <input id="pk-apel" value="${esc(f.a)}" placeholder="apelidos de busca, separados por vírgula" class="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 text-slate-200 text-sm">
                <input id="pk-ind" value="${esc(f.d || '')}" placeholder="Indicação (texto que vai na justificativa do pedido)" class="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 text-slate-200 text-sm">
                <input id="pk-cid" value="${esc((f.cid || []).join(', '))}" placeholder="CID-10 do modelo, separados por vírgula (ex.: E11.9, I10)" class="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 text-slate-200 text-sm">
                <input id="pk-busca" placeholder="Buscar exame para incluir (nome, apelido, TUSS ou SUS)" class="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white text-sm">
                <div id="pk-resultados"></div>
                <div id="pk-incluidos">${this.htmlIncluidos()}</div>
                <div class="flex gap-2 text-sm"><button id="pk-salvar" class="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white">Salvar pacote</button>
                    <button id="pk-cancelar" class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white">Cancelar</button></div></div>`
            : `<div class="mt-2 flex flex-wrap gap-2 items-center"><button id="pk-novo" class="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-sm">+ Novo pacote</button>
                <label class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-sm cursor-pointer">Importar modelos de protocolo (.json)…
                    <input id="md-arquivo" type="file" accept=".json,application/json" style="display:none"></label></div>${this.htmlPreviaModelos()}'`;
        return `<div class="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-1" data-pacotes>
            <div class="font-bold text-white">Pacotes de pedido</div>
            <div class="text-xs text-slate-500">Um nome que adiciona vários exames de uma vez (ex.: Perfil lipídico, Coagulograma completo). O médico pode tirar o que não quiser depois.
                <b>📋 Modelos de protocolo</b> são pacotes com indicação e CID-10 (gerados por IA, entram "a conferir" até você marcar como revisado); ao usá-los, a justificativa e o CID do pedido são preenchidos se estiverem vazios.</div>
            ${lista}${form}</div>`;
    }

    htmlIncluidos() {
        const f = this.pacForm;
        if (!f.t.length) return '<div class="text-xs text-slate-500">Nenhum exame incluído.</div>';
        const base = this.estado[f.tp]?.itens || [];
        return f.t.map((c) => { const i = base.find((x) => x.t === c); return `<div class="flex items-center gap-2 text-xs"><span class="font-mono">${esc(c)}</span><span class="flex-1">${esc(i ? nomeDoPedido(i) : '(não está no catálogo)')}</span>
            <button data-pk-tirar="${esc(c)}" class="px-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white">×</button></div>`; }).join('');
    }

    lerFormPacote() {
        const f = this.pacForm;
        if (!f) return;
        const v = (id) => this.el.querySelector(id)?.value;
        if (v('#pk-nome') != null) f.n = v('#pk-nome');
        if (v('#pk-apel') != null) f.a = v('#pk-apel');
        if (v('#pk-tipo') != null) f.tp = v('#pk-tipo');
        if (v('#pk-ind') != null) f.d = v('#pk-ind');
        if (v('#pk-cid') != null) f.cid = v('#pk-cid');
    }

    htmlPreviaModelos() {
        const m = this.previaModelos;
        if (!m) return '';
        return `<div class="mt-2 p-3 rounded-lg bg-slate-900/60 border border-slate-600 text-xs space-y-1" data-md-previa>
            <div class="text-slate-200"><b>${m.modelos.length}</b> modelo(s) prontos para importar · ${m.erros.length} recusado(s) · ${m.avisos.length} aviso(s)</div>
            ${m.erros.map((e) => `<div class="text-rose-300" data-md-erro>✗ ${esc(e)}</div>`).join('')}
            ${m.avisos.map((e) => `<div class="text-amber-300" data-md-aviso>! ${esc(e)}</div>`).join('')}
            ${m.modelos.map((x) => `<div class="text-slate-300">📋 ${esc(x.n)} (${x.tp === 'lab' ? 'lab' : 'imagem'}, ${x.t.length} exames${x.cid.length ? ', CID-10: ' + esc(x.cid.join(', ')) : ''})</div>`).join('')}
            <div class="flex gap-2 text-sm pt-1">${m.modelos.length ? '<button id="md-publicar" class="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white">Publicar modelos (a conferir)</button>' : ''}
                <button id="md-cancelar" class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white">Cancelar</button></div></div>`;
    }

    async importarModelosArquivo(arquivo) {
        if (!arquivo) return;
        this.erro = ''; this.mensagem = '';
        try {
            const lista = JSON.parse(await arquivo.text());
            const sv = await this.servicos();
            const cids = [...new Set((Array.isArray(lista) ? lista : []).flatMap((m) => (Array.isArray(m?.cid10) ? m.cid10 : []).map((c) => String(c).trim().toUpperCase())))];
            let cidOk = null;
            if (sv.conferirCid10 && cids.length) { try { cidOk = await sv.conferirCid10(cids); } catch (e) { this.erro = 'Não consegui conferir os CID-10 no catálogo oficial (' + (e?.message || e) + '). Só o formato foi conferido.'; } }
            this.previaModelos = importarModelos(lista, { lab: this.estado.lab.itens, imagem: this.estado.imagem.itens }, cidOk);
        } catch (e) { this.previaModelos = null; this.erro = 'Arquivo inválido: ' + (e?.message || e); }
        this.desenhar();
    }

    async publicarModelos() {
        const m = this.previaModelos;
        if (!m?.modelos.length) return;
        const lista = mesclarModelos(this.pacotes, m.modelos);
        this.previaModelos = null;
        await this.gravarPacotes(lista, `${m.modelos.length} modelo(s) publicado(s), a conferir.`);
    }

    ligarPacotes() {
        const q = (s) => this.el.querySelector(s);
        q('#pk-novo')?.addEventListener('click', () => { this.pacForm = { id: novoIdPacote(), n: '', a: '', tp: 'lab', t: [] }; this.desenhar(); });
        q('#md-arquivo')?.addEventListener('change', (ev) => this.importarModelosArquivo(ev.target.files?.[0]));
        q('#md-publicar')?.addEventListener('click', () => this.publicarModelos());
        q('#md-cancelar')?.addEventListener('click', () => { this.previaModelos = null; this.desenhar(); });
        this.el.querySelectorAll('[data-pk-rev]').forEach((b) => b.addEventListener('click', () => {
            const id = b.dataset.pkRev;
            this.gravarPacotes(this.pacotes.map((p) => (p.id === id ? { ...p, rev: !p.rev } : p)), 'Revisão atualizada.');
        }));
        q('#pk-cancelar')?.addEventListener('click', () => { this.pacForm = null; this.desenhar(); });
        q('#pk-salvar')?.addEventListener('click', () => this.salvarPacote());
        this.el.querySelectorAll('[data-pk-editar]').forEach((b) => b.addEventListener('click', () => {
            const p = this.pacotes.find((x) => x.id === b.dataset.pkEditar);
            if (p) { this.pacForm = { id: p.id, n: p.n, a: p.a.join(', '), tp: p.tp, t: [...p.t], k: p.k, d: p.d || '', cid: (p.cid || []).join(', '), fonte: p.fonte, rev: p.rev, falt: p.falt }; this.desenhar(); }
        }));
        this.el.querySelectorAll('[data-pk-excluir]').forEach((b) => b.addEventListener('click', () => this.excluirPacote(b.dataset.pkExcluir)));
        q('#pk-busca')?.addEventListener('input', (ev) => {
            this.lerFormPacote();
            const base = this.estado[this.pacForm.tp]?.itens || [];
            const achados = buscar(base, ev.target.value, 12).filter((i) => !this.pacForm.t.includes(i.t));
            q('#pk-resultados').innerHTML = achados.map((i) => `<div data-pk-add="${i.t}" class="px-2 py-1 text-xs cursor-pointer hover:bg-slate-700 border-b border-slate-700">
                <span class="font-mono">${i.t}</span> ${esc(nomeDoPedido(i))}</div>`).join('');
            q('#pk-resultados').querySelectorAll('[data-pk-add]').forEach((r) => r.addEventListener('click', () => {
                this.lerFormPacote(); this.pacForm.t.push(r.dataset.pkAdd);
                q('#pk-resultados').innerHTML = ''; q('#pk-busca').value = '';
                q('#pk-incluidos').innerHTML = this.htmlIncluidos(); this.ligarTirar();
                q('#pk-tipo').disabled = true;
            }));
        });
        this.ligarTirar();
    }

    ligarTirar() {
        this.el.querySelectorAll('[data-pk-tirar]').forEach((b) => b.addEventListener('click', () => {
            this.lerFormPacote(); this.pacForm.t = this.pacForm.t.filter((c) => c !== b.dataset.pkTirar);
            this.el.querySelector('#pk-incluidos').innerHTML = this.htmlIncluidos(); this.ligarTirar();
            this.el.querySelector('#pk-tipo').disabled = this.pacForm.t.length > 0;
        }));
    }

    async salvarPacote() {
        this.lerFormPacote();
        const f = this.pacForm;
        const pacote = { id: f.id, n: f.n.trim(), tp: f.tp, t: f.t, a: normalizarApelidos(f.a), k: f.k, d: f.d, cid: f.cid, fonte: f.fonte, rev: f.rev, falt: f.falt };
        if (!pacote.k && (String(pacote.d || '').trim() || String(pacote.cid || '').trim())) pacote.k = 'modelo';
        const erros = validarPacote(pacote, { lab: this.estado.lab.itens, imagem: this.estado.imagem.itens });
        if (erros.length) { this.erro = erros.join(' '); return this.desenhar(); }
        const lista = this.pacotes.some((p) => p.id === pacote.id) ? this.pacotes.map((p) => (p.id === pacote.id ? pacote : p)) : [...this.pacotes, pacote];
        await this.gravarPacotes(lista, `Pacote "${pacote.n}" salvo.`);
    }

    async excluirPacote(id) {
        const p = this.pacotes.find((x) => x.id === id);
        if (!p || !window.confirm(`Excluir o pacote "${p.n}"?`)) return;
        await this.gravarPacotes(this.pacotes.filter((x) => x.id !== id), `Pacote "${p.n}" excluído.`);
    }

    async gravarPacotes(lista, msg) {
        try {
            await (await this.servicos()).publicarPacotes(lista);
            this.pacForm = null; this.erro = '';
            await this.render();
            this.mensagem = msg; this.desenhar(); this.mensagem = '';
        } catch (e) { this.erro = 'Não consegui salvar os pacotes: ' + (e?.message || e); this.desenhar(); }
    }

    desenhar() {
        this.el.innerHTML = `<div class="p-6 max-w-5xl space-y-4">
            <h1 class="text-xl font-bold text-white">Exames — catálogo TUSS / SUS</h1>
            <p class="text-sm text-slate-400">Catálogo usado nos pedidos de exame (laboratório e imagem). Atualize importando a planilha oficial da ANS
                <strong>Mapeamento TUSS x SIGTAP</strong> (ZIP em <a class="text-sky-400 underline" target="_blank" rel="noopener" href="${ANS_URL}">gov.br/ans — tabelas relacionadas</a>;
                baixe à mão e abra o .xlsx aqui). O SUS só aparece quando o mapeamento aponta um único procedimento ou foi escolhido por você.
                Confirme o código no SIGTAP antes de faturar.</p>
            ${this.erro ? `<div class="text-sm text-rose-300" data-erro>${esc(this.erro)}</div>` : ''}
            ${this.mensagem ? `<div class="text-sm text-emerald-300" data-msg>${esc(this.mensagem)}</div>` : ''}
            <div class="grid md:grid-cols-2 gap-3">${this.cartao('lab')}${this.cartao('imagem')}</div>
            <div class="flex flex-wrap gap-2 items-center text-sm">
                <label class="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white cursor-pointer">Importar planilha da ANS (.xlsx)…
                    <input id="ec-arquivo" type="file" accept=".xlsx" style="display:none"></label>
            </div>
            ${this.previa()}
            ${this.htmlPacotes()}
            <div class="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-2">
                <div class="font-bold text-white">Editar exames: como o médico pede, apelidos e SUS</div>
                <div class="flex gap-2 text-sm">
                    <select id="ec-tipo" class="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white">
                        <option value="lab"${this.busca.tipo === 'lab' ? ' selected' : ''}>Laboratório</option>
                        <option value="imagem"${this.busca.tipo === 'imagem' ? ' selected' : ''}>Imagem</option></select>
                    <select id="ec-filtro" class="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white">
                        <option value="todos"${this.busca.filtro === 'todos' ? ' selected' : ''}>Todos</option>
                        <option value="sem-sus"${this.busca.filtro === 'sem-sus' ? ' selected' : ''}>Sem SUS</option>
                        <option value="editados"${this.busca.filtro === 'editados' ? ' selected' : ''}>Editados à mão</option></select>
                    <input id="ec-busca" value="${esc(this.busca.texto)}" placeholder="Buscar por nome, apelido, TUSS ou SUS" class="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white"></div>
                <div id="ec-resultados">${this.tabelaBusca()}</div>
                <div class="text-xs text-slate-500">Nome em branco volta ao nome padrão; SUS vazio = sem código SUS. A edição vale para todos e é mantida nas próximas importações.</div>
            </div></div>`;
        this.ligar();
    }

    ligar() {
        const q = (s) => this.el.querySelector(s);
        q('#ec-arquivo')?.addEventListener('change', (ev) => this.importar(ev.target.files?.[0]));
        q('#ec-publicar')?.addEventListener('click', () => this.publicarNovo());
        q('#ec-cancelar')?.addEventListener('click', () => { this.novo = null; this.desenhar(); });
        this.el.querySelectorAll('[data-csv]').forEach((b) => b.addEventListener('click', () => this.exportar(b.dataset.csv)));
        this.el.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', () => this.restaurar(b.dataset.restaurar)));
        q('#ec-tipo')?.addEventListener('change', (ev) => { this.busca.tipo = ev.target.value; this.atualizarBusca(); });
        q('#ec-filtro')?.addEventListener('change', (ev) => { this.busca.filtro = ev.target.value; this.atualizarBusca(); });
        this.ligarPacotes();
        q('#ec-busca')?.addEventListener('input', (ev) => { this.busca.texto = ev.target.value; this.atualizarBusca(); });
        this.ligarLinhas();
    }

    atualizarBusca() { this.el.querySelector('#ec-resultados').innerHTML = this.tabelaBusca(); this.ligarLinhas(); }

    ligarLinhas() {
        this.el.querySelectorAll('[data-salvar]').forEach((b) => b.addEventListener('click', () => this.salvarSus(b.dataset.salvar)));
    }

    async lerXlsx(arquivo) {
        const XLSX = this.xlsx || window.XLSX;
        if (!XLSX) throw new Error('Leitor de planilhas (SheetJS) não carregou. Recarregue a página.');
        const buf = await arquivo.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const nomeMapa = wb.SheetNames.find((n) => /mapeamento/i.test(n));
        const nomeTuss = wb.SheetNames.find((n) => /tuss/i.test(n) && !/mapeamento/i.test(n));
        if (!nomeMapa || !nomeTuss) throw new Error(`Não achei as abas esperadas ("Mapeamento ativos" e "TUSS 22 …"). Abas do arquivo: ${wb.SheetNames.join(', ')}.`);
        const linhas = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true });
        return { tuss: linhas(nomeTuss), mapa: linhas(nomeMapa) };
    }

    async importar(arquivo) {
        if (!arquivo) return;
        this.erro = ''; this.mensagem = '';
        try {
            const { tuss, mapa } = await this.lerXlsx(arquivo);
            const c = construirCatalogos(tuss, mapa);
            const itens = {
                lab: preservarManuais(c.lab, this.estado.lab.itens),
                imagem: preservarManuais(c.imagem, this.estado.imagem.itens),
            };
            this.novo = {
                arquivo: arquivo.name, itens, avisos: c.avisos, versao: arquivo.name.replace(/\.xlsx$/i, ''),
                dif: { lab: comparar(this.estado.lab.itens, itens.lab), imagem: comparar(this.estado.imagem.itens, itens.imagem) },
            };
        } catch (e) { this.novo = null; this.erro = e?.message || String(e); }
        this.desenhar();
    }

    async publicarNovo() {
        if (!this.novo) return;
        const versao = this.el.querySelector('#ec-versao')?.value.trim() || this.novo.versao;
        try {
            const sv = await this.servicos();
            for (const tipo of ['lab', 'imagem']) await sv.publicar(tipo, this.novo.itens[tipo], { fonte: 'ANS Mapeamento TUSS x SIGTAP (importação pelo Super Admin)', versao });
            this.novo = null; this.mensagem = 'Catálogo publicado. Os pedidos de exame passam a usá-lo na próxima vez que a tela for aberta.';
            this.erro = '';
            await this.render();
            this.mensagem = '';
        } catch (e) { this.erro = 'Não consegui publicar: ' + (e?.message || e); this.desenhar(); }
    }

    async salvarSus(tuss) {
        const e = this.estado[this.busca.tipo];
        const val = (nome) => this.el.querySelector(`[data-${nome}="${tuss}"]`)?.value ?? '';
        const sus = val('sus').replace(/\D/g, '');
        if (!susValido(sus)) { this.erro = 'O código SUS (SIGTAP) tem 10 dígitos, ou fica vazio.'; return this.desenhar(); }
        const nome = val('nome').trim().replace(/\s+/g, ' ');
        const apelidos = normalizarApelidos(val('apel'));
        const itens = e.itens.map((i) => {
            if (i.t !== tuss) return i;
            const o = { ...i, s: sus, sn: sus === i.s ? i.sn : '' };
            if (sus !== (i.s || '')) o.man = true;
            const padrao = nomeDoPedido({ ...i, p: '' });
            if (nome && nome !== padrao) o.p = nome; else delete o.p;
            if (apelidos.length) o.a = apelidos; else delete o.a;
            return o;
        });
        try {
            const sv = await this.servicos();
            await sv.publicar(this.busca.tipo, itens, { fonte: e.meta?.fonte || 'Catálogo embutido + edição manual', versao: e.meta?.versao || 'edição manual' });
            this.erro = ''; this.mensagem = `Exame ${tuss} salvo.`;
            const busca = { ...this.busca };
            await this.render();
            this.busca = busca;
            this.desenhar();
        } catch (er) { this.erro = 'Não consegui salvar: ' + (er?.message || er); this.desenhar(); }
    }

    exportar(tipo) {
        const blob = new Blob([paraCsv(this.estado[tipo].itens)], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `exames-tuss-sus-${tipo}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    async restaurar(tipo) {
        if (!window.confirm(`Voltar o catálogo de ${NOME[tipo]} ao embutido? Os SUS editados à mão serão perdidos.`)) return;
        try { await (await this.servicos()).restaurar(tipo); this.mensagem = 'Voltou ao catálogo embutido.'; await this.render(); }
        catch (e) { this.erro = 'Não consegui restaurar: ' + (e?.message || e); this.desenhar(); }
    }
}
