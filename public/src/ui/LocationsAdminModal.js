// src/ui/LocationsAdminModal.js
// Modal de gestão da estrutura de ambientes / grafo de lotação.
// CRUD completo sobre hospital_locations, sempre vinculando institution_id ao
// estabelecimento ativo — corrige possíveis inconsistências de dados antigos.

import {
    collection, getDocs, addDoc, updateDoc, deleteDoc,
    doc, query, where, orderBy, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { db, state } from '../core/firebaseConfig.js';
import { Toast } from './toast.js';

// ── Tipos de localização ────────────────────────────────────────────────────
const LOCATION_TYPES = [
    { code: 'CONSULTATION',     name: 'Consultório Médico',              is_attendance: true,  is_bed: false, has_stock: false },
    { code: 'EMERGENCY',        name: 'Pronto Socorro / Urgência',       is_attendance: true,  is_bed: false, has_stock: false },
    { code: 'TRIAGE',           name: 'Sala de Triagem / Acolhimento',   is_attendance: false, is_bed: false, has_stock: false },
    { code: 'MEDICATION_ROOM',  name: 'Sala de Medicação',               is_attendance: false, is_bed: false, has_stock: false },
    { code: 'PROCEDURE_ROOM',   name: 'Sala de Procedimentos',           is_attendance: false, is_bed: false, has_stock: false },
    { code: 'NURSING_STATION',  name: 'Posto de Enfermagem',             is_attendance: false, is_bed: false, has_stock: false },
    { code: 'ICU',              name: 'UTI / Terapia Intensiva',         is_attendance: false, is_bed: true,  has_stock: false },
    { code: 'INPATIENT',        name: 'Leito de Internação',             is_attendance: false, is_bed: true,  has_stock: false },
    { code: 'PHARMACY',         name: 'Farmácia / Dispensação',          is_attendance: false, is_bed: false, has_stock: true  },
    { code: 'RADIOLOGY',        name: 'Radiologia / Imagem',             is_attendance: false, is_bed: false, has_stock: false },
    { code: 'LAB',              name: 'Laboratório',                     is_attendance: false, is_bed: false, has_stock: false },
    { code: 'OR_ROOM',          name: 'Sala de Cirurgia / Centro Cirúrgico', is_attendance: false, is_bed: false, has_stock: false },
    { code: 'RECEPTION',        name: 'Recepção / Acolhimento',          is_attendance: false, is_bed: false, has_stock: false },
    { code: 'ADMINISTRATIVE',   name: 'Setor Administrativo',            is_attendance: false, is_bed: false, has_stock: false },
    { code: 'OTHER',            name: 'Outro',                           is_attendance: false, is_bed: false, has_stock: false },
];

export class LocationsAdminModal {
    constructor() {
        this.container   = null;
        this._locations  = [];
        this._roles      = [];       // [{id, name, acronym}] carregados de app_roles
        this._editingId  = null;
        this._searchTerm = '';
        this._collapsed  = null;     // null = não inicializado; Set<id> após primeiro render
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Public API
    // ─────────────────────────────────────────────────────────────────────────

    async open() {
        if (this.container) this.close();
        this._render();
        this._bindEvents();
        // Carrega locais e cargos em paralelo
        await Promise.all([this._load(), this._loadRoles()]);
        this._renderList();
        this._showEmpty();
        // Expose for list item onclick
        window._locAdminModal = this;
    }

    close() {
        this.container?.remove();
        this.container = null;
        this._collapsed = null;
        if (window._locAdminModal === this) delete window._locAdminModal;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Firestore
    // ─────────────────────────────────────────────────────────────────────────

    async _load() {
        const estId = state.establishmentId;
        if (!estId) return;
        const snap = await getDocs(query(
            collection(db, 'hospital_locations'),
            where('institution_id', '==', estId),
            orderBy('position')
        )).catch(e => { console.warn('[LocationsAdmin]', e); return { docs: [] }; });
        this._locations = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }

    async _loadRoles() {
        const snap = await getDocs(collection(db, 'app_roles'))
            .catch(() => ({ docs: [] }));
        this._roles = snap.docs
            .map(d => ({ id: d.id, name: d.data().name || d.id, acronym: d.data().acronym || '' }))
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Render shell
    // ─────────────────────────────────────────────────────────────────────────

    _render() {
        this.container = document.createElement('div');
        this.container.id = 'locations-admin-overlay';
        this.container.className = 'fixed inset-0 flex items-center justify-center bg-black/50 p-4';
        this.container.style.zIndex = '1040';

        const instName = state.config?.nomeInstituicao
            || state.currentEnvironment?.institutionName
            || 'Instituição';

        this.container.innerHTML = `
        <div class="bg-white text-gray-900 rounded-2xl shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden">

            <!-- HEADER -->
            <div class="flex items-center justify-between px-6 py-4 border-b bg-gradient-to-r from-emerald-600 to-emerald-700 rounded-t-2xl flex-shrink-0">
                <div class="flex items-center gap-3">
                    <svg class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                    </svg>
                    <div>
                        <h2 class="text-lg font-bold text-white">Estrutura de Ambientes</h2>
                        <p class="text-emerald-200 text-xs">${instName} · Grafo de Lotação</p>
                    </div>
                </div>
                <button id="loc-admin-close" class="text-white/70 hover:text-white transition p-1 rounded-lg hover:bg-white/10">
                    <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            </div>

            <!-- BODY -->
            <div class="flex flex-1 overflow-hidden min-h-0">

                <!-- LEFT: Lista de ambientes -->
                <div class="w-72 flex-shrink-0 border-r flex flex-col bg-gray-50 min-h-0">
                    <div class="px-3 pt-3 pb-2 border-b bg-white space-y-2 flex-shrink-0">
                        <input id="loc-search" type="text" placeholder="Filtrar ambientes..."
                            class="w-full text-sm text-gray-900 bg-white px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400">
                        <button id="loc-new-btn"
                            class="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition flex items-center justify-center gap-1.5">
                            <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
                            </svg>
                            Novo Ambiente
                        </button>
                    </div>
                    <div id="loc-list" class="flex-1 overflow-y-auto p-2 space-y-1 min-h-0">
                        <div class="text-center text-gray-400 text-sm py-8">Carregando...</div>
                    </div>
                    <div class="px-3 py-2 border-t bg-white text-[10px] text-gray-400 space-y-0.5 flex-shrink-0">
                        <div class="font-semibold text-gray-500 mb-1">Legenda</div>
                        <div>🏥 aparece no login (lotação)</div>
                        <div>🛏 leito de internação</div>
                        <div>💊 estoque de farmácia</div>
                    </div>
                </div>

                <!-- RIGHT: Formulário de edição -->
                <div class="flex-1 flex flex-col overflow-y-auto min-h-0">

                    <!-- Estado vazio -->
                    <div id="loc-empty-state" class="flex-1 flex flex-col items-center justify-center text-gray-400 py-16 px-8 text-center">
                        <svg class="h-14 w-14 mb-3 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
                                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                        </svg>
                        <p class="font-semibold text-gray-500">Selecione um ambiente ou crie um novo</p>
                        <p class="text-sm mt-1 text-gray-400">Ambientes marcados como <strong>🏥 Aparece no login</strong> são listados na etapa de seleção de lotação ao entrar no sistema.</p>
                    </div>

                    <!-- Formulário -->
                    <div id="loc-form" class="hidden p-6 space-y-5">

                        <!-- Nome + Tipo -->
                        <div class="flex gap-3 flex-wrap">
                            <div class="flex-1 min-w-[200px]">
                                <label class="block text-xs font-bold text-gray-900 mb-1">Nome do Ambiente <span class="text-red-500">*</span></label>
                                <input id="loc-name" type="text" placeholder="Ex: Consultório Médico 1"
                                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:ring-2 focus:ring-emerald-400 focus:outline-none">
                            </div>
                            <div class="w-56">
                                <label class="block text-xs font-bold text-gray-900 mb-1">Tipo de Ambiente</label>
                                <select id="loc-type"
                                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none bg-white">
                                    ${LOCATION_TYPES.map(t => `<option value="${t.code}">${t.name}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <!-- Status + Pai + Posição -->
                        <div class="flex gap-3 flex-wrap">
                            <div class="w-36">
                                <label class="block text-xs font-bold text-gray-900 mb-1">Status</label>
                                <select id="loc-status"
                                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none bg-white">
                                    <option value="ACTIVE">🟢 Ativo</option>
                                    <option value="INACTIVE">🔴 Inativo</option>
                                </select>
                            </div>
                            <div class="flex-1 min-w-[180px]">
                                <label class="block text-xs font-bold text-gray-900 mb-1">Ambiente pai (hierarquia)</label>
                                <select id="loc-parent"
                                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none bg-white">
                                    <option value="">— Nenhum (raiz) —</option>
                                </select>
                            </div>
                            <div class="w-24">
                                <label class="block text-xs font-bold text-gray-900 mb-1">Posição</label>
                                <input id="loc-position" type="number" value="100" min="0"
                                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:ring-2 focus:ring-emerald-400 focus:outline-none">
                            </div>
                        </div>

                        <!-- Flags -->
                        <div class="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
                            <p class="text-xs font-bold text-gray-700 flex items-center gap-2">
                                <svg class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/>
                                </svg>
                                Características
                            </p>
                            <label class="flex items-start gap-3 cursor-pointer group">
                                <input type="checkbox" id="loc-is-attendance" class="rounded text-emerald-600 focus:ring-emerald-400 h-4 w-4 mt-0.5">
                                <div>
                                    <span class="text-sm font-semibold text-gray-800 group-hover:text-emerald-700">🏥 Aparece na seleção de lotação (login)</span>
                                    <p class="text-[11px] text-gray-400">Quando marcado, este ambiente aparece para o profissional escolher ao entrar no sistema</p>
                                </div>
                            </label>
                            <label class="flex items-start gap-3 cursor-pointer group">
                                <input type="checkbox" id="loc-is-bed" class="rounded text-emerald-600 focus:ring-emerald-400 h-4 w-4 mt-0.5">
                                <div>
                                    <span class="text-sm font-semibold text-gray-800 group-hover:text-emerald-700">🛏 É leito de internação</span>
                                    <p class="text-[11px] text-gray-400">Associa o ambiente ao módulo de internamento</p>
                                </div>
                            </label>
                            <label class="flex items-start gap-3 cursor-pointer group">
                                <input type="checkbox" id="loc-has-stock" class="rounded text-emerald-600 focus:ring-emerald-400 h-4 w-4 mt-0.5">
                                <div>
                                    <span class="text-sm font-semibold text-gray-800 group-hover:text-emerald-700">💊 Tem estoque de farmácia</span>
                                    <p class="text-[11px] text-gray-400">Habilita controle de estoque neste ambiente</p>
                                </div>
                            </label>
                        </div>

                        <!-- Permissão por cargo -->
                        <div class="border border-indigo-100 rounded-xl p-4 bg-indigo-50/30 space-y-3">
                            <div class="flex items-center justify-between">
                                <p class="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                                    <svg class="h-4 w-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
                                    </svg>
                                    Permissão por Cargo
                                </p>
                                <label class="flex items-center gap-2 cursor-pointer select-none">
                                    <input type="checkbox" id="loc-restrict-roles"
                                        class="rounded text-indigo-600 focus:ring-indigo-400 h-4 w-4">
                                    <span class="text-xs font-semibold text-indigo-900">Definir permissão por cargo</span>
                                </label>
                            </div>
                            <p class="text-[11px] text-gray-400 leading-relaxed">
                                Quando ativado, apenas os cargos selecionados têm permissão de acessar este ambiente
                                na etapa de seleção de lotação ao entrar no sistema.
                                Deixe desativado para conceder acesso a todos os cargos.
                            </p>
                            <div id="loc-roles-checkboxes"
                                class="hidden grid grid-cols-2 gap-2 pt-1 max-h-48 overflow-y-auto">
                                <!-- preenchido dinamicamente em _openForm() -->
                            </div>
                        </div>

                        <!-- Metadados (edição) -->
                        <div id="loc-meta" class="hidden text-xs text-gray-400 bg-gray-50 rounded-lg px-3 py-2 space-y-0.5 font-mono border border-gray-100"></div>

                        <!-- Ações -->
                        <div class="flex items-center gap-3 pt-2 border-t">
                            <button id="loc-save-btn"
                                class="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition shadow-sm">
                                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
                                </svg>
                                Salvar
                            </button>
                            <button id="loc-delete-btn"
                                class="hidden items-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-sm font-bold rounded-lg border border-red-200 transition">
                                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                </svg>
                                Excluir
                            </button>
                            <button id="loc-cancel-btn"
                                class="px-4 py-2 text-gray-500 hover:text-gray-700 text-sm rounded-lg hover:bg-gray-100 transition">
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>

            </div>
        </div>`;

        document.body.appendChild(this.container);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────

    _bindEvents() {
        const c = this.container;

        c.querySelector('#loc-admin-close').addEventListener('click', () => this.close());
        c.addEventListener('click', e => { if (e.target === c) this.close(); });

        c.querySelector('#loc-search').addEventListener('input', e => {
            this._searchTerm = e.target.value.toLowerCase();
            this._renderList();
        });

        c.querySelector('#loc-new-btn').addEventListener('click', () => this._openForm(null));
        c.querySelector('#loc-save-btn').addEventListener('click', () => this._save());
        c.querySelector('#loc-cancel-btn').addEventListener('click', () => this._showEmpty());
        c.querySelector('#loc-delete-btn').addEventListener('click', () => this._delete());

        // Auto-fill flags when type changes
        c.querySelector('#loc-type').addEventListener('change', e => {
            const t = LOCATION_TYPES.find(t => t.code === e.target.value) || {};
            c.querySelector('#loc-is-attendance').checked = !!t.is_attendance;
            c.querySelector('#loc-is-bed').checked        = !!t.is_bed;
            c.querySelector('#loc-has-stock').checked     = !!t.has_stock;
        });

        // Toggle de permissão por cargo
        c.querySelector('#loc-restrict-roles').addEventListener('change', e => {
            c.querySelector('#loc-roles-checkboxes').classList.toggle('hidden', !e.target.checked);
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // List — árvore colapsável (flat quando há busca ativa)
    // ─────────────────────────────────────────────────────────────────────────

    _renderList() {
        const listEl = this.container.querySelector('#loc-list');

        // ── Modo busca → lista plana com todos os matches ─────────────────────
        if (this._searchTerm) {
            const filtered = this._locations.filter(l =>
                (l.name || '').toLowerCase().includes(this._searchTerm) ||
                (l.type_code || '').toLowerCase().includes(this._searchTerm)
            );
            if (!filtered.length) {
                listEl.innerHTML = '<div class="text-center text-gray-400 text-sm py-8">Nenhum resultado.</div>';
                return;
            }
            listEl.innerHTML = filtered.map(l => this._nodeHTML(l, 0)).join('');
            return;
        }

        // ── Modo árvore ───────────────────────────────────────────────────────
        if (!this._locations.length) {
            listEl.innerHTML = '<div class="text-center text-gray-400 text-sm py-8">Nenhum ambiente cadastrado.<br>Clique em "Novo Ambiente" para começar.</div>';
            return;
        }

        // Inicializa collapsed com todos os nós que têm filhos (= todos guardados)
        if (this._collapsed === null) {
            const parentIds = new Set(
                this._locations.map(l => l.parent_id).filter(Boolean)
            );
            this._collapsed = new Set(parentIds);
        }

        const html = this._buildTree(null, 0);
        listEl.innerHTML = html || '<div class="text-center text-gray-400 text-sm py-8">Nenhum ambiente na raiz.</div>';
    }

    /** Constrói recursivamente o HTML da árvore a partir de parentId */
    _buildTree(parentId, depth) {
        const children = this._locations
            .filter(l => (l.parent_id || null) === (parentId || null))
            .sort((a, b) => ((a.position ?? 9999) - (b.position ?? 9999)) || (a.name || '').localeCompare(b.name || '', 'pt-BR'));

        return children.map(l => {
            const hasChildren = this._locations.some(c => c.parent_id === l.id);
            const isCollapsed = this._collapsed.has(l.id);
            let html = this._nodeHTML(l, depth, hasChildren, isCollapsed);
            if (hasChildren && !isCollapsed) {
                html += this._buildTree(l.id, depth + 1);
            }
            return html;
        }).join('');
    }

    /** HTML de uma única linha da árvore/lista */
    _nodeHTML(l, depth, hasChildren = false, isCollapsed = false) {
        const active     = l.status !== 'INACTIVE';
        const badges     = [l.is_attendance && '🏥', l.is_bed && '🛏', l.has_stock && '💊'].filter(Boolean).join(' ');
        const typeName   = LOCATION_TYPES.find(t => t.code === l.type_code)?.name || l.type_code || '';
        const selected   = l.id === this._editingId;
        const roleCount  = l.allowed_roles?.length || 0;
        const indent     = depth * 20;

        const toggleBtn = hasChildren
            ? `<button onclick="event.stopPropagation();window._locAdminModal._toggleNode('${l.id}')"
                    title="${isCollapsed ? 'Expandir' : 'Recolher'}"
                    class="flex-shrink-0 w-5 h-5 flex items-center justify-center text-gray-400 hover:text-emerald-600 transition rounded">
                    <svg class="w-3 h-3 transition-transform ${isCollapsed ? '' : 'rotate-90'}" fill="currentColor" viewBox="0 0 20 20">
                        <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd"/>
                    </svg>
               </button>`
            : `<span class="flex-shrink-0 w-5 h-5 flex items-center justify-center">
                   ${depth > 0 ? '<span class="text-gray-200 text-xs">└</span>' : ''}
               </span>`;

        return `
        <div class="flex items-center gap-1 py-0.5" style="padding-left:${indent}px">
            ${toggleBtn}
            <button onclick="window._locAdminModal._openForm('${l.id}')"
                class="flex-1 min-w-0 text-left px-2.5 py-2 rounded-lg border transition-all ${
                    selected  ? 'border-emerald-400 bg-emerald-50 shadow-sm' :
                    active    ? 'border-gray-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/50' :
                                'border-gray-100 bg-gray-50 opacity-60'
                }">
                <div class="flex items-center justify-between gap-1">
                    <span class="text-sm font-semibold truncate ${active ? 'text-gray-800' : 'text-gray-400'}">${l.name || l.id}</span>
                    <span class="text-xs flex-shrink-0 leading-none">${badges}</span>
                </div>
                <div class="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1.5 flex-wrap leading-none">
                    <span>${typeName}</span>
                    ${!active ? '<span class="text-red-400 font-bold uppercase">Inativo</span>' : ''}
                    ${roleCount ? `<span class="text-indigo-400 font-semibold" title="${roleCount} cargo${roleCount > 1 ? 's' : ''} com permissão">🔑 ${roleCount}</span>` : ''}
                </div>
            </button>
        </div>`;
    }

    /** Expande / recolhe um nó pai */
    _toggleNode(id) {
        if (!this._collapsed) return;
        if (this._collapsed.has(id)) this._collapsed.delete(id);
        else                          this._collapsed.add(id);
        this._renderList();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Form
    // ─────────────────────────────────────────────────────────────────────────

    _openForm(id) {
        this._editingId = id;

        // Expande todos os ancestrais do item selecionado para garantir visibilidade
        if (id && this._collapsed) {
            const loc = this._locations.find(l => l.id === id);
            let cur = loc?.parent_id;
            while (cur) {
                this._collapsed.delete(cur);
                cur = this._locations.find(l => l.id === cur)?.parent_id || null;
            }
        }

        const c = this.container;
        c.querySelector('#loc-empty-state').classList.add('hidden');
        c.querySelector('#loc-form').classList.remove('hidden');

        const delBtn   = c.querySelector('#loc-delete-btn');
        const parentSel = c.querySelector('#loc-parent');

        // Populate parent dropdown (exclude self and its descendants to avoid cycles)
        const excluded = new Set(id ? [id, ...this._descendants(id)] : []);
        parentSel.innerHTML = '<option value="">— Nenhum (raiz) —</option>' +
            this._locations
                .filter(l => !excluded.has(l.id))
                .map(l => `<option value="${l.id}">${l.name || l.id}</option>`)
                .join('');

        // Render role checkboxes (common to both new and edit)
        const rolesBox   = c.querySelector('#loc-roles-checkboxes');
        const restrictCk = c.querySelector('#loc-restrict-roles');
        rolesBox.innerHTML = this._roles.length
            ? this._roles.map(r => `
                <label class="flex items-center gap-2 cursor-pointer px-2 py-1.5 rounded-lg hover:bg-indigo-50 transition">
                    <input type="checkbox" class="loc-role-ck rounded text-indigo-600 focus:ring-indigo-400 h-4 w-4" value="${r.id}">
                    <span class="text-sm text-gray-700 leading-tight">
                        <span class="font-semibold">${r.name}</span>
                        ${r.acronym ? `<span class="text-gray-400 text-[10px] ml-1">${r.acronym}</span>` : ''}
                    </span>
                </label>`).join('')
            : '<p class="text-xs text-gray-400 col-span-2">Nenhum cargo encontrado.</p>';

        if (id) {
            const loc = this._locations.find(l => l.id === id);
            if (!loc) { this._showEmpty(); return; }

            c.querySelector('#loc-name').value            = loc.name || '';
            c.querySelector('#loc-type').value            = loc.type_code || 'CONSULTATION';
            c.querySelector('#loc-status').value          = loc.status || 'ACTIVE';
            parentSel.value                               = loc.parent_id || '';
            c.querySelector('#loc-position').value        = loc.position ?? 100;
            c.querySelector('#loc-is-attendance').checked = !!loc.is_attendance;
            c.querySelector('#loc-is-bed').checked        = !!loc.is_bed;
            c.querySelector('#loc-has-stock').checked     = !!loc.has_stock;
            delBtn.classList.remove('hidden');
            delBtn.classList.add('flex');

            // Restore role restriction state
            const allowedRoles = loc.allowed_roles || [];
            restrictCk.checked = allowedRoles.length > 0;
            rolesBox.classList.toggle('hidden', allowedRoles.length === 0);
            rolesBox.querySelectorAll('.loc-role-ck').forEach(ck => {
                ck.checked = allowedRoles.includes(ck.value);
            });

            const meta = c.querySelector('#loc-meta');
            meta.classList.remove('hidden');
            meta.innerHTML = `<span>ID: ${loc.id}</span>${loc.institution_id ? ` · inst: ${loc.institution_id}` : ''}`;
        } else {
            c.querySelector('#loc-name').value            = '';
            c.querySelector('#loc-type').value            = 'CONSULTATION';
            c.querySelector('#loc-status').value          = 'ACTIVE';
            parentSel.value                               = '';
            c.querySelector('#loc-position').value        = (this._locations.length + 1) * 10;
            c.querySelector('#loc-is-attendance').checked = true;
            c.querySelector('#loc-is-bed').checked        = false;
            c.querySelector('#loc-has-stock').checked     = false;
            delBtn.classList.add('hidden');
            delBtn.classList.remove('flex');

            // Reset role restriction
            restrictCk.checked = false;
            rolesBox.classList.add('hidden');
            rolesBox.querySelectorAll('.loc-role-ck').forEach(ck => { ck.checked = false; });

            c.querySelector('#loc-meta').classList.add('hidden');
        }

        this._renderList();
    }

    /** Returns all descendant IDs to prevent circular parent assignment */
    _descendants(id) {
        const result = [];
        const stack  = [id];
        while (stack.length) {
            const current = stack.pop();
            const children = this._locations.filter(l => l.parent_id === current).map(l => l.id);
            result.push(...children);
            stack.push(...children);
        }
        return result;
    }

    _showEmpty() {
        this._editingId = null;
        this.container.querySelector('#loc-empty-state').classList.remove('hidden');
        this.container.querySelector('#loc-form').classList.add('hidden');
        this._renderList();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Save
    // ─────────────────────────────────────────────────────────────────────────

    async _save() {
        const c      = this.container;
        const name   = c.querySelector('#loc-name').value.trim();
        const type   = c.querySelector('#loc-type').value;
        const status = c.querySelector('#loc-status').value;
        const parent = c.querySelector('#loc-parent').value || null;
        const pos    = parseInt(c.querySelector('#loc-position').value, 10) || 100;
        const isAtt  = c.querySelector('#loc-is-attendance').checked;
        const isBed  = c.querySelector('#loc-is-bed').checked;
        const hasSt  = c.querySelector('#loc-has-stock').checked;

        // Coleta IDs de cargos selecionados (array vazio = sem restrição)
        const restricted = c.querySelector('#loc-restrict-roles').checked;
        const allowedRoles = restricted
            ? [...c.querySelectorAll('.loc-role-ck:checked')].map(ck => ck.value)
            : [];

        if (!name) { Toast.error('Informe o nome do ambiente.'); return; }
        const estId = state.establishmentId;
        if (!estId) { Toast.error('Estabelecimento não encontrado.'); return; }

        const btn = c.querySelector('#loc-save-btn');
        btn.disabled = true;
        btn.textContent = 'Salvando…';

        try {
            const data = {
                institution_id: estId,   // ← sempre definido / corrige dados inconsistentes
                name,
                type_code:     type,
                status,
                parent_id:     parent,
                position:      pos,
                is_attendance: isAtt,
                is_bed:        isBed,
                has_stock:     hasSt,
                allowed_roles: allowedRoles,   // [] = todos os cargos; [id,...] = apenas esses têm permissão
                updatedAt:     serverTimestamp(),
            };

            if (this._editingId) {
                await updateDoc(doc(db, 'hospital_locations', this._editingId), data);
                Toast.success('Ambiente atualizado!');
            } else {
                data.createdAt = serverTimestamp();
                const ref = await addDoc(collection(db, 'hospital_locations'), data);
                this._editingId = ref.id;
                Toast.success('Ambiente criado!');
            }

            await this._load();
            this._renderList();
            this._openForm(this._editingId);

        } catch (err) {
            console.error('[LocationsAdmin] save:', err);
            Toast.error('Erro ao salvar ambiente.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Salvar';
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Delete
    // ─────────────────────────────────────────────────────────────────────────

    async _delete() {
        if (!this._editingId) return;
        const loc  = this._locations.find(l => l.id === this._editingId);
        const name = loc?.name || this._editingId;

        const children = this._locations.filter(l => l.parent_id === this._editingId);
        const childWarn = children.length
            ? `<br><span class="text-orange-600 text-sm">⚠ Este ambiente tem ${children.length} subambiente(s). Eles perderão o vínculo de hierarquia.</span>`
            : '';

        const { isConfirmed } = await Swal.fire({
            title: 'Excluir Ambiente?',
            html: `<b>${name}</b> será excluído permanentemente.${childWarn}<br><br>Profissionais que usam este ambiente precisarão reconfigurar o login.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            confirmButtonText: 'Sim, excluir',
            cancelButtonText: 'Cancelar',
        });
        if (!isConfirmed) return;

        try {
            await deleteDoc(doc(db, 'hospital_locations', this._editingId));
            Toast.success('Ambiente excluído.');
            await this._load();
            this._showEmpty();
        } catch (err) {
            console.error('[LocationsAdmin] delete:', err);
            Toast.error('Erro ao excluir.');
        }
    }
}
