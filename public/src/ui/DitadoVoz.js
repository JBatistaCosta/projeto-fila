// Ditado por voz na barra de resultados. O reconhecimento roda DENTRO do navegador (Vosk, português; arquivos em /vendor/vosk/, do próprio app):
// o áudio nunca sai do computador e não é gravado, só o texto reconhecido vai para a barra. Sem IA generativa, sem serviço externo.
// Dois reconhecedores ouvem o mesmo áudio: um restrito ao vocabulário de exames (preciso nos termos conhecidos) e outro em português livre
// (para o que não estiver na lista); `mesclarFala` junta os dois. O texto passa por `normalizarDitado` e pela prévia editável da barra; nada é salvo sem o médico confirmar.
import { normalizarDitado, comandoDeVoz, mesclarFala, gramaticaDitado, gramaticaSiglas, gramaticaNumeros, inserirSiglas } from '../utils/ditado.js';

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

/** Medidor de volume do microfone (#res-nivel): mostra que o aparelho está ouvindo. `x` = amostras (Float32Array) ou 0 para zerar. */
function nivelMic(x) {
    const barra = document.querySelector('#res-nivel i');
    if (!barra) return;
    if (!x) { barra.style.width = '0%'; return; }
    let soma = 0; for (let i = 0; i < x.length; i += 8) soma += x[i] * x[i];
    barra.style.width = `${Math.min(100, Math.round(Math.sqrt(soma / (x.length / 8)) * 400))}%`;
}

/**
 * @param {{botao:HTMLElement, barra:HTMLTextAreaElement, estado:HTMLElement, aoAplicar:()=>void, aoErro:(msg:string)=>void}} o
 */
export function ligarDitado({ botao, barra, estado, aoAplicar, aoErro, apelidos = () => [], aoTexto = () => {}, aoLimpar = () => {} }) {
    pararDitado();   // tela redesenhada: a sessão antiga apontava para elementos que já não existem
    if (!botao) return;
    if (!ditadoDisponivel()) { botao.disabled = true; botao.title = 'Este navegador não permite ditado local.'; return; }
    const msg = (t) => { estado.textContent = t; };
    const rotulo = (ativo) => { botao.textContent = ativo ? '⏹ Parar' : '🎤 Ditar o laudo'; botao.classList.toggle('prim', ativo); botao.classList.toggle('ouvindo', ativo); if (!ativo) nivelMic(0); botao.setAttribute('aria-pressed', ativo ? 'true' : 'false'); };
    rotulo(false);

    botao.addEventListener('click', async () => {
        if (sessao) { pararDitado(); rotulo(false); msg('Ditado encerrado.'); return; }
        botao.disabled = true; msg('Carregando o reconhecimento de voz (só na primeira vez, cerca de 30 MB)…');
        let modelo;
        try { modelo = await carregarModelo(); } catch (e) { console.warn('[Ditado] modelo:', e); botao.disabled = false; msg(''); aoErro('Não foi possível carregar o reconhecimento de voz.'); return; }
        let stream, ctx, no, fonte, recG, recF, recS;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
            const AC = window.AudioContext || window.webkitAudioContext;
            ctx = new AC();
            recG = new modelo.KaldiRecognizer(ctx.sampleRate, gramaticaDitado(apelidos()));   // só o vocabulário de exames
            recF = new modelo.KaldiRecognizer(ctx.sampleRate);                      // português livre
            recS = new modelo.KaldiRecognizer(ctx.sampleRate, gramaticaSiglas());   // só nomes de letras e dígitos (siglas ditadas letra a letra)
            recG.setWords(true); recF.setWords(true); recS.setWords(true);                              // confiança de cada palavra, usada para juntar os dois
            // Os dois fecham a frase quase juntos: guarda o resultado de cada um e junta o par (se o outro não vier em 2 s, usa o que chegou).
            const filaG = [], filaF = [], filaS = [];
            let espera = null;
            const emitir = (g, f, l = []) => {
                const bruto = mesclarFala(inserirSiglas(g, l), f);
                if (!bruto.trim()) return;
                const { texto, comando } = comandoDeVoz(normalizarDitado(bruto, apelidos()));
                if (comando === 'limpar') { barra.value = ''; aoLimpar(); msg('Barra limpa.'); return; }
                if (texto) { barra.value = `${barra.value.trim()} ${texto}`.trim(); aoTexto(texto); }
                msg('');
                if (comando === 'aplicar') aoAplicar();
            };
            const juntar = () => {
                clearTimeout(espera);
                while (filaG.length && filaF.length && filaS.length) emitir(filaG.shift(), filaF.shift(), filaS.shift());
                if (filaG.length || filaF.length || filaS.length) espera = setTimeout(() => { while (filaG.length || filaF.length) emitir(filaG.shift() || [], filaF.shift() || [], filaS.shift() || []); filaS.length = 0; }, 2000);
            };
            const palavras = (m) => (m.result?.result || []).map((x) => ({ w: x.word, c: x.conf, s: x.start, e: x.end }));
            recG.on('result', (m) => { filaG.push(palavras(m)); juntar(); });
            recF.on('result', (m) => { filaF.push(palavras(m)); juntar(); });
            recS.on('result', (m) => { filaS.push(palavras(m)); juntar(); });
            recF.on('partialresult', (m) => { const p = m.result?.partial || ''; if (p) msg(`Ouvindo: ${normalizarDitado(p, apelidos())}`); });
            no = ctx.createScriptProcessor(4096, 1, 1);
            no.onaudioprocess = (ev) => { try { nivelMic(ev.inputBuffer.getChannelData(0)); recG.acceptWaveform(ev.inputBuffer); recF.acceptWaveform(ev.inputBuffer); recS.acceptWaveform(ev.inputBuffer); } catch (e) { console.warn('[Ditado] áudio:', e); } };
            fonte = ctx.createMediaStreamSource(stream);
            fonte.connect(no); no.connect(ctx.destination);
        } catch (e) {
            console.warn('[Ditado] microfone:', e);
            stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.();
            botao.disabled = false; msg('');
            aoErro(e?.name === 'NotAllowedError' ? 'O navegador não liberou o microfone. Libere o acesso no cadeado da barra de endereço.' : 'Não foi possível usar o microfone.');
            return;
        }
        sessao = { parar: () => { try { no.disconnect(); fonte.disconnect(); } catch { /* já solto */ } stream.getTracks().forEach((t) => t.stop()); try { recG.remove(); recF.remove(); recS.remove(); } catch { /* ok */ } ctx.close?.(); } };
        botao.disabled = false; rotulo(true); msg('Ouvindo… fale os resultados (ex.: "hemoglobina dez vírgula oito"). Diga "aplicar" para criar os cartões.');
    });
}

