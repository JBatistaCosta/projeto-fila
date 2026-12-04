// src/ui/BarraComando.js
// Barra extra de digitação rápida da posologia ("1cp vo 8/8h 7d"). Mostra os chips reconhecidos e a frase pronta ao vivo;
// Enter (ou "Aplicar") preenche a caixa de blocos. Não substitui os blocos: é um atalho. Regras de leitura em utils/comandoPosologia.js.
import { CHIP_ROTULO } from '../utils/comandoPosologia.js';
import { rotuloDose } from '../utils/comandoPosologia.js';
import { parseFases } from '../utils/fasesPosologia.js';
import { calcularInicio } from '../utils/inicioItem.js';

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
                <input type="text" data-cmd-input autocomplete="off" spellcheck="false" class="flex-1 px-2 py-1.5 rounded border border-indigo-200 text-sm font-mono" placeholder="Ex.: 1cp vo 8/8h 7d    ·    5ml vo 6/6h ?febre    ·    1cp vo 12/12h apos uc">
                <button type="button" data-cmd-aplicar class="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded text-xs disabled:opacity-40" disabled>Aplicar</button>
            </div>
            <div data-cmd-chips class="flex flex-wrap gap-1"></div>
            <div data-cmd-frase class="text-sm text-gray-800"></div>
            <div data-cmd-aviso class="text-xs text-red-600"></div>
            <div class="text-[10px] text-gray-500">Início: <b>@15/12</b>, <b>@+30d</b> (daqui a 30 dias), <b>@apos:prednisona+7d</b> (7 dias depois do fim de outro item). Ciclos: <b>1cp vo 24h ciclo:21/7x6</b> (21 dias tomando, 7 de pausa, 6 ciclos). Dias do mês: <b>1amp im dias:1,15 6m</b> (nos dias 1 e 15, por 6 meses). <b>Por peso</b>: <b>15mg/kg</b>, <b>50mg/kg/dia 8/8h</b>, <b>0,5ml/kg</b>, <b>75mg/m2</b>; <b>colher</b>: <b>1csopa</b>, <b>1ccha</b>; infusão: <b>5ml/h</b>. <b>Doses em horários diferentes no mesmo dia</b>: <b>6ui sc manhã + 14ui noite uc</b> ou <b>8ui sc almoço e jantar 30d</b> (horários: café, manhã, almoço, tarde, jantar, noite, hs, <b>às 8h</b>, <b>08:00</b>, <b>antes café</b>, <b>apos almoço</b>, <b>antes 30min jantar</b>). Doses em horários diferentes no mesmo dia: <b>6ui sc manhã + 14ui noite uc</b> ou <b>8ui sc almoço e jantar 30d</b> (horários: café, manhã, almoço, tarde, jantar, noite, hs). Várias fases (desmame): separe com <b>&gt;</b>, ex.: <b>4cp vo 24h 5d &gt; 2cp 5d &gt; 1cp 5d</b> (as fases seguintes herdam via e frequência). · dose (1cp, 5ml, 500mg, ½cp) · via (vo, iv, im, sc, top…) · 8/8h, q6h, 2x, 3x/dia, 1x/sem, sos, du · 7d, 2s, 1m, uc · apos, antes, jejum, hs, manha, noite · ?febre ou "se dor" · #observação · <b>texto livre entre chaves</b>: <b>{lembrar de jejum}</b> (observação), <b>?{dor ou febre}</b> (condição), <b>momento{após o almoço}</b> (momento)</div>
        </div>`;
    const input = host.querySelector('[data-cmd-input]');
    const chipsEl = host.querySelector('[data-cmd-chips]');
    const fraseEl = host.querySelector('[data-cmd-frase]');
    const avisoEl = host.querySelector('[data-cmd-aviso]');
    const btn = host.querySelector('[data-cmd-aplicar]');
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
