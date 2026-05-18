// public/uiadmin/templates/catalogExplorer.js
import {
    fetchCatalogPage, getCatalogCount, getTherapeuticClasses, findAndReplace, PAGE_SIZE,
    previewFindReplaceGlobal, executeFindReplaceGlobal, exportFilteredToCsv,
    archiveDocument, unarchiveDocument, callDetectDuplicates, callMarkDiscontinued,
    callExtractSingleMedication,
} from '../../src/modules/catalogExplorerModule.js';
import { getActiveVersionInfo } from '../../src/services/catalogResolver.js';

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA DE COLUNAS DISPONÍVEIS
// Cada entrada define id, grupo, label, largura mínima, sticky lateral opcional,
// e função render(med, idx) que retorna HTML do conteúdo do <td>.
// ─────────────────────────────────────────────────────────────────────────────
const COLUMN_SCHEMA = [
    { id: 'index', group: 'Identificação', label: '#', minWidth: '60px', sticky: 'left',
        cellClass: 'py-3 px-4 text-[10px] text-slate-600 font-mono',
        render: (_, idx) => `${_state.currentPage * PAGE_SIZE + idx + 1}` },

    { id: 'name', group: 'Texto', label: 'Substância', minWidth: '220px', sticky: 'left',
        cellClass: 'py-3 px-4',
        sortField: 'name',
        render: med => `
            <div class="font-bold text-white text-sm group-hover:text-blue-400 transition-colors leading-tight">${esc(med.name) || ''}</div>
            <div class="text-[10px] text-slate-500 font-mono mt-0.5">${esc(med.id)}</div>` },

    { id: 'trade_name', group: 'Texto', label: 'Produto / Lab', minWidth: '200px',
        cellClass: 'py-3 px-4',
        render: med => `
            <div class="text-slate-300 text-sm font-medium leading-tight">${esc(med.trade_name) || ''}</div>
            <div class="text-[10px] text-slate-500 italic">${esc(med.default_manufacturer) || ''}</div>` },

    { id: 'registro_anvisa', group: 'Identificação', label: 'Registro Anvisa', minWidth: '140px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-400 font-mono',
        render: med => esc(med.registro_anvisa) || '' },

    { id: 'ean_list', group: 'Identificação', label: 'EAN', minWidth: '160px',
        cellClass: 'py-3 px-4 text-[10px] text-slate-400 font-mono',
        render: med => Array.isArray(med.ean_list) && med.ean_list.length
            ? med.ean_list.map(e => `<div>${esc(e)}</div>`).join('')
            : '' },

    { id: 'sigtap_code', group: 'Identificação', label: 'SIGTAP', minWidth: '120px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-400 font-mono',
        render: med => esc(med.sigtap_code) || '' },

    { id: 'form', group: 'Decomposição', label: 'Forma Farm.', minWidth: '120px',
        cellClass: 'py-3 px-4',
        render: med => `<span class="text-xs text-blue-400 font-bold">${esc(med.form) || ''}</span>` },

    { id: 'concentration', group: 'Decomposição', label: 'Concentração', minWidth: '120px',
        cellClass: 'py-3 px-4',
        render: med => `<span class="text-xs text-white font-bold">${esc(med.concentration) || ''}</span>` },

    { id: 'packaging', group: 'Decomposição', label: 'Embalagem', minWidth: '120px',
        cellClass: 'py-3 px-4 text-xs text-slate-400',
        render: med => {
            const parts = [];
            if (med.package_factor > 1) parts.push(`${med.package_factor} unid.`);
            if (med.unit_volume) parts.push(esc(med.unit_volume));
            return parts.length ? parts.join(' / ') : '';
        } },

    { id: 'unit_volume', group: 'Decomposição', label: 'Volume', minWidth: '90px',
        cellClass: 'py-3 px-4 text-xs text-slate-400 font-mono',
        render: med => esc(med.unit_volume) || '' },

    { id: 'package_factor', group: 'Decomposição', label: 'Fator Emb.', minWidth: '90px',
        cellClass: 'py-3 px-4 text-xs text-slate-400 font-mono text-right',
        render: med => med.package_factor ?? '' },

    { id: 'substances_detailed', group: 'Substâncias', label: 'Substâncias', minWidth: '220px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-300',
        render: med => Array.isArray(med.substances_detailed) && med.substances_detailed.length
            ? med.substances_detailed.map(s =>
                `<div>${esc(s.name)}${s.dosage ? ` — <span class="text-slate-500">${esc(s.dosage)}</span>` : ''}</div>`).join('')
            : '' },

    { id: 'is_compound', group: 'Substâncias', label: 'Composto?', minWidth: '90px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.is_compound
            ? `<span class="text-[9px] bg-violet-500/10 text-violet-400 border border-violet-500/20 px-1.5 py-0.5 rounded">SIM</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'therapeutic_class', group: 'Classificação', label: 'Classe Terap.', minWidth: '200px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-400 max-w-[260px] truncate',
        render: med => `<span title="${esc(med.therapeutic_class) || ''}">${esc(med.therapeutic_class) || ''}</span>` },

    { id: 'control', group: 'Classificação', label: 'Controle', minWidth: '110px',
        cellClass: 'py-3 px-4',
        render: med => med.control_type
            ? `<span class="bg-red-500/10 text-red-400 border border-red-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded">${esc(med.control_type)}</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'tax_list_type', group: 'Classificação', label: 'Lista PIS/COFINS', minWidth: '120px',
        cellClass: 'py-3 px-4 text-[10px] text-slate-400',
        render: med => esc(med.tax_list_type) || '' },

    { id: 'is_high_alert', group: 'Classificação', label: 'Alto Risco', minWidth: '90px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.is_high_alert
            ? `<span class="text-[9px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-1.5 py-0.5 rounded font-bold">⚠ ALTO</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'hospital_only', group: 'Classificação', label: 'Hospitalar', minWidth: '90px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.hospital_only
            ? `<span class="text-[9px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded">HOSP</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'product_type', group: 'Classificação', label: 'Tipo ANVISA', minWidth: '110px',
        cellClass: 'py-3 px-4 text-center',
        render: med => {
            const PT_LABEL = { referencia:'Referência', generico:'Genérico', similar:'Similar', biologico_referencia:'Bio Ref.', biossimilar:'Biossimilar', especifico:'Específico', fitoterapico:'Fitoterápico', radiofarmaco:'Radiofarma.' };
            const PT_CLS   = { referencia:'text-blue-400 bg-blue-500/10 border-blue-500/20', generico:'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', similar:'text-amber-400 bg-amber-500/10 border-amber-500/20', biologico_referencia:'text-violet-400 bg-violet-500/10 border-violet-500/20', biossimilar:'text-purple-400 bg-purple-500/10 border-purple-500/20' };
            const pt = med.product_type;
            if (!pt || !PT_LABEL[pt]) return `<span class="text-slate-600 text-[10px]">—</span>`;
            return `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${PT_CLS[pt] || 'text-slate-400 bg-slate-500/10 border-slate-600'}">${esc(PT_LABEL[pt])}</span>`;
        } },

    { id: 'base_cost', group: 'Preço', label: 'PF (R$)', minWidth: '100px',
        cellClass: 'py-3 px-4 text-xs text-emerald-400 font-mono text-right',
        sortField: 'base_cost',
        render: med => fmtBRL(med.base_cost) },

    { id: 'govt_max_price', group: 'Preço', label: 'PMVG (R$)', minWidth: '100px',
        cellClass: 'py-3 px-4 text-xs text-amber-400 font-mono text-right',
        sortField: 'govt_max_price',
        render: med => fmtBRL(med.govt_max_price) },

    { id: 'quality', group: 'Qualidade', label: 'Qualidade', minWidth: '100px',
        cellClass: 'py-3 px-4 text-center',
        sortField: 'regex_confidence',
        render: med => {
            const v = med.regex_confidence;
            const aiOk = med.ai_extraction?.approved === true;
            // 🟢 alta confiança e/ou IA aprovada
            // 🟡 confiança média
            // 🔴 baixa confiança ou ai_required sem aprovação
            let color = 'slate-600', label = '—', tooltip = 'Sem dados';
            if (typeof v === 'number') {
                if (aiOk || v >= 80) {
                    color = 'emerald'; label = '🟢 Boa'; tooltip = `Regex ${v}%${aiOk ? ' + IA aprovada' : ''}`;
                } else if (v >= 60) {
                    color = 'amber'; label = '🟡 Média'; tooltip = `Regex ${v}%`;
                } else {
                    color = 'rose'; label = '🔴 Revisar'; tooltip = `Regex ${v}% — requer revisão`;
                }
                if (med.ai_required && !aiOk && color !== 'rose') {
                    color = 'amber'; label = '🟡 IA pendente'; tooltip += ' — IA não aprovada';
                }
            }
            return `<span title="${esc(tooltip)}" class="text-[10px] font-bold bg-${color}-500/10 text-${color}-400 border border-${color}-500/20 px-2 py-0.5 rounded">${label}</span>`;
        } },

    { id: 'regex_confidence', group: 'Qualidade', label: 'Confiança Regex', minWidth: '110px',
        cellClass: 'py-3 px-4 text-center',
        sortField: 'regex_confidence',
        render: med => {
            const v = med.regex_confidence;
            if (typeof v !== 'number') return `<span class="text-slate-600 text-[10px]">—</span>`;
            const color = v >= 80 ? 'text-emerald-400' : v >= 60 ? 'text-amber-400' : 'text-rose-400';
            return `<span class="text-xs font-mono font-bold ${color}">${v}%</span>`;
        } },

    { id: 'ai_required', group: 'Qualidade', label: 'Requer IA', minWidth: '90px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.ai_required
            ? `<span class="text-[9px] bg-violet-500/10 text-violet-400 border border-violet-500/20 px-1.5 py-0.5 rounded">IA</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'ai_approved', group: 'Qualidade', label: 'IA Aprovado', minWidth: '100px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.ai_extraction?.approved
            ? `<span class="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded">OK</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>` },

    { id: 'updated_at', group: 'Qualidade', label: 'Atualizado', minWidth: '120px',
        cellClass: 'py-3 px-4 text-[10px] text-slate-500 font-mono',
        sortField: 'updated_at',
        render: med => fmtDate(med.updated_at) },

    { id: 'dcb_code', group: 'Identificação', label: 'DCB', minWidth: '90px',
        cellClass: 'py-3 px-4 text-[10px] text-slate-400 font-mono',
        render: med => esc(med.dcb_code) || '' },

    { id: 'dcb_name', group: 'Identificação', label: 'Nome DCB', minWidth: '180px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-300',
        render: med => esc(med.dcb_name) || '' },

    { id: 'atc_code', group: 'Classificação', label: 'Código ATC', minWidth: '110px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-400 font-mono',
        render: med => esc(med.atc_code) || '' },

    { id: 'form_normalized', group: 'Decomposição', label: 'Forma Normalizada', minWidth: '140px',
        cellClass: 'py-3 px-4 text-[11px] text-slate-400',
        render: med => esc(med.form_normalized) || '' },

    { id: 'version_source', group: 'Auditoria', label: 'Import (versão)', minWidth: '140px',
        cellClass: 'py-3 px-4 text-[10px] text-slate-500 font-mono truncate',
        render: med => esc(med.version_source) || '' },

    { id: 'is_discontinued', group: 'Auditoria', label: 'Descontinuado', minWidth: '100px',
        cellClass: 'py-3 px-4 text-center',
        render: med => med.is_discontinued
            ? `<span class="text-[9px] bg-slate-500/20 text-slate-400 border border-slate-600 px-1.5 py-0.5 rounded">DESCONT.</span>`
            : `<span class="text-slate-700 text-[10px]">—</span>` },

    { id: 'duplicate_group_id', group: 'Auditoria', label: 'Grupo Dup.', minWidth: '120px',
        cellClass: 'py-3 px-4 text-[10px] text-amber-400 font-mono truncate',
        render: med => med.duplicate_group_id
            ? `<span title="${esc(med.duplicate_group_id)}">⚠ ${esc(med.duplicate_group_id.slice(0,8))}</span>`
            : '' },

    { id: 'status', group: 'Identificação', label: 'Status', minWidth: '90px',
        cellClass: 'py-3 px-4',
        render: med => `
            <div class="flex items-center gap-1.5">
                <div class="w-2 h-2 rounded-full ${med.is_standardized ? 'bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.4)]' : 'bg-slate-700'}"></div>
                <span class="text-[10px] font-bold uppercase ${med.is_standardized ? 'text-green-500' : 'text-slate-600'}">
                    ${med.is_standardized ? 'Padr.' : 'Global'}
                </span>
            </div>` },
];

const DEFAULT_COLUMNS = ['index', 'name', 'trade_name', 'form', 'concentration', 'packaging', 'therapeutic_class', 'control', 'status'];
const STORAGE_KEY = 'catalog_explorer_columns_v1';

// ── Helpers de formatação ────────────────────────────────────────────────────
function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtBRL(v) {
    if (typeof v !== 'number' || isNaN(v)) return '';
    return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(v) {
    if (!v) return '';
    try {
        const d = v.toDate ? v.toDate() : (v instanceof Date ? v : new Date(v));
        return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
}

// ── Persistência das colunas visíveis ────────────────────────────────────────
function loadVisibleColumns() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [...DEFAULT_COLUMNS];
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr) || !arr.length) return [...DEFAULT_COLUMNS];
        // Filtra ids inválidos
        const validIds = new Set(COLUMN_SCHEMA.map(c => c.id));
        return arr.filter(id => validIds.has(id));
    } catch {
        return [...DEFAULT_COLUMNS];
    }
}

function saveVisibleColumns(cols) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cols));
    } catch (err) {
        console.warn('Não foi possível salvar preferência de colunas:', err);
    }
}

function getColumn(id) { return COLUMN_SCHEMA.find(c => c.id === id); }

// ── Valor CSV (texto puro, sem HTML) por coluna ──────────────────────────────
// Estratégia: id da coluna mapeia para o campo do doc, com casos especiais.
function _columnCsvValue(col, med, idx) {
    switch (col.id) {
        case 'index':           return String((_state.currentPage * PAGE_SIZE + idx + 1));
        case 'name':            return med.name || '';
        case 'trade_name':      return [med.trade_name, med.default_manufacturer].filter(Boolean).join(' / ');
        case 'registro_anvisa': return med.registro_anvisa || '';
        case 'ean_list':        return Array.isArray(med.ean_list) ? med.ean_list.join('|') : '';
        case 'sigtap_code':     return med.sigtap_code || '';
        case 'form':            return med.form || '';
        case 'concentration':   return med.concentration || '';
        case 'packaging': {
            const parts = [];
            if (med.package_factor > 1) parts.push(`${med.package_factor} unid.`);
            if (med.unit_volume) parts.push(med.unit_volume);
            return parts.join(' / ');
        }
        case 'unit_volume':     return med.unit_volume || '';
        case 'package_factor':  return med.package_factor != null ? String(med.package_factor) : '';
        case 'substances_detailed':
            return Array.isArray(med.substances_detailed)
                ? med.substances_detailed.map(s => `${s.name}${s.dosage ? ' ' + s.dosage : ''}`).join('|')
                : '';
        case 'is_compound':       return med.is_compound ? 'sim' : 'não';
        case 'therapeutic_class': return med.therapeutic_class || '';
        case 'control':           return med.control_type || '';
        case 'tax_list_type':     return med.tax_list_type || '';
        case 'is_high_alert':     return med.is_high_alert ? 'sim' : 'não';
        case 'hospital_only':     return med.hospital_only ? 'sim' : 'não';
        case 'base_cost':         return typeof med.base_cost === 'number' ? med.base_cost.toFixed(2) : '';
        case 'govt_max_price':    return typeof med.govt_max_price === 'number' ? med.govt_max_price.toFixed(2) : '';
        case 'quality': {
            const v = med.regex_confidence;
            const aiOk = med.ai_extraction?.approved === true;
            if (typeof v !== 'number') return '';
            if (aiOk || v >= 80) return 'Boa';
            if (v >= 60) return 'Média';
            return 'Revisar';
        }
        case 'regex_confidence':  return typeof med.regex_confidence === 'number' ? `${med.regex_confidence}%` : '';
        case 'ai_required':       return med.ai_required ? 'sim' : 'não';
        case 'ai_approved':       return med.ai_extraction?.approved ? 'sim' : 'não';
        case 'updated_at': {
            const d = med.updated_at?.toDate ? med.updated_at.toDate() : (med.updated_at instanceof Date ? med.updated_at : null);
            return d ? d.toISOString() : '';
        }
        case 'status':            return med.is_standardized ? 'Padronizada' : 'Global';
        default:                  return med[col.id] != null ? String(med[col.id]) : '';
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// VIEW
// ─────────────────────────────────────────────────────────────────────────────
export const CatalogExplorerView = {
    render() {
        return `
            <!-- VIEW: CATALOG EXPLORER -->
            <div id="view-catalog-explorer" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[600px] flex flex-col">

                    <!-- HEADER & FILTERS -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30">
                        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                            <div>
                                <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                    <i data-lucide="search" class="w-5 h-5 text-blue-400"></i>
                                    Explorador de Catálogo Global
                                </h3>
                                <p class="text-xs text-slate-400 mt-1">Consulte a base CMED/Anvisa completa e os insumos extraídos por IA.</p>
                            </div>
                            <div class="flex items-center gap-3">
                                <button id="btn-catalog-export" class="px-3 py-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg text-xs font-bold hover:bg-emerald-500/20 transition-all flex items-center gap-1.5">
                                    <i data-lucide="download" class="w-3.5 h-3.5"></i> Exportar CSV
                                </button>
                                <button id="btn-catalog-columns" class="px-3 py-1.5 bg-slate-700/40 text-slate-200 border border-slate-600 rounded-lg text-xs font-bold hover:bg-slate-700 transition-all flex items-center gap-1.5">
                                    <i data-lucide="columns-3" class="w-3.5 h-3.5"></i> Colunas
                                </button>
                                <button id="btn-catalog-find-replace" class="px-3 py-1.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold hover:bg-amber-500/20 transition-all flex items-center gap-1.5">
                                    <i data-lucide="replace" class="w-3.5 h-3.5"></i> Localizar e Substituir
                                </button>
                                <button id="btn-detect-duplicates" class="px-3 py-1.5 bg-orange-500/10 text-orange-400 border border-orange-500/20 rounded-lg text-xs font-bold hover:bg-orange-500/20 transition-all flex items-center gap-1.5" title="Detectar documentos duplicados no catálogo ativo">
                                    <i data-lucide="copy-x" class="w-3.5 h-3.5"></i> Detectar Duplicatas
                                </button>
                                <button id="btn-mark-discontinued" class="px-3 py-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-lg text-xs font-bold hover:bg-rose-500/20 transition-all flex items-center gap-1.5" title="Comparar versões e marcar medicamentos descontinuados">
                                    <i data-lucide="ban" class="w-3.5 h-3.5"></i> Marcar Descontinuados
                                </button>
                                <span id="catalog-count-badge" class="bg-blue-500/10 text-blue-400 text-[10px] font-bold px-2 py-1 rounded border border-blue-500/20">
                                    CARREGANDO TOTAL...
                                </span>
                            </div>
                        </div>

                        <!-- SEARCH BAR -->
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div class="md:col-span-3">
                                <select id="catalog-search-field" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-blue-500 outline-none transition-all">
                                    <option value="name">Substância</option>
                                    <option value="trade_name">Produto (Comercial)</option>
                                    <option value="default_manufacturer">Laboratório</option>
                                </select>
                            </div>
                            <div class="md:col-span-4 relative">
                                <input type="text" id="catalog-search-input" placeholder="Digite para pesquisar..."
                                    class="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:border-blue-500 outline-none transition-all">
                                <i data-lucide="search" class="w-4 h-4 text-slate-500 absolute left-3 top-2.5"></i>
                            </div>
                            <div class="md:col-span-3">
                                <select id="catalog-filter-class" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-blue-500 outline-none transition-all">
                                    <option value="all">Todas as Classes</option>
                                </select>
                            </div>
                            <div class="md:col-span-2 flex items-center gap-2">
                                <label class="flex items-center gap-2 cursor-pointer group">
                                    <input type="checkbox" id="catalog-filter-controlled" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-blue-600 focus:ring-offset-slate-900 focus:ring-blue-500">
                                    <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Portaria 344</span>
                                </label>
                            </div>
                        </div>

                        <!-- FILTROS ADICIONAIS -->
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-high-alert" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-rose-600 focus:ring-offset-slate-900 focus:ring-rose-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Alto Risco</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-hospital" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-blue-600 focus:ring-offset-slate-900 focus:ring-blue-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Hospitalar</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-ai-required" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-violet-600 focus:ring-offset-slate-900 focus:ring-violet-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Requer IA</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-no-price" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-amber-600 focus:ring-offset-slate-900 focus:ring-amber-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Sem Preço</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-rose-950/30 border border-rose-800/40 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-archived" class="w-4 h-4 rounded border-rose-800 bg-slate-950 text-rose-600 focus:ring-offset-slate-900 focus:ring-rose-500">
                                <span class="text-xs text-rose-400/80 group-hover:text-rose-300 transition-colors">Arquivados</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-discontinued" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-slate-600 focus:ring-offset-slate-900 focus:ring-slate-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Descontinuados</span>
                            </label>
                            <div class="col-span-2 md:col-span-4 mt-1">
                                <label class="text-[10px] uppercase text-slate-500 font-bold tracking-widest mb-1 block">Tipo de produto</label>
                                <div class="flex flex-wrap gap-2">
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="all" checked class="accent-slate-400"> <span class="text-xs text-slate-400">Todos</span>
                                    </label>
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="referencia" class="accent-blue-400"> <span class="text-xs text-blue-400">Referência</span>
                                    </label>
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="generico" class="accent-emerald-400"> <span class="text-xs text-emerald-400">Genérico</span>
                                    </label>
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="similar" class="accent-amber-400"> <span class="text-xs text-amber-400">Similar</span>
                                    </label>
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="biologico_referencia" class="accent-violet-400"> <span class="text-xs text-violet-400">Bio. Ref.</span>
                                    </label>
                                    <label class="flex items-center gap-1.5 cursor-pointer">
                                        <input type="radio" name="catalog-product-type" value="biossimilar" class="accent-purple-400"> <span class="text-xs text-purple-400">Biossimilar</span>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <!-- FIND & REPLACE BAR (hidden by default) -->
                        <div id="catalog-find-replace-bar" class="hidden mt-4 p-4 bg-amber-500/5 border border-amber-500/20 rounded-lg">
                            <div class="flex flex-col md:flex-row gap-3 items-end">
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Campo</label>
                                    <select id="fr-field" class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-slate-300">
                                        <option value="name">Substância (name)</option>
                                        <option value="trade_name">Produto (trade_name)</option>
                                        <option value="default_manufacturer">Laboratório (default_manufacturer)</option>
                                        <option value="form">Forma Farmacêutica (form)</option>
                                        <option value="concentration">Concentração (concentration)</option>
                                        <option value="therapeutic_class">Classe Terapêutica (therapeutic_class)</option>
                                    </select>
                                </div>
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Localizar</label>
                                    <input type="text" id="fr-find" placeholder="Texto a localizar..." class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-white">
                                </div>
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Substituir por</label>
                                    <input type="text" id="fr-replace" placeholder="Texto substituto..." class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-white">
                                </div>
                                <button id="btn-fr-execute" class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap">
                                    <i data-lucide="check" class="w-3.5 h-3.5"></i> Aplicar nos Visíveis
                                </button>
                                <button id="btn-fr-global" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap">
                                    <i data-lucide="globe" class="w-3.5 h-3.5"></i> Aplicar Globalmente
                                </button>
                            </div>
                            <p class="text-[10px] text-amber-400/60 mt-2">"Aplicar nos Visíveis" altera só a página atual. "Aplicar Globalmente" varre toda a coleção (com preview e auditoria).</p>
                        </div>
                    </div>

                    <!-- TABLE AREA -->
                    <!-- Container com scroll horizontal + vertical isolado para preservar UX em qualquer combinação de colunas. -->
                    <div class="flex-1 overflow-x-auto overflow-y-auto custom-scrollbar bg-slate-950/20" style="max-height: 70vh;">
                        <table id="catalog-table" class="text-left border-collapse" style="min-width: max-content;">
                            <thead id="catalog-table-head" class="sticky top-0 bg-slate-900 border-b border-slate-800 z-20"></thead>
                            <tbody id="catalog-table-body" class="divide-y divide-slate-800/50"></tbody>
                        </table>
                    </div>

                    <!-- FOOTER / PAGINATION -->
                    <div class="p-4 border-t border-slate-800 bg-slate-950/30 flex justify-between items-center">
                        <button id="btn-catalog-prev" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            <i data-lucide="chevron-left" class="w-4 h-4"></i> Anterior
                        </button>
                        <span id="catalog-page-info" class="text-xs text-slate-500 font-mono"></span>
                        <button id="btn-catalog-next" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            Próximo <i data-lucide="chevron-right" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>

                <!-- MODAL: FIND-REPLACE GLOBAL (3 etapas) -->
                <div id="catalog-fr-global-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div class="bg-slate-900 border border-rose-500/30 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
                        <div class="px-6 py-4 border-b border-slate-800 bg-rose-500/5 flex items-center justify-between">
                            <h3 class="text-base font-bold text-white flex items-center gap-2">
                                <i data-lucide="globe" class="w-4 h-4 text-rose-400"></i>
                                Localizar e Substituir Globalmente
                            </h3>
                            <button id="btn-frg-close" class="text-slate-400 hover:text-white p-1.5 rounded hover:bg-slate-800 transition">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                        <div id="frg-body" class="flex-1 overflow-y-auto px-6 py-5 space-y-4"></div>
                    </div>
                </div>

                <!-- DRAWER: DETALHE DO MEDICAMENTO -->
                <div id="catalog-drawer-backdrop" class="hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity"></div>
                <aside id="catalog-drawer" class="hidden fixed top-0 right-0 z-50 h-full w-full max-w-[520px] bg-slate-900 border-l border-slate-700 shadow-2xl flex flex-col">
                    <div class="px-6 py-4 border-b border-slate-800 bg-slate-950/40 flex items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div id="drawer-title" class="text-base font-bold text-white truncate"></div>
                            <div id="drawer-subtitle" class="text-xs text-slate-400 truncate mt-0.5"></div>
                            <div id="drawer-id" class="text-[10px] text-slate-500 font-mono mt-1"></div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <button id="btn-drawer-archive" data-docid="" class="hidden text-xs font-bold px-3 py-1.5 rounded border transition items-center gap-1.5">
                                <i data-lucide="archive" class="w-3.5 h-3.5"></i>
                                <span id="btn-drawer-archive-label">Arquivar</span>
                            </button>
                            <!-- Botão de extração IA individual — wired em _openDrawer() -->
                            <button id="btn-drawer-ai-extract" data-docid=""
                                class="hidden text-xs font-bold px-3 py-1.5 rounded border transition items-center gap-1.5 bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20"
                                title="Executar extração por IA para este medicamento">
                                <i data-lucide="sparkles" class="w-3 h-3"></i>
                                <span>Extrair IA</span>
                            </button>
                            <button id="btn-drawer-close" class="text-slate-400 hover:text-white p-2 rounded hover:bg-slate-800 transition">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                    <div id="drawer-body" class="flex-1 overflow-y-auto custom-scrollbar"></div>
                </aside>

                <!-- MODAL: SELETOR DE COLUNAS -->
                <div id="catalog-columns-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div class="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
                        <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                            <h3 class="text-base font-bold text-white flex items-center gap-2">
                                <i data-lucide="columns-3" class="w-4 h-4 text-blue-400"></i>
                                Personalizar Colunas Visíveis
                            </h3>
                            <button id="btn-cols-close" class="text-slate-400 hover:text-white p-1.5 rounded hover:bg-slate-800 transition">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                        <div id="catalog-columns-body" class="flex-1 overflow-y-auto px-6 py-4 space-y-5"></div>
                        <div class="px-6 py-3 border-t border-slate-800 flex items-center justify-between bg-slate-950/40">
                            <button id="btn-cols-reset" class="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded border border-slate-700 hover:bg-slate-800 transition">
                                Resetar visão padrão
                            </button>
                            <div class="flex items-center gap-2">
                                <span id="catalog-cols-count" class="text-[10px] text-slate-500"></span>
                                <button id="btn-cols-apply" class="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition">
                                    Aplicar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },
    // Skeleton dinâmico baseado no número de colunas visíveis
    renderSkeletons(colCount) {
        const cols = colCount ?? loadVisibleColumns().length;
        let html = '';
        for (let i = 0; i < 6; i++) {
            html += '<tr class="animate-pulse">';
            for (let c = 0; c < cols; c++) {
                html += '<td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded" style="width: 80%"></div></td>';
            }
            html += '</tr>';
        }
        return html;
    }
};

