// src/ui/AtivosEditor.js
// Bloco "Ativos principais" do modal do medicamento: mostra regexmed.ativos (gravado pelo Sync ou à mão)
// e deixa a pessoa corrigir. Salvar marca ativos_origem = 'manual' (o Sync nunca sobrescreve);
// "Voltar ao automático" apaga o que está gravado e o próximo Sync recalcula pela regra.
// Regras de validação em utils/ativosManual.js (testadas).

import { salvarAtivosManual, voltarAtivosAutomatico } from '../services/medicationProfileService.js';
import { linhasDoCalculo, origemDoCalculo, linhasDosSais } from '../utils/calculoSolucao.js';
import { TIPOS_ATIVO, IONS_ELETROLITO, linhaVazia, linhasDoPerfil, montarAtivos, mEqPorGrama, ionsDoEletrolito } from '../utils/ativosManual.js';

const ROTULO_TIPO = { ativo: 'Ativo', eletrolito: 'Eletrólito', biologico: 'Biológico / extrato' };
const ROTULO_CONFIANCA = { alta: 'alta', media: 'média', manual: 'manual' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class AtivosEditor {
    /** @param {string} medId  @param {object} profile  documento do perfil (usa profile.regexmed) */
    constructor(medId, profile) {
        this.medId = medId;
        this.regexmed = profile?.regexmed || {};
        this.ativos = Array.isArray(this.regexmed.ativos) ? this.regexmed.ativos : [];
        this.origem = this.regexmed.ativos_origem || null;
        this.confianca = this.regexmed.ativos_confianca || null;
        this.linhas = [];
        this.editando = false;
        this.el = document.createElement('div');
        this._renderLeitura();
    }

    _atualizar(regexmed) {
        this.regexmed = { ...this.regexmed, ...regexmed };
        this.ativos = Array.isArray(this.regexmed.ativos) ? this.regexmed.ativos : [];
        this.origem = this.regexmed.ativos_origem || null;
        this.confianca = this.regexmed.ativos_confianca || null;
    }

    _selo() {
        if (!this.ativos.length) return '<span class="text-slate-500">sem ativos gravados</span>';
        const o = this.origem === 'manual' ? 'editado à mão' : 'automático';
        const c = this.confianca && this.origem !== 'manual' ? ` · confiança ${ROTULO_CONFIANCA[this.confianca] || esc(this.confianca)}` : '';
        return `<span class="text-slate-400">${o}${c}</span>`;
    }

    _renderLeitura() {
        this.editando = false;
        const itens = this.ativos.map((a) => {
            const ions = a.tipo === 'eletrolito' ? (a.ions || ionsDoEletrolito(a)) : null;
            const extra = [
                a.sal ? `sal: ${esc(a.sal)}` : '',
                a.hidratacao ? esc(a.hidratacao) : '',
                a.tipo && a.tipo !== 'ativo' ? esc(ROTULO_TIPO[a.tipo] || a.tipo) : '',
                ...(ions ? ions.map((i) => `${esc(i.simbolo)}${i.carga > 0 ? '⁺' : '⁻'} ${i.mEq_por_g} mEq/g`) : []),
            ].filter(Boolean).join(' · ');
            return `<li><strong>${esc(a.nome)}</strong>${extra ? ` <span class="text-slate-400">${extra}</span>` : ''}</li>`;
        }).join('');
        this.el.innerHTML = `
            <div class="flex items-center justify-between mb-2">
                <div>${this._selo()}</div>
                <button type="button" class="ae-editar px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600">Editar</button>
            </div>
            ${itens ? `<ul class="list-disc pl-5 space-y-0.5 text-slate-200">${itens}</ul>` : ''}
            ${this._blocoCalculo()}
            <div class="ae-msg mt-2 text-xs"></div>`;
        this.el.querySelector('.ae-editar').addEventListener('click', () => this._abrirEdicao());
    }

    /** Calorias, osmolaridade e mEq/L (regexmed.calculo, gravado pelo Sync só quando os dados da CMED são seguros). */
    _blocoCalculo() {
        const linhas = linhasDoCalculo(this.regexmed.calculo);
        const sais = linhasDosSais(this.regexmed.sais_ions);
        const lista = (ls) => `<ul class="space-y-0.5 text-slate-200">${ls.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
        const origem = origemDoCalculo(this.regexmed.calculo);
        return `${linhas.length ? `<div class="mt-3 pt-2 border-t border-slate-800">
            <div class="text-[11px] text-slate-500 mb-1">Composição calculada (teórica${origem ? `, ${esc(origem)}` : ''}; não substitui o rótulo)</div>
            ${lista(linhas)}
        </div>` : ''}${sais.length ? `<div class="mt-3 pt-2 border-t border-slate-800">
            <div class="text-[11px] text-slate-500 mb-1">Sódio/potássio do sal do fármaco (injetável; por grama da base; confira na bula)</div>
            ${lista(sais)}
        </div>` : ''}`;
    }

    _abrirEdicao() {
        this.editando = true;
        this.linhas = linhasDoPerfil(this.ativos);
        if (!this.linhas.length) this.linhas.push(linhaVazia());
        this._renderEdicao();
    }

    _campo(i, chave, valor, { ph = '', cls = '' } = {}) {
        return `<input data-i="${i}" data-k="${chave}" value="${esc(valor)}" placeholder="${esc(ph)}"
            class="ae-in bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 w-full ${cls}">`;
    }

    _renderEdicao() {
        const linhas = this.linhas.map((l, i) => {
            const eletro = l.tipo === 'eletrolito';
            const mEq = eletro ? mEqPorGrama({ valencia: Number(String(l.valencia).replace(',', '.')), massa_molar: Number(String(l.massa_molar).replace(',', '.')) }) : null;
            return `
            <div class="border border-slate-800 rounded-lg p-2 mb-2 bg-slate-900/40">
                <div class="grid grid-cols-12 gap-2 items-end">
                    <label class="col-span-12 sm:col-span-4 text-[11px] text-slate-400">Ativo ${this._campo(i, 'nome', l.nome, { ph: 'Metformina' })}</label>
                    <label class="col-span-6 sm:col-span-3 text-[11px] text-slate-400">Sal ${this._campo(i, 'sal', l.sal, { ph: 'Cloridrato' })}</label>
                    <label class="col-span-6 sm:col-span-2 text-[11px] text-slate-400">Hidratação ${this._campo(i, 'hidratacao', l.hidratacao, { ph: 'Heptaidratado' })}</label>
                    <label class="col-span-10 sm:col-span-2 text-[11px] text-slate-400">Tipo
                        <select data-i="${i}" data-k="tipo" class="ae-in bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 w-full">
                            ${TIPOS_ATIVO.map((t) => `<option value="${t}" ${l.tipo === t ? 'selected' : ''}>${ROTULO_TIPO[t]}</option>`).join('')}
                        </select>
                    </label>
                    <button type="button" data-i="${i}" class="ae-rem col-span-2 sm:col-span-1 text-slate-500 hover:text-red-400 text-lg leading-none" title="Remover esta linha">×</button>
                </div>
                ${eletro ? `
                <div class="grid grid-cols-12 gap-2 items-end mt-2">
                    <label class="col-span-4 sm:col-span-2 text-[11px] text-slate-400">Íon
                        <select data-i="${i}" data-k="ion" class="ae-in bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 w-full">
                            <option value="">—</option>
                            ${IONS_ELETROLITO.map((x) => `<option value="${x}" ${l.ion === x ? 'selected' : ''}>${x}</option>`).join('')}
                        </select>
                    </label>
                    <label class="col-span-4 sm:col-span-2 text-[11px] text-slate-400">Valência ${this._campo(i, 'valencia', l.valencia, { ph: '1' })}</label>
                    <label class="col-span-4 sm:col-span-3 text-[11px] text-slate-400">Massa molar (g/mol) ${this._campo(i, 'massa_molar', l.massa_molar, { ph: '58,44' })}</label>
                    <div class="col-span-12 sm:col-span-5 text-xs text-emerald-300">${mEq != null ? `${mEq} mEq por grama` : ''}</div>
                </div>` : ''}
            </div>`;
        }).join('');
        this.el.innerHTML = `
            <div class="text-[11px] text-slate-500 mb-2">Cada linha é um componente da composição. Ao salvar, o Sync deixa de mexer neste medicamento.</div>
            ${linhas}
            <div class="flex flex-wrap items-center gap-2 mt-2">
                <button type="button" class="ae-add px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600">+ Adicionar ativo</button>
                <button type="button" class="ae-salvar px-3 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white">Salvar</button>
                <button type="button" class="ae-cancelar px-3 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600">Cancelar</button>
                ${this.origem === 'manual' ? '<button type="button" class="ae-auto ml-auto px-2 py-1 text-xs rounded text-amber-300 hover:text-amber-200 border border-amber-700/50">Voltar ao automático</button>' : ''}
            </div>
            <div class="ae-msg mt-2 text-xs"></div>`;

        this.el.querySelectorAll('.ae-in').forEach((inp) => {
            const evento = inp.tagName === 'SELECT' ? 'change' : 'input';
            inp.addEventListener(evento, () => {
                const l = this.linhas[Number(inp.dataset.i)];
                l[inp.dataset.k] = inp.value;
                // tipo muda os campos; valência/massa atualizam o mEq: redesenha sem perder o foco nos campos de texto
                if (inp.dataset.k === 'tipo') this._renderEdicao();
                else if (inp.dataset.k === 'valencia' || inp.dataset.k === 'massa_molar') this._atualizarMEq(Number(inp.dataset.i));
            });
        });
        this.el.querySelectorAll('.ae-rem').forEach((b) => b.addEventListener('click', () => {
            this.linhas.splice(Number(b.dataset.i), 1);
            if (!this.linhas.length) this.linhas.push(linhaVazia());
            this._renderEdicao();
        }));
        this.el.querySelector('.ae-add').addEventListener('click', () => { this.linhas.push(linhaVazia()); this._renderEdicao(); });
        this.el.querySelector('.ae-cancelar').addEventListener('click', () => this._renderLeitura());
        this.el.querySelector('.ae-salvar').addEventListener('click', () => this._salvar());
        this.el.querySelector('.ae-auto')?.addEventListener('click', () => this._voltarAutomatico());
    }

    _atualizarMEq(i) {
        const l = this.linhas[i];
        const campo = this.el.querySelector(`[data-i="${i}"][data-k="massa_molar"]`);
        const alvo = campo?.closest('.grid')?.lastElementChild;
        if (!alvo) return;
        const mEq = mEqPorGrama({ valencia: Number(String(l.valencia).replace(',', '.')), massa_molar: Number(String(l.massa_molar).replace(',', '.')) });
        alvo.textContent = mEq != null ? `${mEq} mEq por grama` : '';
    }

    _msg(texto, erro = false) {
        const m = this.el.querySelector('.ae-msg');
        if (m) { m.className = `ae-msg mt-2 text-xs ${erro ? 'text-red-400' : 'text-emerald-400'}`; m.innerHTML = texto; }
    }

    async _salvar() {
        const r = montarAtivos(this.linhas);
        if (!r.ok) { this._msg(r.erros.map(esc).join('<br>'), true); return; }
        try {
            this._msg('Salvando…');
            await salvarAtivosManual(this.medId, r.ativos);
            this._atualizar({ ativos: r.ativos, ativos_origem: 'manual', ativos_confianca: 'manual' });
            this._renderLeitura();
            this._msg('✓ Salvo. O Sync não vai mais alterar estes ativos.');
        } catch (err) {
            console.error('[AtivosEditor] erro ao salvar:', err);
            this._msg(`✗ Erro: ${esc(err.message)}`, true);
        }
    }

    async _voltarAutomatico() {
        if (!window.confirm('Apagar os ativos gravados deste medicamento? O próximo Sync calcula de novo pela regra.')) return;
        try {
            this._msg('Voltando ao automático…');
            await voltarAtivosAutomatico(this.medId);
            this._atualizar({ ativos: [], ativos_origem: null, ativos_confianca: null });
            this._renderLeitura();
            this._msg('✓ Ativos apagados. Eles voltam no próximo Sync.');
        } catch (err) {
            console.error('[AtivosEditor] erro ao voltar ao automático:', err);
            this._msg(`✗ Erro: ${esc(err.message)}`, true);
        }
    }
}
