// src/services/audioService.js

export const AudioService = {
    context: null,
    
    // Inicializa ou retoma o AudioContext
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

    // Alias para manter compatibilidade com a chamada do botão
    async resume() {
        await this.init();
        this.warmUpSpeech(); // "Acorda" a voz também
    },

    // Truque para "acordar" a síntese de voz no Chrome/Edge
    warmUpSpeech() {
        if ('speechSynthesis' in window) {
            // Cria uma fala vazia para forçar o navegador a carregar o motor de voz
            const empty = new SpeechSynthesisUtterance('');
            empty.volume = 0;
            window.speechSynthesis.speak(empty);
        }
    },

    // Seu método de auto-unlock (Mantive pois é útil como backup)
    setupAutoUnlock() {
        const unlock = async () => {
            await this.resume();
            // Se o contexto estiver a rodar, removemos os listeners
            if (this.context && this.context.state === 'running') {
                ['click', 'touchstart', 'keydown'].forEach(evt => 
                    document.removeEventListener(evt, unlock)
                );
            }
        };

        ['click', 'touchstart', 'keydown'].forEach(evt => 
            document.addEventListener(evt, unlock)
        );
    },

    async playFile(url, volume = 6) {
        if (!this.context) await this.init();
        
        if (!url) return null;

        const sound = new Audio(url);
        // Garante volume entre 0 e 1 (Math.min/max protege contra valores errados)
        sound.volume = Math.min(Math.max(volume / 10, 0), 1); 
        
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
            // Cancela falas anteriores para não encavalar
            window.speechSynthesis.cancel(); 
            
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'pt-BR';
            u.volume = Math.min(Math.max(volume / 10, 0), 1);
            
            // Dica: Ajustar rate (velocidade) se necessário
            u.rate = 1.1; 
            
            window.speechSynthesis.speak(u);
        }
    }
};