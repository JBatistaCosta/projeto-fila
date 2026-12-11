// src/ui/PainelClinicaView.js — HTML do painel de TV (função pura).
import { escapeHtml as esc } from '../utils/escapeHtml.js';

export function htmlPainel({ chamando, fila, totalFila, restantes }, { clinicaNome = '', hora = '' } = {}) {
    return `<header class="pn-topo"><div class="pn-marca"><span class="pn-logo" aria-hidden="true">✚</span><b>${esc(clinicaNome)}</b></div><span class="pn-hora">${esc(hora)}</span></header>
    <main class="pn-corpo">
        <section class="pn-chamando" aria-live="polite"><h2>Chamando</h2>
            ${chamando.length ? chamando.map((c) => `<div class="pn-chamada${c.recente ? ' pn-nova' : ''}"><span class="pn-nome">${esc(c.nome)}</span>${c.sala ? `<span class="pn-sala">${esc(c.sala)}</span>` : ''}</div>`).join('') : '<p class="pn-vazio">Aguarde ser chamado</p>'}
        </section>
        <section class="pn-fila"><h2>Próximos <span>${totalFila}</span></h2>
            ${fila.length ? `<ol>${fila.map((f) => `<li><span class="pn-pos">${f.pos}</span>${esc(f.nome)}${f.prioridade ? ' <i>prioridade</i>' : ''}</li>`).join('')}</ol>${restantes ? `<p class="pn-mais">+ ${restantes} aguardando</p>` : ''}` : '<p class="pn-vazio">Ninguém na fila</p>'}
        </section>
    </main>`;
}
