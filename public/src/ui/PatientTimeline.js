// src/ui/PatientTimeline.js
// Real-time patient care timeline viewer — FHIR R4 aligned
// Mounts into any container element; subscribes to care_timeline subcollection.

import { subscribeTimeline, getTimeline } from '../services/TimelineService.js';
import { FHIRExportService } from '../services/FHIRExportService.js';

// ─── Labels & icons per FHIR resource type ───────────────────────────────────
const EVENT_META = {
    status_change:    { icon: '🔄', label: 'Mudança de Status',    sector: null },
    triage:           { icon: '🩺', label: 'Triagem',              sector: 'triagem' },
    soap_note:        { icon: '📋', label: 'Nota SOAP',            sector: 'medico' },
    prescription:     { icon: '💊', label: 'Prescrição',           sector: 'medico' },
    medication_admin: { icon: '💉', label: 'Administração',        sector: 'enfermagem' },
    exam_request:     { icon: '🔬', label: 'Exame Solicitado',     sector: 'medico' },
    vital_signs:      { icon: '📊', label: 'Sinais Vitais',        sector: 'enfermagem' },
    diagnosis:        { icon: '🏷️',  label: 'Diagnóstico',         sector: 'medico' },
    observation:      { icon: '📝', label: 'Observação',           sector: null },
};

const SECTOR_LABELS = {
    triagem:    'Triagem',
    medico:     'Médico',
    enfermagem: 'Enfermagem',
    enfermaria: 'Enfermaria',
};

const VITAL_ALERTS = {
    bpSys:  { min: 90,  max: 180, unit: 'mmHg' },
    bpDia:  { min: 60,  max: 110, unit: 'mmHg' },
    hr:     { min: 50,  max: 130, unit: 'bpm'  },
    temp:   { min: 35,  max: 38.5,unit: '°C'   },
    spo2:   { min: 92,  max: 100, unit: '%'    },
    fr:     { min: 12,  max: 25,  unit: 'irpm' },
};

function _isAlert(key, val) {
    const v = VITAL_ALERTS[key];
    if (!v || val == null || val === '') return false;
    const n = parseFloat(val);
    return n < v.min || n > v.max;
}