// ── Estado local do componente ───────────────────────────────────────
let _state = {
    firstDoc: null,
    lastDoc: null,
    currentPage: 0,
    currentDocs: [],
    filters: {},
    isLoading: false,
    initialized: false,
    visibleColumns: [],
    sortField: null,   // Firestore field para orderBy (ex: 'regex_confidence')
    sortDir: 'asc',    // 'asc' | 'desc'
};

// ── Renderiza header dinâmico ────────────────────────────────────────────────
function _renderHead() {
    const thead = document.getElementById('catalog-table-head');
    if (!thead) return;
    const cols = _state.visibleColumns.map(getColumn).filter(Boolean);
    thead.innerHTML = `<tr>${cols.map(c => {
        const sortable = !!c.sortField;
        const isActive = sortable && _state.sortField === c.sortField;
        const arrow = isActive
            ? (_state.sortDir === 'asc' ? ' ↑' : ' ↓')
            : (sortable ? ' <span class="text-slate-700">⇅</span>' : '');
        const baseCls = `py-3 px-4 text-[10px] uppercase tracking-widest font-bold ${isActive ? 'text-blue-300' : 'text-slate-500'}`;
        const stickyCls = c.sticky === 'left' ? 'sticky left-0 bg-slate-900 z-30' : '';
        const interactCls = sortable ? 'cursor-pointer hover:text-slate-200 transition-colors select-none' : '';
        const dataAttr = sortable ? `data-sort-field="${c.sortField}"` : '';
        return `<th class="${baseCls} ${stickyCls} ${interactCls}" ${dataAttr} style="min-width: ${c.minWidth || '120px'};">
            ${esc(c.label)}${arrow}
        </th>`;
    }).join('')}</tr>`;

    // Wire-up cliques de ordenação
    thead.querySelectorAll('th[data-sort-field]').forEach(th => {
        th.addEventListener('click', () => {
            const field = th.dataset.sortField;
            // Toggle: asc → desc → off
            if (_state.sortField === field) {
                if (_state.sortDir === 'asc') _state.sortDir = 'desc';
                else { _state.sortField = null; _state.sortDir = 'asc'; }
            } else {
                _state.sortField = field;
                _state.sortDir = 'asc';
            }
            _state.currentPage = 0;
            _renderHead();
            _loadPage(null, null);
        });
    });
}

