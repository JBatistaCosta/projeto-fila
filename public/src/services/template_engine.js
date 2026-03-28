// src/services/template_engine.js
// ═══════════════════════════════════════════════════════════════════════════════
// ENGINE DE SUBSTITUIÇÃO DE TAGS @{variável}
// Detecta, resolve e preenche tags dinâmicas em modelos clínicos.
// ═══════════════════════════════════════════════════════════════════════════════

const TAG_REGEX = /@\{([^}]+)\}/g;

/**
 * Mapeamento de tags conhecidas → função que extrai o valor do paciente.
 * Cada função recebe o objeto `patient` completo do Firestore.
 */
const KNOWN_TAG_RESOLVERS = {
    nome_paciente: (p) => p?.name || '',
    idade: (p) => {
        if (!p?.birthdate) return '';
        const birth = _parseBirthdate(p.birthdate);
        if (!birth) return '';
        const now = new Date();
        let years = now.getFullYear() - birth.getFullYear();
        const m = now.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) years--;
        return String(years);
    },
    peso: (p) => {
        const w = p?.triageData?.peso || p?.weight || '';
        return String(w).replace(',', '.');
    },
    cns: (p) => p?.cns || p?.cartaoSus || '',
    cpf: (p) => p?.cpf || '',
    sexo: (p) => {
        if (p?.gender === 'M') return 'Masculino';
        if (p?.gender === 'F') return 'Feminino';
        return 'Indeterminado';
    },
    data_atual: () => new Date().toLocaleDateString('pt-BR'),
    hora_atual: () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    prontuario: (p) => p?.medicalRecordNumber || p?.visitId || '',
    pressao: (p) => p?.triageData?.pressao || '',
    temperatura: (p) => p?.triageData?.temp || '',
    fc: (p) => p?.triageData?.fc || '',
    spo2: (p) => p?.triageData?.spo2 || '',
    queixa: (p) => p?.triageData?.queixaPrincipal || '',
    alergias: (p) => p?.triageData?.alergias || 'Nega',
};

/**
 * Tenta interpretar diversos formatos de data de nascimento.
 * @param {string|object} bd
 * @returns {Date|null}
 */
function _parseBirthdate(bd) {
    if (!bd) return null;
    // Firestore Timestamp
    if (bd.seconds) return new Date(bd.seconds * 1000);
    if (bd instanceof Date) return bd;
    // String dd/mm/yyyy
    const parts = String(bd).split('/');
    if (parts.length === 3) {
        const d = new Date(parts[2], parts[1] - 1, parts[0]);
        if (!isNaN(d.getTime())) return d;
    }
    // ISO ou outro
    const iso = new Date(bd);
    return isNaN(iso.getTime()) ? null : iso;
}

// ═══════════════════════════════════════════════════════════════════════════════
// API PÚBLICA
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detecta todas as tags @{...} no texto.
 * @param {string} text
 * @returns {string[]} nomes das tags encontradas (sem duplicatas)
 */
export function detectTags(text) {
    if (!text) return [];
    const tags = new Set();
    let match;
    const regex = new RegExp(TAG_REGEX.source, 'g');
    while ((match = regex.exec(text)) !== null) {
        tags.add(match[1].trim());
    }
    return [...tags];
}

/**
 * Resolve as tags conhecidas usando dados do paciente.
 * @param {string} text
 * @param {object} patient - Objeto do paciente (Firestore doc)
 * @returns {{ text: string, resolved: Record<string,string> }}
 */
export function resolveKnownTags(text, patient) {
    if (!text) return { text: '', resolved: {} };
    const resolved = {};
    const result = text.replace(new RegExp(TAG_REGEX.source, 'g'), (fullMatch, tagName) => {
        const key = tagName.trim().toLowerCase();
        const resolver = KNOWN_TAG_RESOLVERS[key];
        if (resolver) {
            const val = resolver(patient);
            resolved[key] = val;
            return val;
        }
        return fullMatch; // mantém a tag desconhecida
    });
    return { text: result, resolved };
}

/**
 * Retorna lista de tags que NÃO puderam ser resolvidas automaticamente.
 * @param {string} text
 * @param {object} patient
 * @returns {string[]}
 */
export function getUnknownTags(text, patient) {
    const allTags = detectTags(text);
    return allTags.filter(tag => !KNOWN_TAG_RESOLVERS[tag.toLowerCase()]);
}

/**
 * Gera HTML de formulário dinâmico para preenchimento de tags desconhecidas.
 * @param {string[]} unknownTags
 * @returns {string} HTML
 */
