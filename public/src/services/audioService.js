// public/src/services/audioService.js
import { Toast } from '../ui/toast.js';

export const AudioService = {
    context: null,
    audioBuffers: new Map(),

    /**
     * Inicializa o AudioContext apenas após um gesto do utilizador.
     * Isto evita o erro de bloqueio de autoplay dos navegadores.
     */
    init() {
        if (this.context) return;
        
        try {
            this.context = new (window.AudioContext || window.webkitAudioContext)();
            console.log("AudioContext inicializado com sucesso.");
        } catch (e) {
            console.error("Erro ao criar AudioContext:", e);
            Toast.error("Erro ao inicializar sistema de áudio.");
        }
    },

    /**
     * Configura o desbloqueio automático do áudio no primeiro clique ou toque na página.
     */
    setupAutoUnlock() {
        const unlock = () => {
            this.init();
            if (this.context?.state === 'suspended') {
                this.context.resume();
            }
            // Remove os listeners após o primeiro desbloqueio de sucesso
            window.removeEventListener('click', unlock);
            window.removeEventListener('touchstart', unlock);
        };

        window.addEventListener('click', unlock);
        window.addEventListener('touchstart', unlock);
    },

    /**
     * Reproduz um ficheiro de áudio local (ex: som de campainha).
     */
    async playFile(path, volume = 1) {
        this.init(); // Garante que o contexto existe
        
        try {
            let buffer = this.audioBuffers.get(path);
            
            if (!buffer) {
                const response = await fetch(path);
                const arrayBuffer = await response.arrayBuffer();
                buffer = await this.context.decodeAudioData(arrayBuffer);
                this.audioBuffers.set(path, buffer);
            }

            const source = this.context.createBufferSource();
            const gainNode = this.context.createGain();
            
            source.buffer = buffer;
            gainNode.gain.value = volume / 10; // Normaliza escala 0-10 para 0-1
            
            source.connect(gainNode);
            gainNode.connect(this.context.destination);
            
            source.start(0);
            return source;
        } catch (e) {
            console.error("Erro ao reproduzir ficheiro de áudio:", e);
            return null;
        }
    },

    /**
     * Sintetiza voz a partir de texto utilizando a Web Speech API.
     * Integrado com o volume das configurações.
     */
    speak(text, volume = 10) {
        if (!text) return;

        // Cancela falas anteriores para não encavalar
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'pt-BR';
        utterance.volume = volume / 10;
        utterance.rate = 1.0;

        window.speechSynthesis.speak(utterance);
    }
};