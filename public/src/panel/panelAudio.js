// src/panel/panelAudio.js
// Wrapper sobre AudioService que serializa chamados de paciente e anúncios.
// Migra a fila unificada que vivia em main.js (state.callQueue, processCallQueue,
// playCallSound, queueCallForPanel, queueAnnouncementPriority).

import { AudioService } from '../services/audioService.js';
import { buildCallDest } from './roomResolver.js';

export class PanelAudio {
    constructor(opts = {}) {
        this.bellUrl    = opts.bellUrl    || 'audio/som-header.mp3';
        this.bellVolume = opts.bellVolume ?? 6;
        this.ttsVolume  = opts.ttsVolume  ?? 10;
        this.gapMs      = opts.gapMs      ?? 1200;
        this._queue     = [];
        this._processing = false;
        this.enabled    = opts.enabled !== false;
    }

    enable()  { this.enabled = true;  }
    disable() { this.enabled = false; AudioService.cancelAll?.(); this._queue = []; }

    setVolumes({ bellVolume, ttsVolume } = {}) {
        if (typeof bellVolume === 'number') this.bellVolume = bellVolume;
        if (typeof ttsVolume  === 'number') this.ttsVolume  = ttsVolume;
    }

    /** Enfileira chamado de paciente (sino + TTS). */
    enqueueCall(patient) {
        if (!this.enabled || !patient) return;
        this._queue.push({ kind: 'call', patient });
        this._kick();
    }

    /** Enfileira anúncio com prioridade (vai para a frente da fila, sem sino). */
    enqueueAnnouncement(text, volume) {
        if (!this.enabled || !text) return;
        this._queue.unshift({ kind: 'announce', text, volume: volume ?? this.ttsVolume });
        this._kick();
    }

    _kick() {
        if (!this._processing) this._process();
    }

    async _process() {
        this._processing = true;
        while (this._queue.length > 0) {
            const item = this._queue.shift();
            if (!this.enabled) break;
            try {
                if (item.kind === 'announce') {
                    await AudioService.speak(item.text, item.volume);
                } else {
                    const p = item.patient;
                    const dest = buildCallDest(p);
                    const text = `${p.name || ''}, dirija-se para ${dest}.`;
                    await AudioService.playFile(this.bellUrl, this.bellVolume).catch(() => {});
                    await AudioService.speak(text, this.ttsVolume).catch(() => {});
                }
            } catch (e) {
                console.warn('[PanelAudio] item failed:', e);
            }
            if (this._queue.length > 0) {
                await new Promise(r => setTimeout(r, this.gapMs));
            }
        }
        this._processing = false;
    }
}
