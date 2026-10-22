/**
 * ImportReceitaDialog.js
 * Janela "Importar receita": o médico cola o texto de outro sistema (PEC...), vê o que foi entendido,
 * corrige posologia e total, vincula cada medicação ao catálogo e só então importa.
 * Nada entra na receita em silêncio: o que não foi reconhecido aparece como aviso.
 */
import { interpretarReceitas, itemParaApp } from '../utils/importReceita.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';

export class ImportReceitaDialog {
    /**
     * @param {Object} opts
     * @param {(itens: Object[]) => void} opts.onImport  recebe os itens no formato da receita do app
     * @param {(item: Object) => Promise<Array<{label: string, auto?: boolean, vinculo: Object}>>} [opts.buscarCatalogo]
     *        candidatos do catálogo para uma medicação lida (opcional; sem ele, tudo entra como texto livre)
     */
    constructor({ onImport, buscarCatalogo = null }) {
        this._onImport = onImport;
        this._buscar = buscarCatalogo;
        this._el = null;
        this._res = null;
        this._rows = [];    // [{ it, candidatos, escolhido, incluir }]
    }

    open() {
        if (this._el) return;
        this._el = document.createElement('div');
        this._el.className = 'fixed inset-0 flex items-center justify-center bg-black/60 p-4';
        this._el.style.zIndex = '1050';
        this._el.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col text-gray-800">
                <div class="flex items-center justify-between px-5 py-3 border-b">
                    <h3 class="text-base font-bold">Importar receita de outro sistema</h3>
                    <button type="button" data-fechar class="text-gray-400 hover:text-gray-700 text-2xl leading-none" aria-label="Fechar">&times;</button>
                </div>
                <div class="p-5 overflow-y-auto flex-1 space-y-3">
                    <div id="imp-colar">
                        <label class="block text-xs font-semibold mb-1">Cole aqui o texto da receita (PEC ou Memed)</label>
                        <textarea id="imp-texto" rows="9" class="w-full border rounded p-2 text-sm font-mono" placeholder="Receita 1&#10;Losartana Potássica 50 mg&#10;1 comprimido, a cada 12 horas | Oral | Comprimido&#10;Período: 22/10/2026 - Indeterminado&#10;…"></textarea>
                        <button type="button" id="imp-interpretar" class="mt-2 px-4 py-2 bg-blue-700 text-white font-bold rounded hover:bg-blue-800 text-sm">Interpretar</button>
                    </div>
                    <div id="imp-resultado" class="hidden"></div>
                </div>
                <div class="flex justify-end gap-3 px-5 py-3 border-t bg-gray-50 rounded-b-xl">
                    <button type="button" data-fechar class="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded font-medium text-sm">Cancelar</button>
                    <button type="button" id="imp-confirmar" class="hidden px-5 py-2 bg-green-600 text-white font-bold rounded hover:bg-green-700 text-sm"></button>
                </div>
            </div>`;
        document.body.appendChild(this._el);
        this._el.querySelectorAll('[data-fechar]').forEach((b) => { b.onclick = () => this.close(); });
        this._el.onclick = (e) => { if (e.target === this._el) this.close(); };
        this._el.querySelector('#imp-interpretar').onclick = () => this._interpretar();
        this._el.querySelector('#imp-confirmar').onclick = () => this._importar();
        this._el.querySelector('#imp-texto').focus();
    }

    close() {
        this._el?.remove();
        this._el = null;
    }

    async _interpretar() {
        const texto = this._el.querySelector('#imp-texto').value;
        this._res = interpretarReceitas(texto);
        this._rows = [];
        const box = this._el.querySelector('#imp-resultado');
        box.classList.remove('hidden');

        if (!this._res.formato) {
            box.innerHTML = this._avisosHtml(this._res.avisos, 'red');
            this._el.querySelector('#imp-confirmar').classList.add('hidden');
            return;
        }
        this._res.receitas.forEach((rc, ri) => rc.itens.forEach((it) => {
            this._rows.push({ it, receita: ri, candidatos: [], escolhido: -1, incluir: ri === 0 });
        }));
        this._render();
        // vínculo com o catálogo: busca em segundo plano, linha por linha
        if (this._buscar) {
            await Promise.all(this._rows.map(async (r) => {
                try {
                    r.candidatos = await this._buscar(r.it) || [];
                    r.escolhido = r.candidatos.findIndex((c) => c.auto);
                } catch (err) { console.warn('[Importar] catálogo indisponível:', err.message); }
            }));
            if (this._el) this._render();
        }
    }

    _avisosHtml(avisos = [], cor = 'amber') {
        if (!avisos.length) return '';
        return `<ul class="text-xs text-${cor}-800 bg-${cor}-50 border border-${cor}-200 rounded p-2 space-y-0.5">${avisos.map((a) => `<li>⚠ ${esc(a)}</li>`).join('')}</ul>`;
    }

    _render() {
        const box = this._el.querySelector('#imp-resultado');
        const res = this._res;
        const html = [`<p class="text-xs text-gray-500">Formato reconhecido: <strong>${esc(res.formatoNome)}</strong>. Confira cada medicação; marque só as que quer importar.</p>`,
            res.paciente ? `<p class="text-xs text-gray-500">Paciente no texto de origem: <strong>${esc(res.paciente)}</strong> (não é importado; preencha o paciente na receita).</p>` : '',
            this._avisosHtml(res.avisos)];
        res.receitas.forEach((rc, ri) => {
            html.push(`<div class="border rounded"><div class="bg-gray-100 px-3 py-1.5 text-sm font-bold">${esc(rc.titulo)} <span class="font-normal text-gray-500">(${rc.itens.length} medicações)</span></div>`);
            this._rows.forEach((r, idx) => {
                if (r.receita !== ri) return;
                const it = r.it;
                const cands = r.candidatos.length
                    ? `<select data-cat="${idx}" class="w-full border rounded px-2 py-1 text-xs mt-1">
                         <option value="-1" ${r.escolhido < 0 ? 'selected' : ''}>Não vincular (texto livre)</option>
                         ${r.candidatos.map((c, i) => `<option value="${i}" ${r.escolhido === i ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
                       </select>`
                    : `<div class="text-[11px] text-gray-400 mt-1">${this._buscar ? 'Sem correspondência no catálogo: entra como texto livre.' : ''}</div>`;
                html.push(`
                    <div class="p-3 border-t text-sm">
                        <label class="flex items-start gap-2">
                            <input type="checkbox" data-inc="${idx}" class="mt-1" ${r.incluir ? 'checked' : ''}>
                            <span class="font-semibold">${esc(it.nome)} ${esc(it.concentracao)}
                                ${it.forma ? `<span class="font-normal text-gray-500 text-xs">${esc(it.forma)}${it.embalagem ? ` (${esc(it.embalagem)})` : ''}</span>` : ''}
                                ${it.uso_continuo ? '<span class="text-[10px] bg-blue-100 text-blue-700 px-1 rounded ml-1">uso contínuo</span>' : ''}
                                ${it.tipoDeclarado ? `<span class="text-[10px] bg-yellow-100 text-yellow-800 px-1 rounded ml-1">${esc(it.tipoDeclarado)}</span>` : ''}</span>
                        </label>
                        <div class="ml-6 mt-1 space-y-1">
                            ${cands}
                            <textarea data-uso="${idx}" rows="2" class="w-full border rounded px-2 py-1 text-xs">${esc(it.usage)}</textarea>
                            <div class="flex items-center gap-2 text-xs"><span class="text-gray-500">Total:</span>
                                <input data-tot="${idx}" value="${esc(it.total)}" class="border rounded px-2 py-1 w-40" placeholder="ex.: 30 comprimidos">
                                ${it.totalMemoria ? `<span class="text-gray-400">(${esc(it.totalMemoria)})</span>` : ''}</div>
                            ${this._avisosHtml(it.avisos)}
                        </div>
                    </div>`);
            });
            html.push('</div>');
        });
        box.innerHTML = html.join('');

        box.querySelectorAll('[data-inc]').forEach((el) => { el.onchange = () => { this._rows[+el.dataset.inc].incluir = el.checked; this._contar(); }; });
        box.querySelectorAll('[data-uso]').forEach((el) => { el.oninput = () => { this._rows[+el.dataset.uso].it.usage = el.value; }; });
        box.querySelectorAll('[data-tot]').forEach((el) => { el.oninput = () => { this._rows[+el.dataset.tot].it.total = el.value; }; });
        box.querySelectorAll('[data-cat]').forEach((el) => { el.onchange = () => { this._rows[+el.dataset.cat].escolhido = +el.value; }; });
        this._contar();
    }

    _contar() {
        const n = this._rows.filter((r) => r.incluir).length;
        const btn = this._el.querySelector('#imp-confirmar');
        btn.classList.toggle('hidden', n === 0);
        btn.textContent = `Importar ${n} ${n === 1 ? 'medicação' : 'medicações'}`;
    }

    _importar() {
        const itens = this._rows.filter((r) => r.incluir).map((r) => {
            const vinculo = r.escolhido >= 0 ? r.candidatos[r.escolhido]?.vinculo : null;
            return itemParaApp(r.it, vinculo || null);
        });
        if (!itens.length) return;
        this._onImport(itens);
        this.close();
    }
}
