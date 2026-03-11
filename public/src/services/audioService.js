export const AudioService = {
    isUnlocked: false,
    synth: window.speechSynthesis,
    voice: null,

    init() {
        this.loadVoices();
        // Alguns navegadores carregam as vozes de forma assíncrona
        if (this.synth && this.synth.onvoiceschanged !== undefined) {
            this.synth.onvoiceschanged = this.loadVoices.bind(this);
        }
    },

    loadVoices() {
        if (!this.synth) return;
        const voices = this.synth.getVoices();

        // Tenta encontrar uma voz do Google (melhor qualidade) ou a padrão pt-BR
        this.voice = voices.find(v => v.lang === 'pt-BR' && v.name.includes('Google')) ||
            voices.find(v => v.lang.includes('pt-BR')) ||
            voices.find(v => v.lang.includes('pt')) ||
            voices[0];
    },

    setupAutoUnlock() {
        const unlock = () => {
            if (this.isUnlocked) return;

            // Desbloqueia o motor de TTS (Especialmente importante para iOS/Safari)
            if (this.synth) {
                const utterance = new SpeechSynthesisUtterance('');
                utterance.volume = 0;
                this.synth.speak(utterance);
            }

            // Desbloqueia o contexto de áudio normal (para o som do 'Ding Dong')
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                const ctx = new AudioContext();
                ctx.resume();
            }

            this.isUnlocked = true;
            document.removeEventListener('click', unlock);
            document.removeEventListener('touchstart', unlock);
        };

        // Escuta o primeiro toque na tela para desbloquear o áudio
        document.addEventListener('click', unlock);
        document.addEventListener('touchstart', unlock);
    },

    speak(text, volume = 10) {
        return new Promise((resolve) => {
            if (!this.synth) {
                console.error("Web Speech API não suportada neste navegador.");
                return resolve();
            }

            // Cancela qualquer fala anterior para evitar sobreposição (efeito robô/eco)
            this.synth.cancel();

            const utterance = new SpeechSynthesisUtterance(text);

            // O volume no seu UI vai de 0 a 10. A API nativa usa de 0.0 a 1.0
            utterance.volume = Math.min(Math.max(volume / 10, 0), 1);

            if (this.voice) {
                utterance.voice = this.voice;
            } else {
                utterance.lang = 'pt-BR'; // Fallback seguro
            }

            // Velocidade e tom (ajuste fino para soar mais natural)
            utterance.rate = 0.95;
            utterance.pitch = 1.0;

            utterance.onend = () => resolve();
            utterance.onerror = (e) => {
                console.error('Erro no TTS nativo:', e);
                resolve(); // Resolve de qualquer forma para não travar a fila
            };

            this.synth.speak(utterance);
        });
    },

    playFile(url, volume = 10) {
        return new Promise((resolve) => {
            const audio = new Audio(url);
            // Normaliza o volume (0.0 a 1.0)
            audio.volume = Math.min(Math.max(volume / 10, 0), 1);

            audio.onended = () => resolve(audio);
            audio.onerror = () => {
                console.error(`Erro ao tocar arquivo: ${url}`);
                resolve(null);
            };

            audio.play().catch(e => {
                console.warn("Autoplay bloqueado pelo navegador. O usuário precisa interagir com a tela primeiro.", e);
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
                osc.frequency.setValueAtTime(880, ctx.currentTime); // Nota aguda (A5)

                const vol = Math.min(Math.max(volume / 10, 0), 1);
                gain.gain.setValueAtTime(vol, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);

                osc.start();
                osc.stop(ctx.currentTime + 0.1);
                osc.onended = () => resolve();
            } catch (e) {
                resolve();
            }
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

                osc.type = 'sawtooth'; // Som ríspido e grave
                osc.frequency.setValueAtTime(150, ctx.currentTime);

                const vol = Math.min(Math.max(volume / 10, 0), 1);
                gain.gain.setValueAtTime(vol, ctx.currentTime);

                // Padrão do buzz (vibração dupla/decrescente)
                osc.frequency.setValueAtTime(150, ctx.currentTime + 0.1);
                osc.frequency.setValueAtTime(100, ctx.currentTime + 0.2);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

                osc.start();
                osc.stop(ctx.currentTime + 0.3);
                osc.onended = () => resolve();
            } catch (e) {
                resolve();
            }
        });
    }
};