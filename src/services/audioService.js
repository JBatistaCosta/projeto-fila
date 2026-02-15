// src/services/audioService.js

export const AudioService = {
    context: null,
    
    // Tenta iniciar o contexto. Se estiver suspenso (bloqueio do browser), tenta resumir.
    async init() {
        if (!this.context) {
            try {
                this.context = new (window.AudioContext || window.webkitAudioContext)();
            } catch(e) {
                console.error("AudioContext não suportado", e);
                return;
            }
        }
        
        if (this.context.state === 'suspended') {
            await this.context.resume();
        }
    },

    // NOVO MÉTODO: Configura o listener para destravar o áudio no primeiro clique
    setupAutoUnlock() {
        const unlock = async () => {
            await this.init();
            // Se o contexto estiver a rodar, removemos os listeners para não gastar memória
            if (this.context && this.context.state === 'running') {
                document.removeEventListener('click', unlock);
                document.removeEventListener('touchstart', unlock);
                document.removeEventListener('keydown', unlock);
            }
        };

        document.addEventListener('click', unlock);
        document.addEventListener('touchstart', unlock);
        document.addEventListener('keydown', unlock);
    },

    async playFile(url, volume = 6) {
        // Garante que tentamos inicializar antes de tocar
        if (!this.context) await this.init(); 
        
        if (!this.context) return null;

        const sound = new Audio(url);
        sound.volume = volume / 10;
        try {
            await sound.play();
            return sound;
        } catch (err) {
            console.warn("Autoplay bloqueado ou erro de áudio:", err);
            return null;
        }
    },

    speak(text, volume = 10) {
        if (!text || text.trim() === '') return;
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel(); // Para a fala anterior
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'pt-BR';
            u.volume = volume / 10;
            window.speechSynthesis.speak(u);
        }
    }
};