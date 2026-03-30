export const AudioService = {
    isUnlocked: false,
    synth: window.speechSynthesis,
    voice: null,

    // ── Fila interna de TTS ──────────────────────────────────────────────────
    // Garante que anúncios sequenciais não se sobreponham.
    // Cada chamada a speak() encadeia na fila e aguarda a anterior terminar.
    _speechQueue: [],
    _isSpeaking: false,

    init() {
        this.loadVoices();
        if (this.synth && this.synth.onvoiceschanged !== undefined) {
            this.synth.onvoiceschanged = this.loadVoices.bind(this);
        }
    },

    loadVoices() {
        if (!this.synth) return;
        const voices = this.synth.getVoices();
        this.voice = voices.find(v => v.lang === 'pt-BR' && v.name.includes('Google')) ||
            voices.find(v => v.lang.includes('pt-BR')) ||
            voices.find(v => v.lang.includes('pt')) ||
            voices[0];
    },

    setupAutoUnlock() {
        const unlock = () => {
            if (this.isUnlocked) return;

            // Desbloqueia o motor de TTS (especialmente importante para iOS/Safari)
            if (this.synth) {
                const utterance = new SpeechSynthesisUtterance('');
                utterance.volume = 0;
                this.synth.speak(utterance);
            }

            // Desbloqueia o contexto de áudio (para o som do 'Ding Dong')
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                const ctx = new AudioContext();
                ctx.resume();
            }

            this.isUnlocked = true;
            document.removeEventListener('click', unlock);
            document.removeEventListener('touchstart', unlock);
        };

        document.addEventListener('click', unlock);
        document.addEventListener('touchstart', unlock);
    },

    /**
     * Enfileira um texto para fala. Se já houver um anúncio em execução,
     * aguarda na fila em vez de interrompê-lo.
     * Retorna Promise que resolve quando ESTE texto terminar de ser falado.
     *
     * @param {string} text
     * @param {number} volume  0–10 (mapeado para 0.0–1.0 internamente)
     */
    speak(text, volume = 10) {
        return new Promise((resolve) => {
            this._speechQueue.push({ text, volume, resolve });
            if (!this._isSpeaking) this._processSpeechQueue();
        });
    },

    /** Processa a fila de TTS sequencialmente. */
    _processSpeechQueue() {
        if (this._speechQueue.length === 0) {
            this._isSpeaking = false;
            return;
        }
        this._isSpeaking = true;
        const { text, volume, resolve } = this._speechQueue.shift();

        if (!this.synth) {
            resolve();
            this._processSpeechQueue();
            return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.volume = Math.min(Math.max(volume / 10, 0), 1);

        if (this.voice) {
            utterance.voice = this.voice;
        } else {
            utterance.lang = 'pt-BR';
        }

        utterance.rate = 0.95;
        utterance.pitch = 1.0;

        const next = () => { resolve(); this._processSpeechQueue(); };

        utterance.onend = next;
        utterance.onerror = (e) => {
            if (e.error !== 'interrupted') console.error('Erro no TTS:', e);
            next();
        };

        this.synth.speak(utterance);
    },

    /**
     * Cancela tudo: limpa a fila interna e interrompe qualquer fala em curso.
     * Use apenas quando necessário (ex.: logout, navegação de página).
     */
    cancelAll() {
        // Resolve todas as promises pendentes antes de limpar
        for (const item of this._speechQueue) item.resolve();
        this._speechQueue = [];
        this._isSpeaking = false;
        if (this.synth) this.synth.cancel();
    },

    playFile(url, volume = 10) {
        return new Promise((resolve) => {
            const audio = new Audio(url);
            audio.volume = Math.min(Math.max(volume / 10, 0), 1);

            audio.onended = () => resolve(audio);
            audio.onerror = () => {
                console.error(`Erro ao tocar arquivo: ${url}`);
                resolve(null);
            };

            audio.play().catch(e => {
                console.warn('Autoplay bloqueado. O usuário precisa interagir com a tela primeiro.', e);
                resolve(null);
            });
        });
    },

    playBeep(volume = 10) {
        return new Promise((resolve) => {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return resolve();
            try {
                const ctx = new AudioContext();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, ctx.currentTime);
                const vol = Math.min(Math.max(volume / 10, 0), 1);
                gain.gain.setValueAtTime(vol, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
                osc.start();
                osc.stop(ctx.currentTime + 0.1);
                osc.onended = () => resolve();
            } catch (e) { resolve(); }
        });
    },

    playBuzz(volume = 10) {
        return new Promise((resolve) => {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return resolve();
            try {
                const ctx = new AudioContext();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(150, ctx.currentTime);
                const vol = Math.min(Math.max(volume / 10, 0), 1);
                gain.gain.setValueAtTime(vol, ctx.currentTime);
                osc.frequency.setValueAtTime(150, ctx.currentTime + 0.1);
                osc.frequency.setValueAtTime(100, ctx.currentTime + 0.2);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
                osc.start();
                osc.stop(ctx.currentTime + 0.3);
                osc.onended = () => resolve();
            } catch (e) { resolve(); }
        });
    }
};
