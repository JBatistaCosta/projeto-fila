// src/ui/ExamesCatalogoPage.js
// Super Admin > Catálogo > Exames TUSS/SUS. Atualiza o catálogo de exames (laboratório e imagem) usado nos pedidos de exame:
//  - importa a planilha OFICIAL da ANS "Mapeamento TUSS x SIGTAP" (.xlsx baixado à mão), com pré-visualização das diferenças;
//  - edita à mão o código SUS de um exame (a edição manual NÃO é apagada nas importações seguintes);
//  - exporta CSV e permite voltar ao catálogo embutido.
// Nada vai ao banco sem o clique em Publicar. Documento: docs/prescricao-medico.md (Catálogo de exames).

import {
    construirCatalogos, comparar, resumo, buscar, preservarManuais, susValido, paraCsv,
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
        this.busca = { tipo: 'lab', texto: '' };
    }

    async servicos() {
        if (!this.servicosInjetados) {
            const s = await import('../services/catalogoExamesService.js');
            this.servicosInjetados = {
                carregar: () => s.carregarCatalogoExames({ recarregar: true }),
                publicar: s.publicarCatalogo, restaurar: s.restaurarEmbutido, embutido: s.embutido,
            };
        }
        return this.servicosInjetados;
    }

    async render() {
        this.el.innerHTML = '<div class="p-6 text-slate-400 text-sm">Carregando catálogo de exames…</div>';
        try {
            const sv = await this.servicos();
            const c = await sv.carregar();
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
            <div class="text-sm text-slate-200 mt-2"><span data-total>${r.total}</span> exames · <span data-com-sus>${r.comSus}</span> com código SUS · <span data-manuais>${r.manuais}</span> SUS editados à mão</div>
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
        if (!e || this.busca.texto.trim().length < 2) return '<div class="text-xs text-slate-500">Digite ao menos 2 letras (nome), um código TUSS ou um código SUS.</div>';
        const achados = buscar(e.itens, this.busca.texto, 30);
        if (!achados.length) return '<div class="text-xs text-slate-500">Nada encontrado.</div>';
        return `<table class="w-full text-xs text-slate-200"><thead class="text-slate-400"><tr>
            <th class="text-left">TUSS</th><th class="text-left">Exame</th><th class="text-left">SUS (SIGTAP, 10 dígitos)</th><th class="text-left">Procedimento SIGTAP</th><th></th></tr></thead><tbody>
            ${achados.map((i) => `<tr class="border-t border-slate-700" data-linha="${i.t}">
                <td class="py-1 pr-2 font-mono">${i.t}</td><td class="pr-2">${esc(i.n)}</td>
                <td class="pr-2"><input data-sus="${i.t}" value="${esc(i.s || '')}" maxlength="10" inputmode="numeric" class="w-28 px-1 py-0.5 rounded bg-slate-900 border border-slate-600 font-mono"></td>
                <td class="pr-2 text-slate-400">${esc(i.sn || '')}${i.man ? ' <span class="text-amber-300">(à mão)</span>' : ''}</td>
                <td><button data-salvar-sus="${i.t}" class="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white">Salvar</button></td></tr>`).join('')}
            </tbody></table>`;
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
            <div class="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-2">
                <div class="font-bold text-white">Editar o SUS de um exame</div>
                <div class="flex gap-2 text-sm">
                    <select id="ec-tipo" class="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white">
                        <option value="lab"${this.busca.tipo === 'lab' ? ' selected' : ''}>Laboratório</option>
                        <option value="imagem"${this.busca.tipo === 'imagem' ? ' selected' : ''}>Imagem</option></select>
                    <input id="ec-busca" value="${esc(this.busca.texto)}" placeholder="Buscar por nome, TUSS ou SUS" class="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white"></div>
                <div id="ec-resultados">${this.tabelaBusca()}</div>
                <div class="text-xs text-slate-500">Vazio = sem código SUS. A edição vale para todos e é mantida nas próximas importações.</div>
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
        q('#ec-busca')?.addEventListener('input', (ev) => { this.busca.texto = ev.target.value; this.atualizarBusca(); });
        this.ligarLinhas();
    }

    atualizarBusca() { this.el.querySelector('#ec-resultados').innerHTML = this.tabelaBusca(); this.ligarLinhas(); }

    ligarLinhas() {
        this.el.querySelectorAll('[data-salvar-sus]').forEach((b) => b.addEventListener('click', () => this.salvarSus(b.dataset.salvarSus)));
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
        const campo = this.el.querySelector(`[data-sus="${tuss}"]`);
        const sus = (campo?.value || '').replace(/\D/g, '');
        if (!susValido(sus)) { this.erro = 'O código SUS (SIGTAP) tem 10 dígitos, ou fica vazio.'; return this.desenhar(); }
        const itens = e.itens.map((i) => (i.t === tuss ? { ...i, s: sus, sn: sus === i.s ? i.sn : '', man: true } : i));
        try {
            const sv = await this.servicos();
            await sv.publicar(this.busca.tipo, itens, { fonte: e.meta?.fonte || 'Catálogo embutido + edição manual do SUS', versao: e.meta?.versao || 'edição manual' });
            this.erro = ''; this.mensagem = `SUS do TUSS ${tuss} salvo.`;
            const tipo = this.busca.tipo, texto = this.busca.texto;
            await this.render();
            this.busca = { tipo, texto };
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