window.initCatalogExplorer = async function () {
    const tableBody = document.getElementById('catalog-table-body');
    const prevBtn = document.getElementById('btn-catalog-prev');
    const nextBtn = document.getElementById('btn-catalog-next');
    const searchInput = document.getElementById('catalog-search-input');
    const searchField = document.getElementById('catalog-search-field');
    const filterClass = document.getElementById('catalog-filter-class');
    const filterControlled = document.getElementById('catalog-filter-controlled');
    const filterHighAlert = document.getElementById('catalog-filter-high-alert');
    const filterHospital = document.getElementById('catalog-filter-hospital');
    const filterAiRequired = document.getElementById('catalog-filter-ai-required');
    const filterNoPrice = document.getElementById('catalog-filter-no-price');
    const filterArchived      = document.getElementById('catalog-filter-archived');
        const filterDiscontinued  = document.getElementById('catalog-filter-discontinued');
    const filterProductType = document.querySelectorAll('input[name="catalog-product-type"]');
    const btnDrawerArchive = document.getElementById('btn-drawer-archive');
    const drawerArchiveLabel = document.getElementById('btn-drawer-archive-label');
    const countBadge = document.getElementById('catalog-count-badge');
    const frToggle = document.getElementById('btn-catalog-find-replace');
    const frBar = document.getElementById('catalog-find-replace-bar');
    const frExecute = document.getElementById('btn-fr-execute');
    const colsBtn = document.getElementById('btn-catalog-columns');
    const colsModal = document.getElementById('catalog-columns-modal');
    const colsClose = document.getElementById('btn-cols-close');
    const colsApply = document.getElementById('btn-cols-apply');
    const colsReset = document.getElementById('btn-cols-reset');
    const drawerEl = document.getElementById('catalog-drawer');
    const drawerBackdrop = document.getElementById('catalog-drawer-backdrop');
    const drawerClose         = document.getElementById('btn-drawer-close');
    const btnDetectDups       = document.getElementById('btn-detect-duplicates');
    const btnMarkDiscont      = document.getElementById('btn-mark-discontinued');

    if (!_state.initialized) {
        // Carrega preferências salvas e renderiza header
        _state.visibleColumns = loadVisibleColumns();
        _renderHead();
        tableBody.innerHTML = CatalogExplorerView.renderSkeletons(_state.visibleColumns.length);

        // Carrega filtros e total em paralelo
        const [total, classes] = await Promise.all([
            getCatalogCount(),
            getTherapeuticClasses()
        ]);

        if (total) countBadge.innerText = `TOTAL: ${total.toLocaleString()} MEDICAMENTOS`;

        filterClass.innerHTML = '<option value="all">Todas as Classes</option>' +
            classes.map(c => `<option value="${c}">${c}</option>`).join('');

        // ── Eventos de busca ────────────────────────────────────────────────
        let searchTimeout;
        const triggerSearch = () => {
            if (searchTimeout) clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                _state.filters = {
                    searchTerm: searchInput.value,
                    searchField: searchField.value,
                    therapeuticClass: filterClass.value,
                    controlledOnly: filterControlled.checked,
                    highAlertOnly: filterHighAlert.checked,
                    hospitalOnly: filterHospital.checked,
                    aiRequiredOnly: filterAiRequired.checked,
                    noPriceOnly: filterNoPrice.checked,
                    showArchived:      filterArchived.checked,
                    discontinuedOnly:  filterDiscontinued ? filterDiscontinued.checked : false,
                    productType: [...filterProductType].find(r => r.checked)?.value || 'all',
                };
                _state.currentPage = 0;
                _loadPage(null, null);
            }, 500);
        };

        searchInput.oninput = triggerSearch;
        searchField.onchange = triggerSearch;
        filterClass.onchange = triggerSearch;
        filterControlled.onchange = triggerSearch;
        filterHighAlert.onchange = triggerSearch;
        filterHospital.onchange = triggerSearch;
        filterAiRequired.onchange = triggerSearch;
        filterNoPrice.onchange = triggerSearch;
        filterArchived.onchange = triggerSearch;
        if (filterDiscontinued) filterDiscontinued.onchange = triggerSearch;
        filterProductType.forEach(r => r.addEventListener('change', triggerSearch));

        prevBtn.onclick = () => {
            if (_state.firstDoc) {
                _state.currentPage = Math.max(0, _state.currentPage - 1);
                _loadPage(_state.firstDoc, 'prev');
            }
        };

        nextBtn.onclick = () => {
            if (_state.lastDoc) {
                _state.currentPage++;
                _loadPage(_state.lastDoc, 'next');
            }
        };

        // ── Find-Replace ────────────────────────────────────────────────────
        frToggle.onclick = () => frBar.classList.toggle('hidden');

        // ── Detectar Duplicatas ─────────────────────────────────
        if (btnDetectDups) btnDetectDups.onclick = async () => {
            if (!confirm('Iniciar detecção de duplicatas no catálogo ativo? Este processo pode demorar alguns minutos.')) return;
            btnDetectDups.disabled = true;
            btnDetectDups.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Detectando…';
            try {
                const res = await callDetectDuplicates();
                if (window.showToast) window.showToast(
                    `Duplicatas detectadas: ${res.totalGroups} grupos, ${res.totalAffectedMeds} meds afetados.`, 'success');
                _loadPage(null, null);
            } catch (err) {
                if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
                else alert('Erro: ' + err.message);
            } finally {
                btnDetectDups.disabled = false;
                btnDetectDups.innerHTML = '<i data-lucide="copy-x" class="w-3.5 h-3.5"></i> Detectar Duplicatas';
                if (window.lucide) window.lucide.createIcons();
            }
        };

        // ── Marcar Descontinuados ────────────────────────────────
        if (btnMarkDiscont) btnMarkDiscont.onclick = async () => {
            const newVerId = window.prompt('ID da nova versão do catálogo (versão atual):');
            if (!newVerId || !newVerId.trim()) return;
            const oldVerId = window.prompt('ID da versão anterior (para comparar):');
            if (!oldVerId || !oldVerId.trim()) return;
            if (!confirm(`Comparar versão '${newVerId.trim()}' com '${oldVerId.trim()}' e marcar descontinuados?`)) return;
            btnMarkDiscont.disabled = true;
            btnMarkDiscont.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Processando…';
            try {
                const res = await callMarkDiscontinued(newVerId.trim(), oldVerId.trim());
                if (window.showToast) window.showToast(
                    `Concluído: ${res.discontinuedCount} descontinuados, ${res.newCount} novos.`, 'success');
                _loadPage(null, null);
            } catch (err) {
                if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
                else alert('Erro: ' + err.message);
            } finally {
                btnMarkDiscont.disabled = false;
                btnMarkDiscont.innerHTML = '<i data-lucide="ban" class="w-3.5 h-3.5"></i> Marcar Descontinuados';
                if (window.lucide) window.lucide.createIcons();
            }
        };

        frExecute.onclick = async () => {
            const field = document.getElementById('fr-field').value;
            const findStr = document.getElementById('fr-find').value;
            const replaceStr = document.getElementById('fr-replace').value;
            if (!findStr) return;
            if (!_state.currentDocs.length) return;

            frExecute.disabled = true;
            frExecute.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Aplicando…';
            if (window.lucide) window.lucide.createIcons();

            try {
                const changed = await findAndReplace(field, findStr, replaceStr, _state.currentDocs);
                _state.currentDocs.forEach(d => {
                    if (typeof d[field] === 'string' && d[field].includes(findStr)) {
                        d[field] = d[field].replaceAll(findStr, replaceStr);
                    }
                });
                _renderRows(_state.currentDocs);
                if (window.showToast) window.showToast(`${changed} documento(s) alterado(s).`, 'success');
                else alert(`${changed} documento(s) alterado(s).`);
            } catch (err) {
                console.error('[Find-Replace]', err);
                if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
            } finally {
                frExecute.disabled = false;
                frExecute.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i> Aplicar nos Visíveis';
                if (window.lucide) window.lucide.createIcons();
            }
        };

        // ── Modal de seletor de colunas ─────────────────────────────────────
        colsBtn.onclick = () => _openColumnsModal();
        colsClose.onclick = () => colsModal.classList.add('hidden');
        colsApply.onclick = () => {
            const checked = [...colsModal.querySelectorAll('input[data-col-id]:checked')]
                .map(cb => cb.dataset.colId);
            // Mantém ordem do COLUMN_SCHEMA para previsibilidade
            _state.visibleColumns = COLUMN_SCHEMA.map(c => c.id).filter(id => checked.includes(id));
            if (_state.visibleColumns.length === 0) _state.visibleColumns = [...DEFAULT_COLUMNS];
            saveVisibleColumns(_state.visibleColumns);
            _renderHead();
            if (_state.currentDocs.length) _renderRows(_state.currentDocs);
            colsModal.classList.add('hidden');
        };
        colsReset.onclick = () => {
            _state.visibleColumns = [...DEFAULT_COLUMNS];
            saveVisibleColumns(_state.visibleColumns);
            _renderHead();
            if (_state.currentDocs.length) _renderRows(_state.currentDocs);
            colsModal.classList.add('hidden');
        };
        // Fechar clicando no backdrop
        colsModal.addEventListener('click', (e) => {
            if (e.target === colsModal) colsModal.classList.add('hidden');
        });

        // ── Find-Replace Global: abrir modal ─────────────────────────────────
        document.getElementById('btn-fr-global').onclick = () => {
            const field = document.getElementById('fr-field').value;
            const findStr = document.getElementById('fr-find').value;
            const replaceStr = document.getElementById('fr-replace').value;
            if (!findStr) {
                if (window.showToast) window.showToast('Informe o texto a localizar.', 'warn');
                else alert('Informe o texto a localizar.');
                return;
            }
            _openFindReplaceGlobalModal(field, findStr, replaceStr);
        };
        document.getElementById('btn-frg-close').onclick = () => {
            document.getElementById('catalog-fr-global-modal').classList.add('hidden');
        };

        // ── Export CSV ──────────────────────────────────────────────────────
        document.getElementById('btn-catalog-export').onclick = () => _runExportCsv();

        // ── Drawer: fechamento ──────────────────────────────────────────────
        const closeDrawer = () => {
            drawerEl.classList.add('hidden');
            drawerBackdrop.classList.add('hidden');
        };
        drawerClose.onclick = closeDrawer;
        drawerBackdrop.onclick = closeDrawer;
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !drawerEl.classList.contains('hidden')) closeDrawer();
        });

        _state.initialized = true;
    }

    // Carga inicial
    _loadPage(null, null);
};