function _ts(event) {
    if (!event.timestamp) return '—';
    const d = event.timestamp.toDate ? event.timestamp.toDate() : new Date(event.timestamp);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function _date(event) {
    if (!event.timestamp) return '';
    const d = event.timestamp.toDate ? event.timestamp.toDate() : new Date(event.timestamp);
    return d.toLocaleDateString('pt-BR');
}

function _renderPayload(eventType, payload) {
    if (!payload) return '';
    switch (eventType) {
        case 'status_change':
            return `<span class="text-gray-500 text-xs">${payload.oldStatusLabel || payload.oldStatus} → </span><strong class="text-gray-800 text-xs">${payload.newStatusLabel || payload.newStatus}</strong>${payload.reason ? `<span class="text-gray-400 text-xs"> · ${payload.reason}</span>` : ''}`;

        case 'triage': {
            const riskColor = ['', 'bg-red-500', 'bg-orange-500', 'bg-yellow-400', 'bg-green-500', 'bg-blue-500', 'bg-gray-400'][payload.priority] || 'bg-gray-400';
            const vt = payload.vitalSigns || {};
            const vitals = [
                vt.bp   && `PA: ${vt.bp}`,
                vt.hr   && `FC: ${vt.hr} bpm`,
                vt.temp && `T: ${vt.temp}°C`,
                vt.spo2 && `SpO₂: ${vt.spo2}%`,
            ].filter(Boolean).join(' · ');
            return `<span class="inline-flex items-center gap-1 text-xs font-semibold text-white px-2 py-0.5 rounded-full ${riskColor}">P${payload.priority}</span>
                    ${payload.priorityLabel ? `<span class="text-xs text-gray-600 ml-1">${payload.priorityLabel}</span>` : ''}
                    ${vitals ? `<div class="text-xs text-gray-500 mt-1">${vitals}</div>` : ''}
                    ${payload.queixaPrincipal ? `<div class="text-xs text-gray-600 mt-0.5 italic">"${payload.queixaPrincipal}"</div>` : ''}`;
        }

        case 'soap_note': {
            const lines = [
                payload.subjective && `<div><span class="font-semibold text-gray-500">S:</span> ${payload.subjective.slice(0, 120)}${payload.subjective.length > 120 ? '…' : ''}</div>`,
                payload.objective  && `<div><span class="font-semibold text-gray-500">O:</span> ${payload.objective.slice(0, 120)}${payload.objective.length > 120 ? '…' : ''}</div>`,
                payload.assessment && `<div><span class="font-semibold text-gray-500">A:</span> ${payload.assessment}</div>`,
                payload.cid10?.length && `<div class="text-xs text-blue-600">${payload.cid10.map(c => c.code || c).join(', ')}</div>`,
            ].filter(Boolean).join('');
            return `<div class="space-y-0.5 text-xs text-gray-700">${lines}</div>`;
        }

        case 'prescription': {
            const meds = (payload.medications || []).slice(0, 3).map(m =>
                `<span class="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">${m.name}${m.dose ? ' ' + m.dose : ''}</span>`
            ).join(' ');
            const more = payload.medications?.length > 3 ? `<span class="text-xs text-gray-400">+${payload.medications.length - 3}</span>` : '';
            return `<div class="flex flex-wrap gap-1 mt-1">${meds}${more}</div>`;
        }

        case 'medication_admin': {
            const ok = payload.isSuccess;
            const color = ok ? 'text-green-700' : 'text-red-600';
            const icon  = ok ? '✓' : '✗';
            return `<span class="text-xs font-semibold ${color}">${icon} ${payload.medicationName || ''} ${payload.dose || ''} ${payload.via || ''}</span>
                    ${!ok && payload.outcome ? `<span class="text-xs text-red-400 ml-1">(${payload.outcome})</span>` : ''}
                    ${payload.isSos ? '<span class="ml-1 text-xs bg-red-100 text-red-600 px-1 rounded">SOS</span>' : ''}`;
        }

        case 'exam_request':
            return `<span class="text-xs text-gray-700">${payload.examType || ''} ${payload.description ? '· ' + payload.description : ''}</span>
                    ${payload.cid10 ? `<span class="text-xs text-blue-600 ml-1">CID: ${payload.cid10}</span>` : ''}`;

        case 'vital_signs': {
            const fields = [
                { key: 'bpSys',  label: 'PAS',    val: payload.bpSys,  unit: 'mmHg' },
                { key: 'bpDia',  label: 'PAD',    val: payload.bpDia,  unit: 'mmHg' },
                { key: 'hr',     label: 'FC',     val: payload.hr,     unit: 'bpm'  },
                { key: 'temp',   label: 'Temp',   val: payload.temp,   unit: '°C'   },
                { key: 'spo2',   label: 'SpO₂',   val: payload.spo2,   unit: '%'    },
                { key: 'fr',     label: 'FR',     val: payload.fr,     unit: 'irpm' },
                { key: 'weight', label: 'Peso',   val: payload.weight, unit: 'kg'   },
                { key: 'height', label: 'Alt',    val: payload.height, unit: 'cm'   },
            ].filter(f => f.val != null && f.val !== '');
            const cells = fields.map(f => {
                const alert = _isAlert(f.key, f.val);
                return `<td class="px-2 py-1 text-xs ${alert ? 'text-red-600 font-bold' : 'text-gray-700'}">${f.val}<span class="text-gray-400 ml-0.5">${f.unit}</span>${alert ? ' ⚠️' : ''}</td>`;
            });
            return `<table class="border-collapse mt-1"><tr><th class="px-2 py-1 text-xs text-gray-400 font-normal text-left">${fields.map(f => f.label).join('</th><th class="px-2 py-1 text-xs text-gray-400 font-normal text-left">')}</th></tr><tr>${cells.join('')}</tr></table>`;
        }

        case 'observation':
            return `<p class="text-xs text-gray-600 italic">${payload.text || ''}</p>`;

        default:
            return `<pre class="text-xs text-gray-400 whitespace-pre-wrap">${JSON.stringify(payload, null, 2)}</pre>`;
    }
}

function _renderEvent(event, showDate) {
    const meta  = EVENT_META[event.eventType] || { icon: '📌', label: event.eventType };
    const time  = _ts(event);
    const date  = _date(event);
    const sectorLabel = SECTOR_LABELS[event.author?.sector || event.sector] || event.author?.sector || '';

    return `
        <div class="flex gap-3 py-3 border-b border-gray-100 last:border-0 timeline-event" data-event-type="${event.eventType}" data-sector="${event.sector || event.author?.sector || ''}">
            <div class="flex-shrink-0 w-8 h-8 flex items-center justify-center bg-white border border-gray-200 rounded-full text-base shadow-sm">${meta.icon}</div>
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-xs font-semibold text-gray-700">${meta.label}</span>
                    ${sectorLabel ? `<span class="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">${sectorLabel}</span>` : ''}
                    <span class="text-xs text-gray-400 ml-auto">${showDate ? date + ' ' : ''}${time}</span>
                </div>
                <div class="text-xs text-gray-500 mt-0.5">${event.author?.name || ''}${event.author?.role ? ' · ' + event.author.role : ''}</div>
                <div class="mt-1">${_renderPayload(event.eventType, event.payload)}</div>
            </div>
        </div>`;
}

// ─── PatientTimeline class ────────────────────────────────────────────────────

export class PatientTimeline {
    constructor() {
        this._unsubscribe = null;
        this._container   = null;
        this._instId      = null;
        this._patientId   = null;
        this._patientData = null;
        this._events      = [];
        this._activeFilter = { eventType: 'all', sector: 'all' };
    }

    /**
     * Mount the timeline into a DOM container.
     * @param {string|HTMLElement} container  CSS selector or element
     * @param {string} institutionId
     * @param {string} patientId
     * @param {Object} [patientData]  Optional patient doc snapshot for FHIR export
     * @param {boolean} [archived]    If true, does a one-shot fetch (no real-time)
     */
    async mount(container, institutionId, patientId, patientData = null, archived = false) {
        this.unmount();
        this._container   = typeof container === 'string' ? document.querySelector(container) : container;
        this._instId      = institutionId;
        this._patientId   = patientId;
        this._patientData = patientData;
        if (!this._container) return;

        this._renderShell();

        if (archived) {
            const events = await getTimeline(institutionId, patientId, true);
            this._events = events;
            this._renderList();
        } else {
            this._unsubscribe = subscribeTimeline(institutionId, patientId, events => {
                this._events = events;
                this._renderList();
            });
        }
    }

    unmount() {
        if (this._unsubscribe) { this._unsubscribe(); this._unsubscribe = null; }
        if (this._container) { this._container.innerHTML = ''; this._container = null; }
    }

    _renderShell() {
        this._container.innerHTML = `
            <div class="flex flex-col h-full bg-white">
                <div class="flex items-center gap-2 px-4 py-2 border-b border-gray-200 flex-shrink-0 flex-wrap">
                    <span class="text-sm font-semibold text-gray-700 mr-2">Linha do Tempo</span>
                    <div id="tl-filter-type" class="flex gap-1 flex-wrap">
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-blue-600 text-white font-medium" data-type="all">Todos</button>
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600" data-type="status_change">Status</button>
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600" data-type="soap_note">SOAP</button>
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600" data-type="medication_admin">Medicação</button>
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600" data-type="vital_signs">Sinais Vitais</button>
                        <button class="tl-type-btn px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600" data-type="exam_request">Exames</button>
                    </div>
                    <button id="tl-export-btn" class="ml-auto text-xs bg-white border border-gray-300 text-gray-600 px-3 py-1 rounded-lg hover:bg-gray-50 flex items-center gap-1">
                        ⬇ FHIR
                    </button>
                </div>
                <div id="tl-event-list" class="flex-1 overflow-y-auto px-4">
                    <div class="py-8 text-center text-gray-400 text-sm">Carregando…</div>
                </div>
            </div>`;

        this._container.querySelectorAll('.tl-type-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activeFilter.eventType = btn.dataset.type;
                this._container.querySelectorAll('.tl-type-btn').forEach(b => {
                    b.classList.toggle('bg-blue-600', b === btn);
                    b.classList.toggle('text-white', b === btn);
                    b.classList.toggle('font-medium', b === btn);
                    b.classList.toggle('bg-gray-100', b !== btn);
                    b.classList.toggle('text-gray-600', b !== btn);
                });
                this._renderList();
            });
        });

        this._container.querySelector('#tl-export-btn')?.addEventListener('click', () => {
            this._exportFHIR();
        });
    }

    _renderList() {
        const listEl = this._container?.querySelector('#tl-event-list');
        if (!listEl) return;

        let events = this._events;
        if (this._activeFilter.eventType !== 'all') {
            events = events.filter(e => e.eventType === this._activeFilter.eventType);
        }

        if (!events.length) {
            listEl.innerHTML = '<div class="py-8 text-center text-gray-400 text-sm">Nenhum evento registrado.</div>';
            return;
        }

        let lastDate = null;
        const html = events.map(ev => {
            const date = _date(ev);
            const showDate = date !== lastDate;
            lastDate = date;
            const dateHeader = showDate && date
                ? `<div class="py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide">${date}</div>`
                : '';
            return dateHeader + _renderEvent(ev, false);
        }).join('');

        listEl.innerHTML = html;
    }

    async _exportFHIR() {
        try {
            const events = await getTimeline(this._instId, this._patientId);
            const bundle = FHIRExportService.exportEncounterBundle(
                this._instId, this._patientId, this._patientData, events
            );
            const json = JSON.stringify(bundle, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = url;
            a.download = `fhir-bundle-${this._patientId}-${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error('[PatientTimeline] FHIR export failed:', e);
            alert('Erro ao exportar FHIR Bundle. Ver console para detalhes.');
        }
    }
}