/**
 * "Ditar só o valor": um reconhecedor com gramática pequena (números, vírgula, respostas e comandos). Cada frase reconhecida vai para `aoFala(texto)`;
 * quem chama decide o que fazer (ver utils/ditadoValor.js) e pode chamar `pararDitado()`. O áudio fica no navegador e não é gravado.
 * @param {{botao:HTMLElement, estado:HTMLElement, aoFala:(texto:string)=>void, aoErro:(msg:string)=>void, aoParar?:()=>void}} o
 */
export function ligarDitadoValor({ botao, estado, aoFala, aoErro, aoParar = () => {} }) {
    if (!botao) return;
    if (!ditadoDisponivel()) { botao.disabled = true; botao.title = 'Este navegador não permite ditado local.'; return; }
    const msg = (t) => { estado.textContent = t; };
    const rotulo = (ativo) => { botao.textContent = ativo ? '⏹ Parar' : '🎤 Ditar valor por valor'; botao.classList.toggle('prim', ativo); botao.classList.toggle('ouvindo', ativo); if (!ativo) nivelMic(0); botao.setAttribute('aria-pressed', ativo ? 'true' : 'false'); };
    rotulo(false);
    botao.addEventListener('click', async () => {
        if (sessao) { pararDitado(); rotulo(false); msg('Ditado encerrado.'); aoParar(); return; }
        pararDitado();
        botao.disabled = true; msg('Carregando o reconhecimento de voz (só na primeira vez, cerca de 30 MB)…');
        let modelo;
        try { modelo = await carregarModelo(); } catch (e) { console.warn('[Ditado] modelo:', e); botao.disabled = false; msg(''); aoErro('Não foi possível carregar o reconhecimento de voz.'); return; }
        let stream, ctx, no, fonte, rec;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
            const AC = window.AudioContext || window.webkitAudioContext;
            ctx = new AC();
            rec = new modelo.KaldiRecognizer(ctx.sampleRate, gramaticaNumeros());
            rec.on('result', (m) => { const t = (m.result?.text || '').trim(); if (t && t !== '[unk]') aoFala(t); });
            rec.on('partialresult', (m) => { const p = m.result?.partial || ''; if (p) msg(`Ouvindo: ${normalizarDitado(p)}`); });
            no = ctx.createScriptProcessor(4096, 1, 1);
            no.onaudioprocess = (ev) => { try { nivelMic(ev.inputBuffer.getChannelData(0)); rec.acceptWaveform(ev.inputBuffer); } catch (e) { console.warn('[Ditado] áudio:', e); } };
            fonte = ctx.createMediaStreamSource(stream);
            fonte.connect(no); no.connect(ctx.destination);
        } catch (e) {
            console.warn('[Ditado] microfone:', e);
            stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.();
            botao.disabled = false; msg('');
            aoErro(e?.name === 'NotAllowedError' ? 'O navegador não liberou o microfone. Libere o acesso no cadeado da barra de endereço.' : 'Não foi possível usar o microfone.');
            return;
        }
        sessao = { parar: () => { try { no.disconnect(); fonte.disconnect(); } catch { /* já solto */ } stream.getTracks().forEach((t) => t.stop()); try { rec.remove(); } catch { /* ok */ } ctx.close?.(); rotulo(false); aoParar(); } };
        botao.disabled = false; rotulo(true); msg('Ouvindo… fale só o valor do exame marcado (ex.: "treze vírgula dois"). Diga "próximo", "volta", "apagar" ou "pronto".');
    });
}