// ── Modal: popula checklist agrupado por categoria ───────────────────────────
function _openColumnsModal() {
    const modal = document.getElementById('catalog-columns-modal');
    const body = document.getElementById('catalog-columns-body');
    const counter = document.getElementById('catalog-cols-count');
    const visible = new Set(_state.visibleColumns);

    // Agrupa por COLUMN_SCHEMA[].group
    const groups = {};
    for (const col of COLUMN_SCHEMA) {
        if (!groups[col.group]) groups[col.group] = [];
        groups[col.group].push(col);
    }

    body.innerHTML = Object.entries(groups).map(([groupName, cols]) => `
        <div>
            <div class="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">${esc(groupName)}</div>
            <div class="grid grid-cols-2 gap-2">
                ${cols.map(c => `
                    <label class="flex items-center gap-2 cursor-pointer bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2 hover:border-slate-700 transition">
                        <input type="checkbox" data-col-id="${c.id}" ${visible.has(c.id) ? 'checked' : ''}
                            class="w-4 h-4 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-offset-slate-900 focus:ring-blue-500">
                        <span class="text-xs text-slate-300">${esc(c.label)}</span>
                    </label>
                `).join('')}
            </div>
        </div>
    `).join('');

    const updateCounter = () => {
        const n = body.querySelectorAll('input[data-col-id]:checked').length;
        counter.textContent = `${n} coluna(s) selecionada(s)`;
    };
    updateCounter();
    body.querySelectorAll('input[data-col-id]').forEach(cb => cb.addEventListener('change', updateCounter));

    modal.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
}

