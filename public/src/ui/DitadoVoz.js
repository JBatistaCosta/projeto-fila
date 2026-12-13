// Ditado por voz na barra de resultados. O reconhecimento roda DENTRO do navegador (Vosk, português; arquivos em /vendor/vosk/, do próprio app):
// o áudio nunca sai do computador e não é gravado, só o texto reconhecido vai para a barra. Sem IA generativa, sem serviço externo.
// O texto passa por `normalizarDitado` e pela prévia editável da barra; nada é salvo sem o médico confirmar.
import { normalizarDitado, comandoDeVoz } from '../utils/ditado.js';

const SCRIPT = '/vendor/vosk/vosk.js';
const MODELO = '/vendor/vosk/vosk-model-small-pt-0.3.tar.gz';

let modeloPronto = null;   // promessa do modelo (carrega uma vez por aba)
let sessao = null;         // { parar }

function carregarScript() {
    if (window.Vosk) return Promise.resolve();
    return new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = SCRIPT; s.onload = () => ok(); s.onerror = () => erro(new Error('Não foi possível carregar o motor de voz.'));
        document.head.appendChild(s);
    });
}
const carregarModelo = () => (modeloPronto ||= carregarScript().then(() => window.Vosk.createModel(MODELO)).catch((e) => { modeloPronto = null; throw e; }));

/** Para o microfone e o reconhecimento em andamento (se houver). */
export function pararDitado() { if (sessao) { const s = sessao; sessao = null; s.parar(); } }

export const ditadoDisponivel = () => !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext) && window.WebAssembly);

/**
 * @param {{botao:HTMLElement, barra:HTMLTextAreaElement, estado:HTMLElement, aoAplicar:()=>void, aoErro:(msg:string)=>void}} o
 */
export function ligarDitado({ botao, barra, estado, aoAplicar, aoErro }) {
    pararDitado();   // tela redesenhada: a sessão antiga apontava para elementos que já não existem
    if (!botao) return;
    if (!ditadoDisponivel()) { botao.disabled = true; botao.title = 'Este navegador não permite ditado local.'; return; }
    const msg = (t) => { estado.textContent = t; };
    const rotulo = (ativo) => { botao.textContent = ativo ? '⏹ Parar ditado' : '🎤 Ditar'; botao.classList.toggle('prim', ativo); botao.setAttribute('aria-pressed', ativo ? 'true' : 'false'); };
    rotulo(false);

    botao.addEventListener('click', async () => {
        if (sessao) { pararDitado(); rotulo(false); msg('Ditado encerrado.'); return; }
        botao.disabled = true; msg('Carregando o reconhecimento de voz (só na primeira vez, cerca de 30 MB)…');
        let modelo;
        try { modelo = await carregarModelo(); } catch (e) { console.warn('[Ditado] modelo:', e); botao.disabled = false; msg(''); aoErro('Não foi possível carregar o reconhecimento de voz.'); return; }
        let stream, ctx, no, fonte, rec;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
            const AC = window.AudioContext || window.webkitAudioContext;
            ctx = new AC();
            rec = new modelo.KaldiRecognizer(ctx.sampleRate);
            rec.on('result', (m) => {
                const bruto = m.result?.text || '';
                if (!bruto.trim()) return;
                const { texto, comando } = comandoDeVoz(normalizarDitado(bruto));
                if (comando === 'limpar') { barra.value = ''; msg('Barra limpa.'); return; }
                if (texto) barra.value = `${barra.value.trim()} ${texto}`.trim();
                msg('');
                if (comando === 'aplicar') aoAplicar();
            });
            rec.on('partialresult', (m) => { const p = m.result?.partial || ''; if (p) msg(`Ouvindo: ${normalizarDitado(p)}`); });
            no = ctx.createScriptProcessor(4096, 1, 1);
            no.onaudioprocess = (ev) => { try { rec.acceptWaveform(ev.inputBuffer); } catch (e) { console.warn('[Ditado] áudio:', e); } };
            fonte = ctx.createMediaStreamSource(stream);
            fonte.connect(no); no.connect(ctx.destination);
        } catch (e) {
            console.warn('[Ditado] microfone:', e);
            stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.();
            botao.disabled = false; msg('');
            aoErro(e?.name === 'NotAllowedError' ? 'O navegador não liberou o microfone. Libere o acesso no cadeado da barra de endereço.' : 'Não foi possível usar o microfone.');
            return;
        }
        sessao = { parar: () => { try { no.disconnect(); fonte.disconnect(); } catch { /* já solto */ } stream.getTracks().forEach((t) => t.stop()); try { rec.remove(); } catch { /* ok */ } ctx.close?.(); } };
        botao.disabled = false; rotulo(true); msg('Ouvindo… fale os resultados (ex.: "hemoglobina dez vírgula oito"). Diga "aplicar" para criar os cartões.');
    });
}