/**
 * Ouve UMA frase pelo mesmo caminho do ditado (restrito + livre + letras, junta com `mesclarFala`/`inserirSiglas`) e devolve o texto BRUTO (antes dos apelidos).
 * Usado pela calibração de voz. Para sozinho depois da frase (ou em 9 s). Devolve { promessa, cancelar }; a promessa resolve com '' se nada foi ouvido.
 */
export function ouvirUmaFrase(apelidos = []) {
    let cancelar = () => {};
    const promessa = (async () => {
        if (!ditadoDisponivel()) throw new Error('Este navegador não permite ditado local.');
        pararDitado();
        const modelo = await carregarModelo();
        const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = new AC();
        const recG = new modelo.KaldiRecognizer(ctx.sampleRate, gramaticaDitado(apelidos)), recF = new modelo.KaldiRecognizer(ctx.sampleRate), recS = new modelo.KaldiRecognizer(ctx.sampleRate, gramaticaSiglas());
        [recG, recF, recS].forEach((r) => r.setWords(true));
        const palavras = (m) => (m.result?.result || []).map((x) => ({ w: x.word, c: x.conf, s: x.start, e: x.end }));
        const got = {}; let fim = null, timer = null, tudo = null;
        const no = ctx.createScriptProcessor(4096, 1, 1), fonte = ctx.createMediaStreamSource(stream);
        const encerrar = () => {
            clearTimeout(timer); clearTimeout(tudo);
            try { no.disconnect(); fonte.disconnect(); } catch { /* já solto */ }
            stream.getTracks().forEach((t) => t.stop());
            try { recG.remove(); recF.remove(); recS.remove(); } catch { /* ok */ }
            nivelMic(0); ctx.close?.();
        };
        const resultado = new Promise((ok) => {
            fim = () => { encerrar(); ok(mesclarFala(inserirSiglas(got.g || [], got.s || []), got.f || [])); };
            cancelar = () => { encerrar(); ok(''); };
            const marca = (k) => (m) => { if (got[k]) return; got[k] = palavras(m); if (got.g && got.f && got.s) fim(); else { clearTimeout(timer); timer = setTimeout(fim, 2000); } };
            recG.on('result', marca('g')); recF.on('result', marca('f')); recS.on('result', marca('s'));
            tudo = setTimeout(fim, 9000);
        });
        no.onaudioprocess = (ev) => { try { nivelMic(ev.inputBuffer.getChannelData(0)); recG.acceptWaveform(ev.inputBuffer); recF.acceptWaveform(ev.inputBuffer); recS.acceptWaveform(ev.inputBuffer); } catch (e) { console.warn('[Calibração] áudio:', e); } };
        fonte.connect(no); no.connect(ctx.destination);
        sessao = { parar: cancelar };
        return resultado;
    })();
    return { promessa, cancelar: () => cancelar() };
}