// ─────────────────────────────────────────────────────────────────────────────
// LOAD PAGE
// ─────────────────────────────────────────────────────────────────────────────
async function _loadPage(cursor, direction) {
    if (_state.isLoading) return;
    _state.isLoading = true;

    const tableBody = document.getElementById('catalog-table-body');
    const prevBtn = document.getElementById('btn-catalog-prev');
    const nextBtn = document.getElementById('btn-catalog-next');
    const pageInfo = document.getElementById('catalog-page-info');

    tableBody.innerHTML = CatalogExplorerView.renderSkeletons(_state.visibleColumns.length);
    prevBtn.classList.add('hidden');
    nextBtn.classList.add('hidden');

    try {
        const result = await fetchCatalogPage(
            { ..._state.filters, sortField: _state.sortField, sortDir: _state.sortDir },
            cursor, direction
        );
        _state.currentDocs = result.docs;
        _state.firstDoc = result.firstDoc;
        _state.lastDoc = result.lastDoc;

        if (!cursor && !direction) _state.currentPage = 0;

        if (result.docs.length === 0) {
            const cs = _state.visibleColumns.length || 1;
            tableBody.innerHTML = `<tr><td colspan="${cs}" class="py-20 text-center text-slate-500 italic">Nenhum medicamento encontrado para esta busca.</td></tr>`;
            pageInfo.textContent = '';
        } else {
            _renderRows(result.docs);

            const from = _state.currentPage * PAGE_SIZE + 1;
            const to = from + result.docs.length - 1;
            pageInfo.textContent = `${from}–${to} (página ${_state.currentPage + 1})`;

            if (_state.currentPage > 0) {
                prevBtn.classList.remove('hidden');
                prevBtn.classList.add('flex');
            }
            if (result.hasMore) {
                nextBtn.classList.remove('hidden');
                nextBtn.classList.add('flex');
            }
        }
    } catch (e) {
        console.error('Erro Catalog Explorer:', e);
        const cs = _state.visibleColumns.length || 1;
        tableBody.innerHTML = `<tr><td colspan="${cs}" class="py-20 text-center text-red-400 italic">Erro ao carregar dados. Verifique a conexão.</td></tr>`;
    } finally {
        _state.isLoading = false;
        if (window.lucide) window.lucide.createIcons();
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// RENDER ROWS — dinâmico, baseado em _state.visibleColumns
// ─────────────────────────────────────────────────────────────────────────────
function _renderRows(docs) {
    const tableBody = document.getElementById('catalog-table-body');
    tableBody.innerHTML = '';

    const cols = _state.visibleColumns.map(getColumn).filter(Boolean);

    docs.forEach((med, idx) => {
        const row = document.createElement('tr');
        row.className = "hover:bg-slate-900/50 transition-colors border-b border-slate-800/30 group cursor-pointer";

        row.innerHTML = cols.map(c => {
            const stickyCls = c.sticky === 'left'
                ? 'sticky left-0 bg-slate-950/95 z-10 group-hover:bg-slate-900/95'
                : '';
            const cellClass = `${c.cellClass || 'py-3 px-4 text-xs text-slate-300'} ${stickyCls}`;
            let content = '';
            try { content = c.render(med, idx) ?? ''; }
            catch (err) { console.warn(`Render col ${c.id}:`, err); content = ''; }
            return `<td class="${cellClass}" style="min-width: ${c.minWidth || '120px'};">${content}</td>`;
        }).join('');

        row.addEventListener('click', () => _openDrawer(med));

        tableBody.appendChild(row);
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAWER — detalhe completo do medicamento
// ─────────────────────────────────────────────────────────────────────────────
function _openDrawer(med) {
    const drawer = document.getElementById('catalog-drawer');
    const backdrop = document.getElementById('catalog-drawer-backdrop');
    const title = document.getElementById('drawer-title');
    const subtitle = document.getElementById('drawer-subtitle');
    const idEl = document.getElementById('drawer-id');
    const body = document.getElementById('drawer-body');

    title.textContent = med.name || '—';
    subtitle.textContent = [med.trade_name, med.default_manufacturer].filter(Boolean).join(' · ');
    idEl.textContent = `id: ${med.id || '—'}`;

    body.innerHTML = _renderDrawerBody(med);

    // Configura botão Arquivar / Restaurar
    const btnArchive = document.getElementById('btn-drawer-archive');
    const archiveLabel = document.getElementById('btn-drawer-archive-label');
    if (btnArchive) {
        btnArchive.dataset.docid = med.id;
        btnArchive.classList.remove('hidden', 'flex',
            'bg-rose-500/10', 'text-rose-400', 'border-rose-500/20',
            'bg-emerald-500/10', 'text-emerald-400', 'border-emerald-500/20');
        btnArchive.classList.add('flex');
        if (med.is_archived) {
            btnArchive.classList.add('bg-emerald-500/10', 'text-emerald-400', 'border-emerald-500/20');
            archiveLabel.textContent = 'Restaurar';
            btnArchive.title = 'Restaurar este medicamento';
        } else {
            btnArchive.classList.add('bg-rose-500/10', 'text-rose-400', 'border-rose-500/20');
            archiveLabel.textContent = 'Arquivar';
            btnArchive.title = 'Arquivar (soft-delete) este medicamento';
        }
        btnArchive.onclick = () => _handleArchiveToggle(med, btnArchive, archiveLabel);
    }

    // Configura botão de extração IA individual
    const btnAiExtract = document.getElementById('btn-drawer-ai-extract');
    if (btnAiExtract) {
        btnAiExtract.dataset.docid = med.id;
        // Reset completo: volta ao estado padrão violet independentemente do medicamento anterior
        btnAiExtract.disabled = false;
        btnAiExtract.className = 'flex text-xs font-bold px-3 py-1.5 rounded border transition items-center gap-1.5 bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20';
        const conf = med.ai_extraction?.overall_confidence;
        const hasAi = !!med.ai_extraction;
        btnAiExtract.innerHTML = hasAi
            ? `<i data-lucide="sparkles" class="w-3 h-3"></i> Reextrair IA${typeof conf === 'number' ? ` (${conf}%)` : ''}`
            : `<i data-lucide="sparkles" class="w-3 h-3"></i> Extrair IA`;
        btnAiExtract.classList.remove('hidden');
        btnAiExtract.onclick = () => _handleAiExtractSingle(med, btnAiExtract);
    }

    backdrop.classList.remove('hidden');
    drawer.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
}

async function _handleArchiveToggle(med, btn, labelEl) {
    const isArchived = med.is_archived;
    if (!isArchived) {
        const reason = window.prompt('Motivo do arquivamento (obrigatório):');
        if (!reason || !reason.trim()) return;
        try {
            btn.disabled = true;
            labelEl.textContent = 'Arquivando…';
            await archiveDocument(med.id, reason);
            med.is_archived = true;
            med.archived_reason = reason.trim();
            if (window.showToast) window.showToast('Medicamento arquivado.', 'success');
            _loadPage(null, null);
            document.getElementById('catalog-drawer').classList.add('hidden');
            document.getElementById('catalog-drawer-backdrop').classList.add('hidden');
        } catch (err) {
            if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
        } finally { btn.disabled = false; }
    } else {
        if (!confirm('Restaurar este medicamento para o catálogo ativo?')) return;
        try {
            btn.disabled = true;
            labelEl.textContent = 'Restaurando…';
            await unarchiveDocument(med.id);
            med.is_archived = false;
            if (window.showToast) window.showToast('Medicamento restaurado.', 'success');
            _loadPage(null, null);
            document.getElementById('catalog-drawer').classList.add('hidden');
            document.getElementById('catalog-drawer-backdrop').classList.add('hidden');
        } catch (err) {
            if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
        } finally { btn.disabled = false; }
    }
}

function _renderDrawerBody(med) {
    return `
        <div class="px-6 py-5 space-y-6">
            ${_drawerSection('Identificação', [
                ['Registro Anvisa', esc(med.registro_anvisa), 'mono'],
                ['EAN', Array.isArray(med.ean_list) && med.ean_list.length
                    ? med.ean_list.map(e => `<div class="font-mono">${esc(e)}</div>`).join('')
                    : '—'],
                ['SIGTAP', esc(med.sigtap_code), 'mono'],
            ])}

            ${_drawerSection('Decomposição (regex)', [
                ['Forma Farmacêutica', esc(med.form)],
                ['Concentração', esc(med.concentration)],
                ['Lista de concentrações', Array.isArray(med.concentration_list) && med.concentration_list.length
                    ? med.concentration_list.map(c => `<span class="inline-block bg-slate-800 text-slate-300 text-[10px] font-mono px-1.5 py-0.5 rounded mr-1 mb-1">${esc(c)}</span>`).join('')
                    : '—'],
                ['Volume Unitário', esc(med.unit_volume), 'mono'],
                ['Fator Embalagem', med.package_factor ?? '—'],
                ['Embalagem (siglas)', Array.isArray(med.packaging_acronyms) && med.packaging_acronyms.length
                    ? med.packaging_acronyms.join(', ')
                    : '—'],
                ['Embalagem (expandida)', Array.isArray(med.packaging_expanded) && med.packaging_expanded.length
                    ? med.packaging_expanded.join(', ')
                    : '—'],
                ['Apresentação (raw)', esc(med.presentation), 'wrap'],
            ])}

            ${_drawerSection('Substâncias', [
                ['Composto?', med.is_compound
                    ? '<span class="text-violet-400 font-bold">Sim</span>'
                    : '<span class="text-slate-500">Não</span>'],
                ['Substâncias detalhadas', Array.isArray(med.substances_detailed) && med.substances_detailed.length
                    ? med.substances_detailed.map(s => `
                        <div class="bg-slate-800/60 border border-slate-700/50 rounded-lg px-3 py-1.5 mb-1.5">
                            <div class="text-slate-200">${esc(s.name)}</div>
                            ${s.dosage ? `<div class="text-[10px] text-slate-400 font-mono mt-0.5">${esc(s.dosage)}</div>` : ''}
                        </div>`).join('')
                    : '—'],
            ])}

            ${_drawerSection('Classificação', [
                ['Classe Terapêutica', esc(med.therapeutic_class)],
                ['Código ATC', esc(med.atc_code) || '—', 'mono'],
                ['DCB', med.dcb_code ? `${esc(med.dcb_code)} — ${esc(med.dcb_name)}` : '—', 'mono'],
                ['Tarja / Controle', med.control_type
                    ? `<span class="bg-red-500/10 text-red-400 border border-red-500/20 text-[10px] font-bold px-2 py-0.5 rounded">${esc(med.control_type)}</span>`
                    : '—'],
                ['Lista PIS/COFINS', esc(med.tax_list_type)],
                ['Alto Risco', med.is_high_alert
                    ? '<span class="bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold px-2 py-0.5 rounded">⚠ ALTO RISCO</span>'
                    : '<span class="text-slate-500">Não</span>'],
                ['Uso Hospitalar', med.hospital_only
                    ? '<span class="bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-bold px-2 py-0.5 rounded">HOSP</span>'
                    : '<span class="text-slate-500">Não</span>'],
            ])}

            ${_drawerSection('Preço', [
                ['PF (sem impostos)', typeof med.base_cost === 'number' ? `R$ ${fmtBRL(med.base_cost)}` : '—', 'mono'],
                ['PF (raw)', esc(med.base_cost_raw), 'mono'],
                ['PMVG', typeof med.govt_max_price === 'number' ? `R$ ${fmtBRL(med.govt_max_price)}` : '—', 'mono'],
            ])}

            ${_drawerSection('Qualidade & Auditoria', [
                ['Confiança Regex', typeof med.regex_confidence === 'number'
                    ? `<span class="font-mono font-bold ${med.regex_confidence >= 80 ? 'text-emerald-400' : med.regex_confidence >= 60 ? 'text-amber-400' : 'text-rose-400'}">${med.regex_confidence}%</span>`
                    : '—'],
                ['Requer IA', med.ai_required
                    ? '<span class="bg-violet-500/10 text-violet-400 border border-violet-500/20 text-[10px] font-bold px-2 py-0.5 rounded">SIM</span>'
                    : '<span class="text-slate-500">Não</span>'],
                ['IA Aprovada', med.ai_extraction?.approved
                    ? '<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2 py-0.5 rounded">SIM</span>'
                    : '<span class="text-slate-500">Não</span>'],
                ['Padronizada', med.is_standardized
                    ? '<span class="text-emerald-400 font-bold">Sim</span>'
                    : '<span class="text-slate-500">Não</span>'],
                ['Atualizado em', fmtDate(med.updated_at), 'mono'],
            ])}

            ${med.ai_extraction ? _renderAiSection(med.ai_extraction) : '<div id="drawer-ai-section"></div>'}

            ${_renderArchivedSection(med)}

            <details class="bg-slate-800/40 border border-slate-700/40 rounded-xl">
                <summary class="px-4 py-3 cursor-pointer text-xs font-bold text-slate-400 flex items-center gap-2">
                    <i data-lucide="braces" class="w-3.5 h-3.5"></i>
                    JSON Completo
                </summary>
                <div class="px-4 pb-4 pt-1">
                    <pre class="text-[10px] text-slate-400 bg-slate-950/60 p-3 rounded-lg overflow-x-auto custom-scrollbar font-mono leading-relaxed">${esc(JSON.stringify(med, _drawerJsonReplacer, 2))}</pre>
                </div>
            </details>
        </div>
    `;
}

// Renderiza a seção de arquivamento no drawer (só aparece se o doc estiver arquivado)
function _renderArchivedSection(med) {
    if (!med.is_archived && !med.archived_at) return '';
    return _drawerSection('Arquivamento', [
        ['Status', '<span class="bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold px-2 py-0.5 rounded">ARQUIVADO</span>'],
        ['Motivo', esc(med.archived_reason) || '—'],
        ['Arquivado em', fmtDate(med.archived_at) || '—', 'mono'],
        ['Arquivado por', esc(med.archived_by_email) || '—', 'mono'],
        ['Restaurado em', fmtDate(med.restored_at) || '—', 'mono'],
    ]);
}

// ─────────────────────────────────────────────────────────────────────────────
// SEÇÃO IA — renderização isolada para permitir update in-place pós-extração
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Renderiza o bloco <details> de extração IA com id="drawer-ai-section".
 * Chamado por _renderDrawerBody e por _handleAiExtractSingle (via outerHTML).
 */
function _renderAiSection(aiEx) {
    if (!aiEx) return '<div id="drawer-ai-section"></div>';
    const conf = aiEx.overall_confidence;
    const confBadge = typeof conf === 'number'
        ? `<span class="ml-auto font-mono font-bold ${conf >= 80 ? 'text-emerald-400' : 'text-amber-400'}">${conf}%</span>`
        : '';
    return `
        <details id="drawer-ai-section" class="bg-violet-500/5 border border-violet-500/20 rounded-xl" open>
            <summary class="px-4 py-3 cursor-pointer text-xs font-bold text-violet-300 flex items-center gap-2">
                <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
                Extração IA (Gemini)
                ${confBadge}
            </summary>
            <div class="px-4 pb-4 pt-1">
                <pre class="text-[10px] text-slate-300 bg-slate-950/60 p-3 rounded-lg overflow-x-auto custom-scrollbar font-mono leading-relaxed">${esc(JSON.stringify(aiEx, null, 2))}</pre>
            </div>
        </details>
    `;
}

/**
 * Handler do botão "Extrair IA" / "Reextrair IA" no drawer.
 * Chama extractSingleMedication, atualiza med in-memory e re-renderiza a seção IA.
 *
 * Estados do botão:
 *   loading  → spinner cinza, desabilitado
 *   success  → volta a violet com "(XX%)" no label
 *   error    → toast vermelho, volta ao label anterior
 */
async function _handleAiExtractSingle(med, btn) {
    const { versionId, isLegacy } = getActiveVersionInfo();
    if (isLegacy || !versionId) {
        if (window.showToast) window.showToast('Extração IA não disponível em catálogo legado.', 'warn');
        return;
    }

    // Helper: atualiza classe + innerHTML do botão em um passo
    const setBtn = (state, conf) => {
        if (state === 'loading') {
            btn.disabled = true;
            btn.className = 'flex text-xs font-bold px-3 py-1.5 rounded border items-center gap-1.5 bg-slate-700/40 text-slate-500 border-slate-600/30 cursor-not-allowed';
            btn.innerHTML = '<i data-lucide="loader-2" class="w-3 h-3 animate-spin"></i> Extraindo…';
        } else if (state === 'success') {
            btn.disabled = false;
            btn.className = 'flex text-xs font-bold px-3 py-1.5 rounded border transition items-center gap-1.5 bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20';
            btn.innerHTML = `<i data-lucide="sparkles" class="w-3 h-3"></i> Reextrair IA (${conf}%)`;
        } else {
            // reset / error
            btn.disabled = false;
            btn.className = 'flex text-xs font-bold px-3 py-1.5 rounded border transition items-center gap-1.5 bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20';
            const existingConf = med.ai_extraction?.overall_confidence;
            btn.innerHTML = med.ai_extraction
                ? `<i data-lucide="sparkles" class="w-3 h-3"></i> Reextrair IA${typeof existingConf === 'number' ? ` (${existingConf}%)` : ''}`
                : '<i data-lucide="sparkles" class="w-3 h-3"></i> Extrair IA';
        }
        if (window.lucide) window.lucide.createIcons();
    };

    setBtn('loading');

    try {
        const result = await callExtractSingleMedication(versionId, med.id);
        const conf = typeof result.confidence === 'number' ? result.confidence : 0;

        // Atualiza objeto med in-memory com os dados retornados
        med.ai_extraction = {
            form:               { value: result.form || null,               confidence: conf, source: 'gemini-single' },
            concentration:      { value: result.concentration || null,      confidence: conf, source: 'gemini-single' },
            concentration_list: Array.isArray(result.concentration_list) ? result.concentration_list : [],
            unit_volume:        { value: result.unit_volume || null,        confidence: conf, source: 'gemini-single' },
            package_factor:     { value: result.package_factor ?? 1,       confidence: conf, source: 'gemini-single' },
            substances:         Array.isArray(result.substances) ? result.substances : [],
            overall_confidence: conf,
            approved:           false,
            extracted_at:       new Date().toISOString(),
        };

        // Re-renderiza a seção IA no drawer (mantém o drawer aberto)
        const aiSection = document.getElementById('drawer-ai-section');
        if (aiSection) {
            aiSection.outerHTML = _renderAiSection(med.ai_extraction);
            if (window.lucide) window.lucide.createIcons();
        }

        setBtn('success', conf);

        if (window.showToast) window.showToast(
            `IA extraída: "${result.form || '—'}" · ${conf}% confiança.`, 'success');

    } catch (err) {
        console.error('[AI Single]', err);
        setBtn('reset');
        if (window.showToast) window.showToast(
            'Erro na extração IA: ' + (err.message || 'desconhecido'), 'error');
    }
}

// Substitui Firestore Timestamps por ISO strings no JSON.stringify
function _drawerJsonReplacer(_, v) {
    if (v && typeof v === 'object' && typeof v.toDate === 'function') {
        try { return v.toDate().toISOString(); } catch { return String(v); }
    }
    return v;
}

// ─────────────────────────────────────────────────────────────────────────────
// FIND-REPLACE GLOBAL — fluxo em 3 etapas (preview → confirmar → executar)
// ─────────────────────────────────────────────────────────────────────────────
function _openFindReplaceGlobalModal(field, findStr, replaceStr) {
    const modal = document.getElementById('catalog-fr-global-modal');
    const body = document.getElementById('frg-body');

    // Etapa 1: confirmação de scan + cabeçalho com inputs read-only
    body.innerHTML = `
        <div class="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
            <div class="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">Operação</div>
            <div class="grid grid-cols-3 gap-3 text-xs">
                <div>
                    <div class="text-slate-500 mb-0.5">Campo</div>
                    <div class="text-slate-200 font-mono">${esc(field)}</div>
                </div>
                <div>
                    <div class="text-slate-500 mb-0.5">Localizar</div>
                    <div class="text-rose-400 font-mono break-all">${esc(findStr)}</div>
                </div>
                <div>
                    <div class="text-slate-500 mb-0.5">Substituir por</div>
                    <div class="text-emerald-400 font-mono break-all">${esc(replaceStr) || '<span class="text-slate-600">(vazio)</span>'}</div>
                </div>
            </div>
        </div>

        <div id="frg-stage" class="space-y-3">
            <button id="btn-frg-preview" class="w-full px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2">
                <i data-lucide="search" class="w-4 h-4"></i> Visualizar matches no catálogo inteiro
            </button>
            <p class="text-[11px] text-slate-500 text-center">Vai varrer todos os ~24k documentos da coleção. Pode levar 10-30 segundos.</p>
        </div>
    `;

    if (window.lucide) window.lucide.createIcons();
    modal.classList.remove('hidden');

    document.getElementById('btn-frg-preview').onclick = () =>
        _runFindReplacePreview(field, findStr, replaceStr);
}

async function _runFindReplacePreview(field, findStr, replaceStr) {
    const stage = document.getElementById('frg-stage');
    stage.innerHTML = `
        <div class="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
            <div class="flex items-center gap-3 mb-3">
                <i data-lucide="loader-2" class="w-4 h-4 text-blue-400 animate-spin"></i>
                <span class="text-sm text-slate-200 font-bold">Varrendo coleção…</span>
            </div>
            <div class="bg-slate-800 rounded-full h-2 overflow-hidden">
                <div id="frg-progress" class="bg-blue-500 h-full transition-all" style="width: 0%"></div>
            </div>
            <p id="frg-progress-text" class="text-[10px] text-slate-500 mt-2 font-mono">0 / ?</p>
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    const progressBar = document.getElementById('frg-progress');
    const progressText = document.getElementById('frg-progress-text');

    try {
        const result = await previewFindReplaceGlobal(field, findStr, (scanned, total) => {
            const pct = total ? Math.min(100, Math.round((scanned / total) * 100)) : 0;
            progressBar.style.width = pct + '%';
            progressText.textContent = `${scanned.toLocaleString()} / ${total.toLocaleString()} documentos varridos`;
        });

        _showPreviewResults(field, findStr, replaceStr, result);
    } catch (err) {
        stage.innerHTML = `
            <div class="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-rose-300 text-sm">
                <strong>Erro:</strong> ${esc(err.message || String(err))}
            </div>
        `;
    }
}

function _showPreviewResults(field, findStr, replaceStr, result) {
    const stage = document.getElementById('frg-stage');

    if (result.totalMatches === 0) {
        stage.innerHTML = `
            <div class="bg-slate-800/40 border border-slate-700 rounded-xl p-6 text-center">
                <i data-lucide="info" class="w-8 h-8 text-slate-500 mx-auto mb-2"></i>
                <p class="text-sm text-slate-300">Nenhum documento contém "<span class="text-rose-400 font-mono">${esc(findStr)}</span>" no campo <span class="font-mono">${esc(field)}</span>.</p>
            </div>
        `;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    const samplesHtml = result.samples.map(s => {
        const newVal = s.oldValue.replaceAll(findStr, replaceStr);
        return `
            <div class="bg-slate-950/40 border border-slate-800 rounded-lg p-3 text-xs">
                <div class="text-[10px] text-slate-500 font-mono mb-1">${esc(s.id)} — ${esc(s.name)}</div>
                <div class="grid grid-cols-2 gap-3">
                    <div class="text-rose-400/90 font-mono break-all">${_highlightDiff(s.oldValue, findStr, 'rose')}</div>
                    <div class="text-emerald-400/90 font-mono break-all">${_highlightDiff(newVal, replaceStr, 'emerald')}</div>
                </div>
            </div>`;
    }).join('');

    stage.innerHTML = `
        <div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
            <div class="flex items-center gap-2 mb-2">
                <i data-lucide="check-circle-2" class="w-5 h-5 text-blue-400"></i>
                <span class="text-sm font-bold text-blue-300">Pré-visualização pronta</span>
            </div>
            <div class="text-xs text-slate-300 space-y-1">
                <div><strong class="text-white text-base">${result.totalMatches.toLocaleString()}</strong> documento(s) serão alterados</div>
                <div class="text-slate-500">${result.totalScanned.toLocaleString()} documentos varridos no total</div>
            </div>
        </div>

        <div>
            <div class="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-2">Amostras (até 20)</div>
            <div class="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pr-2">
                ${samplesHtml}
            </div>
        </div>

        <div class="bg-rose-500/5 border border-rose-500/30 rounded-xl p-4 space-y-3">
            <div class="flex items-start gap-2 text-xs text-rose-200">
                <i data-lucide="alert-triangle" class="w-4 h-4 text-rose-400 shrink-0 mt-0.5"></i>
                <span>Esta operação é <strong>irreversível</strong>. Para confirmar, digite <code class="bg-slate-950 text-rose-300 px-1.5 py-0.5 rounded font-mono">CONFIRMAR</code> abaixo:</span>
            </div>
            <input id="frg-confirm-input" type="text" placeholder="Digite CONFIRMAR" autocomplete="off"
                class="w-full bg-slate-950 border border-rose-500/30 rounded-lg px-3 py-2 text-sm text-white font-mono focus:border-rose-500 outline-none">
            <button id="btn-frg-execute" disabled
                class="w-full px-4 py-3 bg-rose-600 hover:bg-rose-500 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2">
                <i data-lucide="zap" class="w-4 h-4"></i> Executar substituição em ${result.totalMatches.toLocaleString()} doc(s)
            </button>
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    const input = document.getElementById('frg-confirm-input');
    const btn = document.getElementById('btn-frg-execute');
    input.oninput = () => {
        btn.disabled = input.value.trim() !== 'CONFIRMAR';
    };
    btn.onclick = () => _runFindReplaceExecute(field, findStr, replaceStr, result.allMatches);
}

function _highlightDiff(text, term, color) {
    if (!term || typeof text !== 'string') return esc(text);
    const safe = esc(text);
    const safeTerm = esc(term);
    if (!safeTerm) return safe;
    const re = new RegExp(safeTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    return safe.replace(re, `<span class="bg-${color}-500/20 text-${color}-200 px-0.5 rounded">${safeTerm}</span>`);
}

async function _runFindReplaceExecute(field, findStr, replaceStr, allMatches) {
    const stage = document.getElementById('frg-stage');
    stage.innerHTML = `
        <div class="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
            <div class="flex items-center gap-3 mb-3">
                <i data-lucide="loader-2" class="w-4 h-4 text-rose-400 animate-spin"></i>
                <span class="text-sm text-slate-200 font-bold">Aplicando substituição…</span>
            </div>
            <div class="bg-slate-800 rounded-full h-2 overflow-hidden">
                <div id="frg-exec-progress" class="bg-rose-500 h-full transition-all" style="width: 0%"></div>
            </div>
            <p id="frg-exec-text" class="text-[10px] text-slate-500 mt-2 font-mono">0 / ${allMatches.length.toLocaleString()}</p>
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    const progressBar = document.getElementById('frg-exec-progress');
    const progressText = document.getElementById('frg-exec-text');

    try {
        const { affectedCount, runId } = await executeFindReplaceGlobal(
            field, findStr, replaceStr, allMatches,
            (applied, total) => {
                const pct = total ? Math.round((applied / total) * 100) : 0;
                progressBar.style.width = pct + '%';
                progressText.textContent = `${applied.toLocaleString()} / ${total.toLocaleString()}`;
            }
        );

        stage.innerHTML = `
            <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-6 text-center space-y-2">
                <i data-lucide="check-circle-2" class="w-10 h-10 text-emerald-400 mx-auto"></i>
                <h4 class="text-base font-bold text-emerald-300">Substituição concluída</h4>
                <p class="text-sm text-slate-300"><strong class="text-white">${affectedCount.toLocaleString()}</strong> documento(s) atualizado(s)</p>
                <p class="text-[10px] text-slate-500 font-mono">Auditoria em etl_runs/${esc(runId)}</p>
                <button onclick="document.getElementById('catalog-fr-global-modal').classList.add('hidden'); window.location.reload();"
                    class="mt-3 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition">
                    Recarregar tabela
                </button>
            </div>
        `;
        if (window.lucide) window.lucide.createIcons();
    } catch (err) {
        stage.innerHTML = `
            <div class="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-rose-300 text-sm">
                <strong>Erro durante execução:</strong> ${esc(err.message || String(err))}
                <p class="text-[10px] text-rose-400/70 mt-2">Verifique etl_runs para o estado parcial.</p>
            </div>
        `;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT CSV — varre filtros atuais, monta CSV com colunas visíveis e baixa.
// ─────────────────────────────────────────────────────────────────────────────
async function _runExportCsv() {
    const btn = document.getElementById('btn-catalog-export');
    const original = btn.innerHTML;
    btn.disabled = true;

    try {
        // Monta colunas a exportar a partir das visíveis no momento
        const cols = _state.visibleColumns.map(getColumn).filter(Boolean).map(c => ({
            id: c.id,
            label: c.label,
            getValue: (med) => _columnCsvValue(c, med, 0),
        }));
        if (!cols.length) {
            if (window.showToast) window.showToast('Nenhuma coluna selecionada para exportar.', 'warn');
            return;
        }

        btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Exportando…`;
        if (window.lucide) window.lucide.createIcons();

        const filters = { ..._state.filters, sortField: _state.sortField, sortDir: _state.sortDir };
        const csv = await exportFilteredToCsv(filters, cols, (scanned, total) => {
            const pct = total ? Math.round((scanned / total) * 100) : 0;
            btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> ${pct}% (${scanned.toLocaleString()})`;
            if (window.lucide) window.lucide.createIcons();
        });

        // Download
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        a.download = `catalogo-cmed-${ts}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        if (window.showToast) window.showToast('Exportação concluída.', 'success');
    } catch (err) {
        console.error('[Export CSV]', err);
        if (window.showToast) window.showToast('Erro ao exportar: ' + err.message, 'error');
        else alert('Erro ao exportar: ' + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = original;
        if (window.lucide) window.lucide.createIcons();
    }
}

function _drawerSection(title, rows) {
    const items = rows.map(([label, value, mod]) => {
        const monoClass = mod === 'mono' ? 'font-mono' : '';
        const wrapClass = mod === 'wrap' ? 'whitespace-pre-wrap' : '';
        const valHtml = (value === '' || value === null || value === undefined)
            ? '<span class="text-slate-600">—</span>'
            : value;
        return `
            <div class="grid grid-cols-[140px_1fr] gap-3 py-2 border-b border-slate-800/40 last:border-0">
                <div class="text-[10px] uppercase tracking-wider text-slate-500 font-bold pt-0.5">${esc(label)}</div>
                <div class="text-xs text-slate-200 ${monoClass} ${wrapClass}">${valHtml}</div>
            </div>
        `;
    }).join('');
    return `
        <section>
            <h4 class="text-[10px] uppercase tracking-widest font-bold text-blue-400 mb-2">${esc(title)}</h4>
            <div class="bg-slate-950/40 border border-slate-800 rounded-xl px-4 py-2">
                ${items}
            </div>
        </section>
    `;
}
