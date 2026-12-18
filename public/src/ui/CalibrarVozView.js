// Tela "Calibrar o ditado" (etapa 3): 6 frases estratégicas; o médico lê do jeito dele, o app mede o acerto e sugere apelidos. Só texto, nada de áudio.
// O arquivo exportado alimenta o padrão do sistema depois da revisão do João. Docs: docs/ditado-melhoria-projeto.md.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { FRASES_CALIBRACAO } from '../utils/calibrarVoz.js';

/** est: { passo: -1 intro | 0..n-1 frase | n resumo, resultados:[], ouvindo:bool, marcados:Set<string>, msg:string } */
export function htmlCalibracao(est = { passo: -1, resultados: [] }) {
    const n = FRASES_CALIBRACAO.length, r = est.resultados || [];
    const abrir = est.passo >= 0 ? 'open' : '';
    let corpo;
    if (est.passo < 0) {
        corpo = `<p class="ajuda">São ${n} frases curtas (cerca de 2 minutos). Leia cada uma do jeito que você costuma falar. O app mostra o que ouviu, sugere apelidos para o que errou e gera um arquivo de texto (sem áudio) que ajuda a melhorar o ditado para todos os médicos.</p>
            <button type="button" class="btn prim" id="btn-calib-ini">🎯 Começar</button>`;
    } else if (est.passo < n) {
        const f = FRASES_CALIBRACAO[est.passo], x = r[est.passo];
        const bolas = FRASES_CALIBRACAO.map((_, i) => (i < est.passo || r[i] ? '●' : i === est.passo ? '◉' : '○')).join(' ');
        corpo = `<div class="linhas" style="justify-content:space-between;align-items:center"><b>Frase ${est.passo + 1} de ${n}: ${esc(f.titulo)}</b><span aria-label="Progresso: frase ${est.passo + 1} de ${n}" style="color:#1f6feb;letter-spacing:2px">${bolas}</span></div>
            <p class="ajuda" style="margin:2px 0">Aperte Ouvir e leia a frase abaixo do jeito que você costuma falar, sem se preocupar em pronunciar perfeito.</p>
            <div class="local" style="margin:8px 0;padding:14px;font-size:18px;line-height:1.5;border-left:4px solid #1f6feb" aria-label="Frase para ler">${esc(f.mostra)}</div>
            <div class="linhas" style="gap:8px;align-items:center"><button type="button" class="btn prim${est.ouvindo ? ' ouvindo' : ''}" id="btn-calib-ouvir" ${est.ouvindo ? 'disabled' : ''}>${est.ouvindo ? '🎤 Ouvindo… fale agora' : x ? '🎤 Repetir' : '🎤 Ouvir'}</button><button type="button" class="btn" id="btn-calib-pular" ${est.ouvindo ? 'disabled' : ''}>${x ? 'Próxima →' : 'Pular'}</button><span class="ajuda" role="status" aria-live="polite">${esc(est.msg || '')}</span></div>
            ${x ? htmlResultadoFrase(x) : ''}`;
    } else {
        const sug = est.sugestoes || [];
        const feitas = r.filter(Boolean).length;
        const tot = r.filter(Boolean).reduce((a, x) => ({ c: a.c + x.certos, t: a.t + x.total }), { c: 0, t: 0 });
        if (!feitas) {
            return `<details style="margin:6px 0" open><summary><b>🎯 Calibrar o ditado</b></summary><p class="ajuda">Você pulou todas as frases, então não há resultado.</p><button type="button" class="btn prim" id="btn-calib-reiniciar">Recomeçar</button></details>`;
        }
        corpo = `<b>Resultado: ${tot.c} de ${tot.t} exames e valores certos (${Math.round(100 * tot.c / Math.max(1, tot.t))}%)</b>
            <ul style="margin:6px 0 0 18px;padding:0">${FRASES_CALIBRACAO.map((f, i) => `<li>${esc(f.titulo)}: ${r[i] ? `${r[i].certos}/${r[i].total}` : '<span class="ajuda">pulada</span>'}</li>`).join('')}</ul>
            ${sug.length ? `<p style="margin:10px 0 4px"><b>Apelidos sugeridos</b> <span class="ajuda">(marque os que quiser guardar neste navegador)</span></p><ul style="list-style:none;margin:0;padding:0">${sug.map((s, i) => `<li><label><input type="checkbox" data-calib-sug="${i}" ${est.marcados?.has(s.fala) !== false ? 'checked' : ''}> <b>${esc(s.fala)}</b> → ${esc(s.escrito)}</label></li>`).join('')}</ul>` : '<p class="ajuda">Nenhum apelido novo a sugerir.</p>'}
            <div class="linhas" style="gap:8px;margin-top:10px">${sug.length ? '<button type="button" class="btn prim" id="btn-calib-salvar">Guardar apelidos marcados</button>' : ''}<button type="button" class="btn" id="btn-calib-baixar">⬇ Baixar arquivo de calibração</button><button type="button" class="btn" id="btn-calib-reiniciar">Recomeçar</button></div>
            <p class="ajuda">O arquivo tem só o que o microfone ouviu e as contagens de acerto: nenhum áudio, nome ou dado de paciente. Envie à equipe responsável pelo sistema para entrar na revisão do padrão de todos os médicos.</p>`;
    }
    return `<details style="margin:10px 0;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px" ${abrir}><summary><b>🎯 Calibrar o ditado</b> <span class="ajuda">(6 frases, cerca de 2 minutos)</span></summary>${corpo}</details>`;
}

function htmlResultadoFrase(x) {
    if (x.estado === 'vazio') return '<p class="ajuda" style="color:#b45309">Não ouvi nada. Chegue mais perto do microfone e tente de novo.</p>';
    return `<div style="margin-top:8px"><span class="ajuda">Ouvi:</span> <code>${esc(x.texto)}</code>
        <p style="margin:4px 0;${x.estado === 'ok' ? 'color:#15803d' : 'color:#b45309'}"><b>${x.certos} de ${x.total} certos</b>${x.valoresErrados ? ` (${x.valoresErrados} com valor errado)` : ''}</p>
        ${x.sugestoes?.length ? `<p class="ajuda">Sugestão de apelido: ${x.sugestoes.map((s) => `<b>${esc(s.fala)}</b> → ${esc(s.escrito)}`).join('; ')}</p>` : ''}</div>`;
}
