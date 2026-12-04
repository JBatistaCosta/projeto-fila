// src/ui/BarraComando.js
// Barra extra de digitação rápida da posologia ("1cp vo 8/8h 7d"). Mostra os chips reconhecidos e a frase pronta ao vivo;
// Enter (ou "Aplicar") preenche a caixa de blocos. Não substitui os blocos: é um atalho. Regras de leitura em utils/comandoPosologia.js.
import { CHIP_ROTULO } from '../utils/comandoPosologia.js';
import { rotuloDose } from '../utils/comandoPosologia.js';
import { parseFases } from '../utils/fasesPosologia.js';
import { calcularInicio } from '../utils/inicioItem.js';
import { abrirManualBarra } from './ManualBarraComando.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COR = { pausa: '#fee2e2', dose: '#dbeafe', via: '#ccfbf1', frequencia: '#fef3c7', duracao: '#ede9fe', momento: '#ffedd5', condicao: '#fce7f3', obs: '#e5e7eb' };

/**
 * @param {HTMLElement} root contém `#cmd-host`
 * @param {{ aplicar: (r: { fases: object[], frase: string, total: object|null, inicio: object|null }) => (void|Promise<void>), getContexto?: () => { hoje: Date, itens: object[] } }} opcoes
 *   `inicio` = { parsed, iso, texto } quando a linha tem @início (a frase já vem com a frase do início no fim).
 */
export function bindBarraComando(root, { aplicar, getContexto = () => ({ hoje: new Date(), itens: [] }) }) {
    const host = root.querySelector('#cmd-host');
    if (!host) return { setReadOnly() {}, setTexto() {} };
    host.innerHTML = `
        <div class="border border-indigo-200 rounded bg-indigo-50/40 p-2 space-y-1.5" data-cmd-wrap>
            <div class="flex items-center gap-2">
                <span class="text-[11px] font-bold text-indigo-700 whitespace-nowrap">Digitação rápida</span>
                <button type="button" data-cmd-ajuda class="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white font-bold" style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1;padding:0" title="Manual dos códigos" aria-label="Manual dos códigos">?</button>
                <input type="text" data-cmd-input autocomplete="off" spellcheck="false" class="flex-1 px-2 py-1.5 rounded border border-indigo-200 text-sm font-mono" placeholder="Ex.: 1cp vo 8/8h 7d    ·    5ml vo 6/6h ?febre    ·    1cp vo 12/12h apos uc">
                <button type="button" data-cmd-aplicar class="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded text-xs disabled:opacity-40" disabled>Aplicar</button>
            </div>
            <div data-cmd-chips class="flex flex-wrap gap-1"></div>
            <div data-cmd-frase class="text-sm text-gray-800"></div>
            <div data-cmd-aviso class="text-xs text-red-600"></div>
            <div class="text-[10px] text-gray-500">Dose + via + frequência + duração, ex.: <b>1cp vo 8/8h 7d</b>. Clique no <b>?</b> para ver todos os códigos (peso, colheres, fases, ciclos, horários, chaves { }).</div>
        </div>`;
    const input = host.querySelector('[data-cmd-input]');
    const chipsEl = host.querySelector('[data-cmd-chips]');
    const fraseEl = host.querySelector('[data-cmd-frase]');
    const avisoEl = host.querySelector('[data-cmd-aviso]');
    const btn = host.querySelector('[data-cmd-aplicar]');
    host.querySelector('[data-cmd-ajuda]').addEventListener('click', abrirManualBarra);
    let atual = null;

    function atualizar() {
        const r = parseFases(input.value);
        atual = r;
        r.inicioCalc = r.inicio && !r.inicio.erro ? calcularInicio(r.inicio, getContexto()) : null;
        const multi = r.fases.length > 1;
        chipsEl.innerHTML = r.fases.map((f, i) => (multi ? `<span class="w-full text-[10px] font-bold text-indigo-700">Fase ${i + 1}</span>` : '') + f.chips.map((c) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold text-gray-800" style="background:${COR[c.tipo]}" title="${esc(CHIP_ROTULO[c.tipo])}">${esc(CHIP_ROTULO[c.tipo])}: ${esc(c.texto)}</span>`).join('')).join('')
            + (r.ciclo ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold text-gray-800" style="background:#fde68a" title="Ciclo">Ciclo: ${r.ciclo.com} com / ${r.ciclo.sem} sem × ${r.ciclo.vezes}</span>` : '') + (r.diasMes ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold text-gray-800" style="background:#fde68a" title="Dias do mês">Dias do mês: ${r.diasMes.dias.join(', ')}</span>` : '')
            + (r.inicio && !r.inicio.erro ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold text-gray-800" style="background:#d1fae5" title="Início">Início: ${esc(r.inicioCalc?.iso ? r.inicioCalc.iso.split('-').reverse().join('/') : '?')}</span>` : '')
            + r.desconhecidos.map((d) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700" title="Não entendi">? ${esc(d)}</span>`).join('');
        const rotulo = rotuloDose(r.posologias?.[0]?.dose);
        const fraseCompleta = r.frase ? [rotulo ? r.frase.replace(/\$\{[^}]*\}/, `${rotulo} (calculado com o peso/superfície do paciente)`) : r.frase, r.inicioCalc?.texto].filter(Boolean).join(' ') : '';
        fraseEl.textContent = fraseCompleta ? `→ ${fraseCompleta}` : '';
        const problemas = [...(r.desconhecidos.length ? [`Não entendi: ${r.desconhecidos.join(', ')}.`] : []), ...(input.value.trim() ? r.erros : []), ...(r.inicioCalc?.erro ? [r.inicioCalc.erro] : [])];
        avisoEl.textContent = problemas.join(' ');
        btn.disabled = !(r.posologias.length && r.frase && !r.desconhecidos.length && !r.erros.length && !r.inicioCalc?.erro);
    }

    async function aplicarAgora() {
        if (btn.disabled || !atual?.posologias.length) return;
        const ini = atual.inicioCalc?.iso ? { parsed: atual.inicio, iso: atual.inicioCalc.iso, texto: atual.inicioCalc.texto } : null;
        await aplicar({ fases: atual.posologias, frase: [atual.frase, ini?.texto].filter(Boolean).join(' '), total: atual.total, inicio: ini, ciclo: atual.ciclo, diasMes: atual.diasMes, horarios: atual.horarios || null });
        input.value = '';
        atualizar();
    }

    input.addEventListener('input', atualizar);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarAgora(); } });
    btn.addEventListener('click', aplicarAgora);
    return { setTexto(t) { input.value = t; atualizar(); input.focus(); host.scrollIntoView?.({ block: 'nearest' }); }, setReadOnly(on) { input.disabled = !!on; if (on) btn.disabled = true; host.style.display = on ? 'none' : ''; } };
}