export function buildDynamicForm(unknownTags) {
    if (!unknownTags || unknownTags.length === 0) return '';

    const inputs = unknownTags.map(tag => `
        <div class="mb-3">
            <label class="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">
                ${_humanize(tag)}
            </label>
            <input type="text"
                data-tag-name="${_escapeAttr(tag)}"
                class="tpl-dynamic-input w-full border border-slate-300 rounded-lg p-2.5 text-sm
                       focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 outline-none
                       bg-white transition"
                placeholder="Preencha ${_humanize(tag)}..."
                autocomplete="off">
        </div>
    `).join('');

    return `
        <div id="tpl-dynamic-form" class="bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 rounded-xl p-5 shadow-sm">
            <div class="flex items-center gap-2 mb-4">
                <span class="text-lg">📝</span>
                <h4 class="text-sm font-bold text-amber-800">Preencha os campos abaixo</h4>
            </div>
            <p class="text-xs text-amber-700 mb-4">
                O modelo contém variáveis que precisam ser preenchidas manualmente.
            </p>
            ${inputs}
            <div class="flex gap-2 mt-4">
                <button type="button" id="tpl-dynamic-confirm"
                    class="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg
                           text-sm transition shadow-sm">
                    ✅ Aplicar
                </button>
                <button type="button" id="tpl-dynamic-cancel"
                    class="px-4 py-2 border border-slate-300 text-slate-600 font-bold rounded-lg text-sm
                           hover:bg-slate-100 transition">
                    Cancelar
                </button>
            </div>
        </div>
    `;
}

/**
 * Coleta os valores preenchidos no formulário dinâmico.
 * @returns {Record<string,string>}
 */
export function collectDynamicFormValues() {
    const values = {};
    document.querySelectorAll('.tpl-dynamic-input').forEach(input => {
        const tagName = input.dataset.tagName;
        if (tagName) values[tagName] = input.value.trim();
    });
    return values;
}

/**
 * Aplica substituição completa: tags conhecidas (auto) + tags manuais.
 * @param {string} text
 * @param {object} patient
 * @param {Record<string,string>} manualValues - valores preenchidos manualmente
 * @returns {{ finalText: string, varsSnapshot: Record<string,string> }}
 */
export function applyAllTags(text, patient, manualValues = {}) {
    if (!text) return { finalText: '', varsSnapshot: {} };

    // 1. Resolve tags conhecidas
    const { text: partialText, resolved } = resolveKnownTags(text, patient);

    // 2. Resolve tags manuais
    const finalText = partialText.replace(new RegExp(TAG_REGEX.source, 'g'), (fullMatch, tagName) => {
        const key = tagName.trim();
        if (manualValues[key] !== undefined && manualValues[key] !== '') {
            return manualValues[key];
        }
        return fullMatch; // mantém se ainda não preenchida
    });

    // 3. Monta snapshot completo
    const varsSnapshot = { ...resolved };
    Object.entries(manualValues).forEach(([k, v]) => {
        if (v) varsSnapshot[k] = v;
    });

    return { finalText, varsSnapshot };
}

/**
 * Retorna a lista de todas as tags conhecidas para exibição na sidebar.
 * @returns {{ key: string, label: string, category: string }[]}
 */
export function getAvailableTags() {
    return [
        { key: 'nome_paciente', label: 'Nome do Paciente', category: 'Paciente' },
        { key: 'idade', label: 'Idade (anos)', category: 'Paciente' },
        { key: 'peso', label: 'Peso (kg)', category: 'Paciente' },
        { key: 'cns', label: 'Cartão Nacional de Saúde', category: 'Paciente' },
        { key: 'cpf', label: 'CPF', category: 'Paciente' },
        { key: 'sexo', label: 'Sexo', category: 'Paciente' },
        { key: 'prontuario', label: 'Nº Prontuário', category: 'Paciente' },
        { key: 'pressao', label: 'Pressão Arterial', category: 'Sinais Vitais' },
        { key: 'temperatura', label: 'Temperatura', category: 'Sinais Vitais' },
        { key: 'fc', label: 'Frequência Cardíaca', category: 'Sinais Vitais' },
        { key: 'spo2', label: 'SpO2', category: 'Sinais Vitais' },
        { key: 'queixa', label: 'Queixa Principal', category: 'Triagem' },
        { key: 'alergias', label: 'Alergias', category: 'Triagem' },
        { key: 'data_atual', label: 'Data Atual', category: 'Sistema' },
        { key: 'hora_atual', label: 'Hora Atual', category: 'Sistema' },
    ];
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS INTERNOS
// ═══════════════════════════════════════════════════════════════════════════════

function _humanize(str) {
    return str.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function _escapeAttr(str) {
    return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
