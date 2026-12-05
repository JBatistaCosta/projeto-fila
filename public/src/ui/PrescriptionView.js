// src/ui/PrescriptionView.js

import { cpfParaExibir } from '../utils/pacientesMedico.js';
import { linhasEmitente } from '../utils/cabecalhoLocal.js';
import { PrintUtils } from './PrintUtils.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { PRESC_UNITS } from '../utils/prescUnits.js';
import { medDisplayLines, NOME_RECEITA } from '../utils/medDisplay.js';
import { getReceitaBadge } from '../utils/controlType.js';
import { formatCid } from '../utils/cid10.js';
import { isAnabolizante } from '../utils/receitaRules.js';
import { paginateItems, maxMedsPorFolha } from '../utils/printPagination.js';

// Botão que abre a matriz de seleção (unidade do Total) e opção dentro da matriz (comportamento em MatrixPicker.js)
const posPicker = (kind, placeholder, size = 'px-2 py-1 text-xs font-bold') =>
    `<button type="button" class="pos-chip ${size} rounded border transition bg-white text-gray-700 border-gray-300 hover:bg-blue-50" data-pos-picker="${kind}" data-placeholder="${esc(placeholder)}" aria-expanded="false"><span data-pos-picker-label>${esc(placeholder)}</span> ▾</button>`;
const posOption = (kind, value, label) =>
    `<button type="button" class="pos-chip px-2 py-1.5 rounded border text-xs font-bold transition bg-white text-gray-700 border-gray-300 hover:bg-blue-50" data-pos-option="${kind}" data-value="${esc(value)}">${esc(label)}</button>`;
const posMatrix = (kind, options, extra = '') =>
    `<div data-pos-matrix="${kind}" class="hidden ${extra} gap-1 p-1 bg-white border border-gray-200 rounded" style="grid-template-columns:repeat(7,minmax(0,1fr))">${options.map(o => posOption(kind, o.value, o.label)).join('')}</div>`;

/** Nome na receita impressa: título, apresentação em itálico (menor) e, em linha abaixo, as substâncias (menor). */
/**
 * CSS da folha impressa (2 vias lado a lado, A4 paisagem). Fica numa constante porque a paginação mede a altura real das
 * folhas num iframe escondido com este mesmo CSS (ver `createHeightMeasurer`).
 */
const PRINT_CSS = `
                    @page { size: A4 landscape; margin: 0; }
                    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    body { margin: 0; padding: 0; background-color: #eee; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 10pt; color: #000; }
                    .sheet { background: white; width: 297mm; height: 210mm; display: flex; position: relative; margin: 0 auto 20px auto; box-shadow: 0 0 10px rgba(0,0,0,0.1); }
                    @media print { body { background: none; margin: 0; } .sheet { margin: 0; box-shadow: none; page-break-after: always; } .sheet:last-child { page-break-after: auto; } }
                    .via { width: 50%; height: 100%; padding: 8mm 10mm; display: flex; flex-direction: column; position: relative; }
                    .cut-line { position: absolute; left: 50%; top: 0; bottom: 0; border-left: 1px dashed #ccc; }
                    
                    /* Header & Footer */
                    .header-container { display: flex; flex-direction: column; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
                    .header-top { display: flex; justify-content: space-between; align-items: center; width: 100%; }
                    .header-logo { height: 40px; width: auto; max-width: 100px; object-fit: contain; }
                    .header-text { text-align: center; line-height: 1.1; flex: 1; padding: 0 5px; }
                    .header-mantenedora { font-size: 8pt; text-transform: uppercase; color: #444; margin-bottom: 2px; }
                    .header-hospital { font-size: 10pt; font-weight: 900; text-transform: uppercase; color: #000; text-align: center; margin-top: 4px; }
                    .rx-title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #000; padding-left: 6px; margin-bottom: 10px; color: #000; display: flex; justify-content: space-between; align-items: baseline; }
                    .rx-note { font-size: 7.5pt; font-style: italic; color: #444; margin: -6px 0 8px 10px; }
                    .rx-subtitle { font-size: 7pt; font-weight: normal; color: #555; text-transform: none; }
                    .section-label { font-size: 7.5pt; font-weight: bold; color: #36454F; text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.5px; }
                    .data-box { border: 1px solid #000; border-radius: 4px; padding: 5px 6px; margin-bottom: 8px; font-size: 9pt; background-color: #fff; line-height: 1.3; }
                    
                    /* PRESCRIÇÃO */
                    .prescription-wrapper { flex: 1; display: flex; flex-direction: column; }
                    .prescription-border { border: 1px solid #000; border-radius: 4px; padding: 10px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
                    
                    /* ITENS DA LISTA */
                    .med-item-container { margin-bottom: 14px; page-break-inside: avoid; }
                    
                    /* ITEM NUMERADO: número, nome da medicação (1ª linha), pontilhado e total ficam na MESMA linha (baseline da 1ª linha);
                       o princípio ativo e a apresentação continuam abaixo, dentro de .med-name */
                    .med-line { display: flex; align-items: baseline; font-weight: bold; font-size: 10pt; width: 100%; }
                    .med-num { margin-right: 5px; min-width: 20px; }
                    .med-name { flex: 0 1 auto; min-width: 0; white-space: pre-wrap; max-width: 64%; line-height: 1.2; } /* Suporte Multilinha; encolhe e quebra linha em vez de empurrar o total para fora da caixa (formas longas: "liberação prolongada") */
                    .med-pres { font-style: italic; font-weight: normal; font-size: 8pt; }
                    .med-subst { display: block; font-weight: normal; font-size: 8pt; line-height: 1.2; }
                    .med-dots { flex-grow: 1; min-width: 12px; border-bottom: 1px dotted #000; margin: 0 4px; } /* sem deslocamento: o pontilhado fica na base (baseline) da linha do nome, como o tracejado de um sumário */
                    .med-qty { flex-shrink: 0; white-space: nowrap; }
                    .med-instruction { display: block; font-size: 9pt; margin-top: 2px; color: #000; margin-left: 25px; font-weight: normal; text-align: justify; white-space: pre-wrap; line-height: 1.3; }
                    
                    /* ITEM OBSERVAÇÃO */
                    /* .obs-line { margin-top: 0px; margin-bottom: 0px; font-size: 9pt; color: #000; padding-left: 0px; border-left: 0px solid #ccc; white-space: pre-wrap; line-height: 1.3; } */
                    .obs-line { display: flex; align-items: flex-end; font-weight: bold; font-size: 9pt; margin-top: 0px; color: #000; margin-left: 25px; font-weight: normal; text-align: justify; white-space: pre-wrap; line-height: 1.3; }
                    .obs-title { font-weight: bold; font-size: 8pt; text-transform: uppercase; margin-bottom: 0px; display:block; color: #444; white-space: pre-wrap; }

                    /* ASSINATURA */
                    .signature-area { margin-top: 20px; text-align: center; }
                    .signature-line { border-top: 1px solid #000; width: 60%; margin: 0 auto 4px auto; }
                    .location-date { margin-top: 4px; font-size: 9pt; }
                    
                    .verify-box { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 7pt; color: #333; }
                    .verify-qr { width: 20mm; height: 20mm; }
                    .verify-text { word-break: break-all; line-height: 1.35; }
                    .verify-sign { color: #000; }
                    .verify-none { margin-top: 4px; font-size: 7pt; color: #666; text-align: center; border: 1px dashed #bbb; padding: 2px; }
                    .system-footer { margin-top: 5px; padding-top: 3px; border-top: 1px dashed #999; font-size: 7pt; color: #555; display: flex; justify-content: space-between; }
                    
                    .special-footer { display: flex; border: 1px solid #000; margin-top: auto; margin-bottom: 10px; font-size: 8pt; height: 120px; }
                    .sf-col { width: 50%; padding: 5px; display: flex; flex-direction: column; justify-content: space-between; }
                    .sf-col:first-child { border-right: 1px solid #000; }
                    .sf-title { font-weight: bold; text-align: center; margin-bottom: 5px; display: block; background: #ddd; font-size: 7pt; }
                    .sf-line { border-bottom: 1px solid #ccc; height: 14px; margin-bottom: 4px; display: flex; align-items: flex-end; }
                    .sf-label { margin-right: 5px; font-weight: bold; font-size: 7pt; }

                    /* Modo compacto: usado só quando reduz o nº de folhas (muitos medicamentos). Mesmo conteúdo, espaçamento menor. */
                    .sheet.compact .via { padding: 6mm 9mm; }
                    .sheet.compact .header-container { padding-bottom: 3px; margin-bottom: 5px; }
                    .sheet.compact .header-logo { height: 28px; }
                    .sheet.compact .header-hospital { margin-top: 2px; }
                    .sheet.compact .rx-title { margin-bottom: 6px; }
                    .sheet.compact .data-box { padding: 3px 5px; margin-bottom: 4px; line-height: 1.2; }
                    .sheet.compact .prescription-border { padding: 6px 8px; }
                    .sheet.compact .med-item-container { margin-bottom: 5px; }
                    .sheet.compact .med-instruction { margin-top: 1px; line-height: 1.2; }
                    .sheet.compact .signature-area { margin-top: 6px; }
                    .sheet.compact .signature-area > div:first-child { height: 8px !important; }
                    .sheet.compact .location-date { margin-top: 2px; }
                    .sheet.compact .verify-qr { width: 15mm; height: 15mm; }
                    .sheet.compact .verify-box { margin-top: 2px; }
                    .sheet.compact .system-footer { margin-top: 3px; }
`;

/**
 * Medidor de altura: devolve `{ fits(viaHtml), dispose() }`, ou `null` sem DOM (testes em Node): nesse caso só vale o
 * limite de medicamentos por folha. `fits` diz se uma via cabe na folha, com 3 mm de folga para diferenças entre a tela
 * e o motor de impressão.
 */
function createHeightMeasurer(css) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function' || !document.body) return null;
    let iframe = null;
    try {
        iframe = document.createElement('iframe');
        iframe.setAttribute('aria-hidden', 'true');
        iframe.tabIndex = -1;
        iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:297mm;height:210mm;border:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(iframe);
        const d = iframe.contentDocument;
        if (!d) { iframe.remove(); return null; }
        d.open();
        d.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${css}\n.sheet{height:calc(210mm - 3mm) !important;margin:0 !important;box-shadow:none !important}</style></head><body></body></html>`);
        d.close();
        return {
            fits(viaHtml, compact = false) {
                d.body.innerHTML = `<div class="sheet${compact ? ' compact' : ''}">${viaHtml}</div>`;
                const via = d.querySelector('.via');
                return !via || via.scrollHeight <= via.clientHeight + 1;
            },
            dispose() { iframe.remove(); },
        };
    } catch (_) {
        iframe?.remove?.();
        return null;
    }
}

function printNameHtml(item) {
    // Receita impressa: mesmo layout da tela (NOME_RECEITA): "Donaren 50 mg" + forma, sem quantidade por embalagem
    const l = medDisplayLines(item.display, item.name, NOME_RECEITA);
    return esc(l.title)
        + (l.presentation ? ` <span class="med-pres">${esc(l.presentation)}</span>` : '')
        + (l.substances ? `<span class="med-subst">${esc(l.substances)}</span>` : '');
}

/** Selos do item na lista da tela: tipo de receita (código da lista ou nome), alto risco e uso hospitalar. */
function itemBadgesHtml(item) {
    const cat = item.catalog;
    if (!cat) return '';
    const cls = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border';
    const out = [];
    const tipo = getReceitaBadge(cat.control_type || '', cat.therapeutic_class || '');
    out.push(`<span class="${cls} ${esc(tipo.cls)}" title="${esc(tipo.title)}">${esc(tipo.text)}</span>`);
    if (cat.is_high_alert) out.push(`<span class="${cls} bg-rose-100 text-rose-700 border-rose-300" title="Medicamento de alto risco">&#9888; Alto risco</span>`);
    if (cat.hospital_only) out.push(`<span class="${cls} bg-amber-100 text-amber-800 border-amber-300" title="Uso restrito a ambiente hospitalar">&#127973; Uso hospitalar</span>`);
    return `<div class="flex flex-wrap gap-1 mt-1">${out.join('')}</div>`;
}

/**
 * Nome da medicação em três níveis (lista da tela), igual à receita impressa: título com a concentração ("Donaren 50 mg"),
 * forma em itálico e menor, substância abaixo. Sem `item.display`, mostra só o nome salvo.
 */
function itemNameHtml(item, titleClass) {
    const l = medDisplayLines(item.display, item.name, NOME_RECEITA);
    return `<span class="${titleClass}">${esc(l.title)}</span>`
        + (l.presentation ? ` <span class="text-xs italic font-normal text-gray-500">${esc(l.presentation)}</span>` : '')
        + (l.substances ? `<div class="text-xs font-normal text-gray-500 leading-snug">${esc(l.substances)}</div>` : '');
}

export const PrescriptionView = {

    /**
     * Gera o HTML principal do Modal
     */
    getModalHTML(patient, ageDisplay, medCatalog) {
        // --- Busca Inteligente ---
        const catalogOptions = medCatalog
            .map(m => {
                let ingredientsStr = '';
                if (m.ingredients && m.ingredients.length > 0) {
                    ingredientsStr = m.ingredients.map(i => i.name).join(' + ');
                }

                const displayValue = esc(m.name);

                let searchText = m.name;
                if (m.brandName && m.brandName !== m.name) searchText += ` [${m.brandName}]`;
                if (ingredientsStr) searchText += ` (${ingredientsStr})`;

                return `<option value="${displayValue}" label="${esc(searchText)}">`;
            })
            .join('');

        const initialWeight = patient.weight || '';

        return `
            <div id="presc-modal-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-50 backdrop-blur-sm">
                <div class="bg-white w-11/12 max-w-5xl h-[90vh] rounded-xl shadow-2xl flex flex-col animate-fade-in-up">
                  
                  <div class="flex-none flex justify-between items-center border-b p-4 bg-gray-50 rounded-t-xl">
                    <div class="flex items-center gap-3 min-w-0 flex-wrap">
                        <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">📄 Nova Prescrição</h2>
                        <label id="presc-test-wrap" class="flex items-center gap-1.5 text-xs font-bold text-gray-500 border border-gray-300 rounded-full px-2.5 py-1 cursor-pointer select-none" title="Modo teste: permite montar, copiar e imprimir uma receita sem o nome do paciente. Nada é gravado no histórico nem cadastra paciente.">
                            <input type="checkbox" id="presc-test-mode" class="accent-emerald-500"> 🧪 Modo teste
                        </label>
                    </div>
                    <button id="btn-close-modal" class="text-gray-400 hover:text-red-500 transition text-2xl font-bold">&times;</button>
                  </div>

                  <div class="flex-grow overflow-y-auto p-5 space-y-4 custom-scrollbar">
                    
                    <fieldset class="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-3 border px-4 py-3 rounded-lg bg-white shadow-sm">
                        <legend class="text-xs font-bold text-blue-600 px-2 uppercase tracking-wide">Identificação</legend>
                        <div class="md:col-span-4">
                            <label class="text-xs text-gray-500">Nome <span id="presc-name-req" class="text-red-500 font-bold" title="Obrigatório (menos no modo teste)">*</span></label>
                            <input type="text" id="presc-name" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-medium" value="${esc(patient.name)}" placeholder="Nome do paciente">
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Sexo</label>
                            <select id="presc-gender" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 text-sm bg-white">
                                <option value="" ${!patient.gender ? 'selected' : ''}>Selecione</option>
                                <option value="Masculino" ${patient.gender === 'Masculino' ? 'selected' : ''}>Masculino</option>
                                <option value="Feminino" ${patient.gender === 'Feminino' ? 'selected' : ''}>Feminino</option>
                                <option value="Indeterminado" ${patient.gender === 'Indeterminado' ? 'selected' : ''}>Indeterminado</option>
                            </select>
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">CPF</label>
                            <input type="text" id="presc-cpf" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-medium text-sm" value="${esc(patient.cpf)}" placeholder="000.000.000-00">
                        </div>
                        <div class="md:col-span-4">
                            <label class="text-xs text-gray-500">Nascimento <span class="text-gray-400">(idade)</span></label>
                            <div class="flex items-center gap-2 py-0.5">
                                <span id="presc-age" class="text-sm text-gray-700 font-semibold whitespace-nowrap">${esc(ageDisplay)}</span>
                                <input type="date" id="presc-dob" value="${esc(patient.birthdate)}" class="min-w-0 flex-1 border-b border-gray-300 focus:border-blue-500 outline-none py-1 text-sm bg-white">
                            </div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Peso (kg)</label>
                            <input type="number" id="presc-weight" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-bold text-blue-700" value="${initialWeight}" step="0.1" placeholder="00.0">
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Altura (cm)</label>
                            <input type="number" id="presc-height" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-bold text-blue-700" value="${esc(patient.height)}" step="0.1" placeholder="000">
                        </div>
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Sup. corporal</label>
                            <div class="flex items-center gap-1 py-1">
                                <span id="presc-bsa" class="text-sm text-gray-700 font-semibold whitespace-nowrap" title="Informe peso e altura para calcular">—</span>
                                <select id="presc-bsa-formula" class="text-xs bg-white border-0 text-gray-500 min-w-0"><option value="mosteller">Mosteller</option><option value="dubois">DuBois</option></select>
                            </div>
                        </div>
                        <div class="md:col-span-3">
                            <label class="text-xs text-gray-500">Alergias <span class="text-gray-400">("Nega" se não houver)</span></label>
                            <input type="text" id="presc-allergies" class="w-full border-b border-gray-300 focus:border-red-500 outline-none py-1 text-sm text-red-700 font-medium" value="${esc(patient.allergies)}" placeholder="Ex.: dipirona">
                        </div>
                        <div class="md:col-span-3">
                            <label class="text-xs text-gray-500">Endereço</label>
                            <input type="text" id="presc-address" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 text-sm" placeholder="Rua, número..." value="${esc(patient.address)}">
                        </div>
                        <div class="md:col-span-12" id="presc-nocpf-row" style="display:none">
                            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;font-size:12px">
                                <label style="color:#6b7280">Sem CPF:
                                    <select id="presc-nocpf-mode" class="border-b border-gray-300 outline-none py-1 text-sm">
                                        <option value="">—</option>
                                        <option value="passaporte" ${patient.passaporte ? 'selected' : ''}>Estrangeiro (passaporte)</option>
                                        <option value="justificativa" ${patient.justificativaSemCpf ? 'selected' : ''}>Justificar a ausência do documento</option>
                                    </select>
                                </label>
                                <span id="presc-passaporte-wrap" style="display:${patient.passaporte ? 'inline-flex' : 'none'};gap:6px">
                                    <input type="text" id="presc-passaporte" class="border-b border-gray-300 outline-none py-1 text-sm" style="width:130px" placeholder="Nº do passaporte" value="${esc(patient.passaporte)}">
                                    <input type="text" id="presc-passaporte-pais" class="border-b border-gray-300 outline-none py-1 text-sm" style="width:100px" placeholder="País" value="${esc(patient.passaportePais)}">
                                </span>
                                <span id="presc-just-wrap" style="display:${patient.justificativaSemCpf ? 'inline-flex' : 'none'};flex:1;min-width:200px">
                                    <input type="text" id="presc-justificativa" class="w-full border-b border-gray-300 outline-none py-1 text-sm" maxlength="300" placeholder="Ex.: criança sem CPF; paciente sem documento" value="${esc(patient.justificativaSemCpf)}">
                                </span>
                            </div>
                        </div>
                        <div class="md:col-span-12"><div id="presc-req-note" class="hidden w-full text-[11px] rounded border border-red-200 bg-red-50 text-red-800 px-2 py-1"></div></div>
                    </fieldset>

                    <div id="presc-add-panel" class="bg-blue-50 p-4 rounded-lg border border-blue-100 shadow-inner">
                        <div id="presc-edit-banner" style="display:none" class="mb-2 items-center justify-between gap-2 text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded px-3 py-1.5"><span>✏️ Editando este item no próprio lugar</span><button type="button" id="btn-cancel-edit" class="bg-white border border-amber-300 rounded px-2 py-0.5 hover:bg-amber-50">Cancelar edição</button></div>
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end relative">
                            <div class="md:col-span-9 relative">
                                <div class="flex justify-between items-center mb-1">
                                    <div class="flex items-center gap-2 flex-wrap">
                                        <label class="text-xs font-bold text-gray-600">Medicamento / Título (Permite Múltiplas Linhas)</label>
                                        <button id="btn-free-text" type="button"
                                            class="text-[10px] text-gray-400 hover:text-gray-700 border border-dashed border-gray-300 hover:border-gray-400 px-2 py-0.5 rounded transition"
                                            title="Texto personalizado — desativa a busca no catálogo">
                                            ✏️ texto livre
                                        </button>
                                        <div id="med-source-toggles" class="flex gap-1.5">
                                            <button type="button" data-source="personal"
                                                class="med-source-toggle active text-[10px] font-bold px-2 py-1 rounded-full border transition-all duration-150
                                                       bg-violet-100 text-violet-700 border-violet-300">
                                                ★ Favoritos
                                            </button>
                                            <button type="button" data-source="regular"
                                                class="med-source-toggle active text-[10px] font-bold px-2 py-1 rounded-full border transition-all duration-150
                                                       bg-pink-100 text-pink-700 border-pink-300">
                                                💊 Regular
                                            </button>
                                            <button type="button" data-source="institutional"
                                                class="med-source-toggle active text-[10px] font-bold px-2 py-1 rounded-full border transition-all duration-150
                                                       bg-teal-100 text-teal-700 border-teal-300">
                                                &#127973; Padronizados
                                            </button>
                                            <button type="button" data-source="global"
                                                class="med-source-toggle active text-[10px] font-bold px-2 py-1 rounded-full border transition-all duration-150
                                                       bg-blue-100 text-blue-700 border-blue-300">
                                                &#127760; Global
                                            </button>
                                        </div>
                                    </div>
                                    <button id="btn-manage-meds" class="text-[10px] bg-gray-100 hover:bg-gray-200 text-gray-600 px-2 py-0.5 rounded border border-gray-300 font-bold transition">⚙️ Catálogo</button>
                                </div>
                                <div id="med-name-input-wrapper" class="relative">
                                    <textarea id="input-med-name" rows="1" autocomplete="off" class="w-full border p-2 pr-7 rounded focus:ring-2 ring-blue-200 outline-none resize-y text-sm transition-shadow" placeholder="Nome comercial, substância, EAN ou Reg. ANVISA…"></textarea>
                                    <button id="btn-clear-med-name" type="button"
                                        class="absolute top-2 right-2 hidden text-gray-400 hover:text-gray-700 transition leading-none"
                                        title="Limpar">
                                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                    </button>
                                    <div id="search-results-ambulatory" class="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-2xl max-h-64 overflow-y-auto hidden"></div>
                                </div>
                                <!-- Card de confirmação do medicamento selecionado -->
                                <div id="med-selected-card" class="hidden mt-1.5 bg-blue-50 border border-blue-200 rounded-lg px-3 pt-2 pb-2">
                                    <div class="flex items-start gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-blue-500 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                                        <div class="flex-1 min-w-0">
                                            <div id="med-selected-card-name" class="text-sm font-bold text-blue-800 leading-snug"></div>
                                            <div id="med-selected-card-detail" class="text-[10px] text-blue-400 mt-0.5"></div>
                                        </div>
                                        <button id="btn-clear-selected-card" type="button"
                                            class="text-blue-300 hover:text-blue-600 transition px-1 shrink-0 font-bold leading-none mt-0.5"
                                            title="Desselecionar">✕</button>
                                    </div>
                                    <div id="med-selected-card-badges" class="flex flex-wrap gap-1 mt-2"></div>
                                </div>
                                <input type="hidden" id="input-med-special" value="false">
                            </div>
                            
                            <div class="md:col-span-3 pg-detail">
                                <label class="block text-xs font-bold text-gray-600 mb-1">Total</label>
                                <div class="flex gap-1">
                                    <input type="text" id="input-med-qty"
                                           class="w-14 border p-2 rounded text-center text-sm focus:ring-2 ring-blue-200 outline-none"
                                           placeholder="Qtd">
                                    ${posPicker('total', 'unidade', 'flex-1 min-w-0 p-2 text-sm font-medium text-left truncate')}<input type="hidden" id="input-med-unit">
                                    <button type="button" id="btn-total-sigma" class="shrink-0 rounded border text-base font-bold" style="width:34px;background:#fef9c3;border-color:#facc15;color:#713f12" title="Calcular o total automaticamente (posologia + embalagem), com a conta à mostra">Σ</button>
                                </div>
                                <div id="preview-total" class="text-[10px] text-blue-600 mt-0.5 min-h-[14px]"></div>
                            </div>
                            ${posMatrix('total', PRESC_UNITS.filter(u => u.value).map(u => ({ value: u.value, label: u.label })), 'md:col-span-12 pg-detail')}
                            <div id="total-sigma-panel" class="md:col-span-12 pg-detail" hidden></div>
                            <div class="md:col-span-9 relative pg-detail">
                                <label class="block text-xs font-bold text-gray-600 mb-1" title="Indicação deste medicamento">CID-10 <span class="font-normal text-gray-400">(indicação deste medicamento)</span> <span id="med-cid-req" class="text-red-600 hidden">(obrigatório)</span></label>
                                <input type="text" id="input-med-cid" autocomplete="off" placeholder="Buscar CID-10 (ex.: hipogonadismo, E29.1...)"
                                       class="w-full border p-2 rounded text-sm focus:ring-2 ring-blue-200 outline-none">
                                <div id="med-cid-chip" class="hidden"></div>
                                <div id="med-cid-suggest" class="hidden flex flex-wrap items-center gap-1 mt-1"></div>
                                <div id="med-cid-dropdown" class="hidden absolute z-50 w-full left-0 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto text-sm mt-0.5"></div>
                            </div>
                            <div class="md:col-span-3 text-[11px] text-gray-500 self-end pb-2 pg-detail">Sai impresso abaixo do medicamento. Obrigatório para anabolizantes.</div>
                            <div class="md:col-span-12 relative mt-2 pg-detail">
                                <div class="flex justify-between items-center mb-1">
                                    <label class="text-xs font-bold text-gray-600">Posologia / Texto Livre / Observação</label>
                                    <div class="flex gap-2">
                                        <button type="button" id="btn-insert-bullet" class="text-[10px] bg-gray-200 hover:bg-gray-300 text-gray-800 px-2 py-0.5 rounded border border-gray-400 font-bold transition">Inserir Marcador (•)</button>
                                        <button type="button" id="btn-show-help" class="text-blue-500 hover:text-blue-700 text-xs underline font-bold">? Fórmulas</button>
                                    </div>
                                </div>
                                <textarea id="input-med-usage" rows="1" class="w-full border p-2 rounded focus:ring-2 ring-blue-200 outline-none font-mono text-sm resize-y leading-relaxed" placeholder="Ex: Tomar \${teto(peso)} gotas... ou Use o botão Marcador (•) para criar listas"></textarea>

                                <details id="cases-details" class="mt-1 border border-blue-200 rounded bg-blue-50/40">
                                    <summary class="cursor-pointer text-[11px] font-bold text-blue-700 px-2 py-1 select-none">Casos (opcional): prescrição diferente por idade, peso, altura, superfície corporal ou alergia</summary>
                                    <div class="p-2"><div id="cases-host"></div></div>
                                </details>

                                <div id="cmd-host" class="mt-1"></div>
                                <div id="partes-host" class="mt-1"></div>

                                <details id="posology-structured" class="mt-1 border border-gray-200 rounded bg-gray-50">
                                    <summary class="cursor-pointer text-[11px] font-bold text-gray-600 px-2 py-1 select-none">Posologia em blocos (opcional): monte a frase e o texto é gerado sozinho</summary>
                                    <div class="p-2 space-y-2">
                                        <div id="pb-host"></div>
                                        <div class="flex items-center justify-between gap-2">
                                            <span class="text-[10px] text-gray-500">O texto acima é atualizado enquanto você monta os blocos, até você editá-lo à mão. É o texto que vai impresso.</span>
                                            <button type="button" id="btn-pos-estruturar" class="shrink-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded border border-indigo-200 transition text-xs" title="Lê o texto da posologia escrito por extenso e leva para a barra de digitação rápida, para você conferir antes de aplicar">Estruturar texto</button>
                                            <button type="button" id="btn-pos-generate" class="shrink-0 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-3 py-1.5 rounded border border-blue-200 transition text-xs" title="Gera o texto de novo a partir dos blocos, substituindo o que está escrito">Refazer texto</button>
                                        </div>
                                    </div>
                                </details>
                            </div>
                            
                            <div id="presc-add-buttons" class="md:col-span-12 mt-2 flex gap-2">
                                <button id="btn-add-med" class="flex-grow bg-blue-600 text-white font-bold py-2 rounded shadow hover:bg-blue-700 transition flex items-center justify-center gap-2">
                                    <span>💊</span> Adicionar Item
                                </button>
                                <button id="btn-add-obs" class="w-1/4 bg-gray-100 text-gray-700 font-bold py-2 rounded border border-gray-300 hover:bg-gray-200 transition flex items-center justify-center gap-2" title="Adiciona um texto sem numeração">
                                    <span>📝</span> Obs
                                </button>
                            </div>
                        </div>
                    </div>

                    <div id="presc-items-section">
                        <h3 class="font-bold text-gray-700 mb-2 border-b pb-1">Itens da Receita</h3>
                        <div id="medication-list" class="space-y-2 pb-4"></div>
                    </div>
                  </div>

                  <div class="flex-none bg-gray-100 p-3 rounded-b-xl border-t flex flex-col md:flex-row md:flex-wrap justify-between items-center gap-3">
                     <div class="flex items-center gap-2 w-full md:w-auto bg-white p-1 rounded border shadow-sm">
                        <button id="btn-open-templates" class="bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold py-1 px-3 rounded shadow-sm border border-blue-200 flex items-center gap-2 transition">
                            <span>📑</span> Abrir Protocolos
                        </button>
                        <button id="btn-load-template" class="text-blue-600 hover:bg-blue-50 px-2 py-1 rounded text-sm font-bold">Carregar</button>
                        <div class="h-4 w-px bg-gray-300 mx-1"></div>
                        <button id="btn-save-template" class="text-green-600 hover:bg-green-50 px-2 py-1 rounded text-sm font-bold">Salvar Novo</button>
                     </div>
                     <div class="flex flex-wrap items-center justify-end gap-2 w-full md:w-auto" style="margin-left:auto">
                        <button id="btn-import-receita" type="button" title="Importar: cola a receita de outro sistema (PEC...) e importa as medicações" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-gray-700 border-gray-300"><span>📥</span> Importar</button>
                        <button id="btn-clear-presc" type="button" title="Limpar receita: tira todos os itens da receita que ainda não foi finalizada (mantém os dados do paciente)" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-red-600 border-red-300 hover:bg-red-50"><span>🗑</span> Limpar</button>
                        <button id="btn-recalc-doses" type="button" title="Recalcular doses: refaz as doses e quantidades que dependem do peso, da altura ou da idade, depois de mudar o peso" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50"><span>↻</span> Recalcular</button>
                        <button id="btn-open-cert" type="button" style="display:none" title="Emitir atestado para este paciente (a receita fica guardada; ao voltar você a encontra como estava)" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-indigo-700 border-indigo-300 hover:bg-indigo-50"><span>📄</span> Atestado</button>
                        <button id="btn-open-lme" type="button" style="display:none" title="LME: laudo para medicamento de alto custo (Componente Especializado, SUS), pré-preenchido com esta receita" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-teal-700 border-teal-300 hover:bg-teal-50"><span>📄</span> LME</button>
                        <button id="btn-open-plano" type="button" style="display:none" title="Esquema do tratamento para o paciente: quadro do dia e linha do tempo, feitos a partir desta receita" class="px-2.5 py-1.5 text-xs bg-white border font-bold rounded hover:bg-gray-50 flex items-center justify-center gap-1 text-indigo-700 border-indigo-300 hover:bg-indigo-50"><span>🗓️</span> Esquema</button>
                        <div class="h-5 w-px bg-gray-300 mx-1 hidden md:block"></div>
                        <button id="btn-cancel" class="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded font-medium">Cancelar</button>
                        <button id="btn-save-presc" class="px-3 py-1.5 text-sm bg-green-600 text-white font-bold rounded shadow hover:bg-green-700 flex items-center justify-center gap-1.5"><span>💾</span> SALVAR NO ATEND.</button>
                        <button id="btn-copy-text" type="button" title="Copia a receita em texto simples para colar no prontuário" class="px-3 py-1.5 text-sm bg-white text-blue-700 border border-blue-300 font-bold rounded shadow hover:bg-blue-50 flex items-center justify-center gap-1.5"><span>📋</span> COPIAR TEXTO</button>
                        <button id="btn-print" class="px-5 py-1.5 text-sm bg-blue-700 text-white font-bold rounded shadow hover:bg-blue-800 flex items-center justify-center gap-1.5"><span>🖨️</span> IMPRIMIR</button>
                     </div>
                  </div>
                </div>
                <div id="template-sidebar-backdrop" class="fixed inset-0 bg-black bg-opacity-30 z-[60] hidden transition-opacity"></div>

                <div id="template-sidebar" class="fixed inset-y-0 right-0 w-80 md:w-96 bg-gray-50 shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-[70] flex flex-col border-l border-gray-200">
                    <div class="p-4 border-b bg-white flex flex-col gap-3 shadow-sm z-10">
                        <div class="flex justify-between items-center">
                            <h3 class="font-bold text-gray-800 text-lg flex items-center gap-2"><span>📑</span> Protocolos</h3>
                            <div class="flex items-center gap-2">
                                <button id="btn-manage-templates" class="text-gray-500 hover:text-blue-600 transition p-1.5 rounded hover:bg-blue-50" title="Gerenciar Protocolos">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clip-rule="evenodd" /></svg>
                                </button>
                                <button id="btn-close-templates" class="text-gray-400 hover:text-red-500 font-bold text-xl p-1 rounded hover:bg-red-50 transition">✕</button>
                            </div>
                        </div>
                        <div class="relative">
                            <span class="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">🔍</span>
                            <input type="text" id="input-search-templates" class="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition" placeholder="Pesquisar modelo...">
                        </div>
                    </div>
                    
                    <div id="template-list-container" class="flex-1 overflow-y-auto p-4 space-y-2 relative">
                        <p class="text-sm text-gray-500 italic text-center mt-10">Carregando protocolos...</p>
                    </div>
                </div>
            </div>
        `;
    },

    /**
     * Gera o HTML da Lista de Medicamentos (Visualização Tela)
     */
    getListHTML(items) {
        if (items.length === 0) {
            return '<div class="p-4 text-center border-2 border-dashed border-gray-300 rounded text-gray-400 bg-gray-50">Nenhum item na receita</div>';
        }

        // Contador visual apenas para itens numerados (ignora OBS)
        let medCounter = 0;

        return items.map((item, index) => {
            const isObs = item.isObs;
            if (!isObs) medCounter++;

            // Estilos diferentes para Med vs Obs
            const containerClass = isObs
                ? "flex items-start gap-3 bg-yellow-50 p-3 rounded border border-yellow-100 shadow-sm transition group"
                : "flex items-start gap-3 bg-white p-3 rounded border shadow-sm hover:shadow-md transition group";

            const numberDisplay = isObs
                ? `<span class="text-xl opacity-50 w-6 text-center">📝</span>`
                : `<span class="font-bold text-gray-400 text-lg w-6 text-center">${medCounter}.</span>`;

            return `
            <div class="${containerClass} animate-fade-in med-item-draggable" draggable="true" data-index="${index}">
                <div class="flex flex-col gap-1 pt-1 cursor-grab active:cursor-grabbing" title="Arrastar para reordenar">
                    <button onclick="window.moveMedItem(${index}, -1)" class="p-1 hover:bg-black hover:bg-opacity-5 rounded text-gray-400 text-[10px]">▲</button>
                    <button onclick="window.moveMedItem(${index}, 1)" class="p-1 hover:bg-black hover:bg-opacity-5 rounded text-gray-400 text-[10px]">▼</button>
                </div>
                
                <div class="flex-none">
                    ${numberDisplay}
                </div>

                <div class="flex-grow border-l pl-3 ${isObs ? 'border-yellow-200' : 'cursor-pointer'}" ${isObs ? '' : 'title="Clique para ver a bula"'}>
                    ${item.name ? `<div class="flex justify-between items-start gap-2">
                        <div class="min-w-0">${itemNameHtml(item, `font-bold text-gray-800 ${isObs ? 'text-sm uppercase tracking-wide text-yellow-800' : 'text-lg'}`)}${isObs ? '' : itemBadgesHtml(item)}</div>
                        ${item.total ? `<span class="shrink-0 bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded font-bold border border-blue-200">Qtd: ${esc(item.total)}</span>` : ''}
                    </div>` : ''}
                    ${!isObs && item.cid ? `<span class="inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200" title="Indicação (CID-10)">CID-10 ${esc(formatCid({ code: String(item.cid).toUpperCase(), name: item.cid_name }))}</span>` : ''}
                    <div class="text-gray-600 mt-1 font-medium whitespace-pre-wrap ${isObs ? 'text-sm leading-relaxed' : 'leading-relaxed'}">${esc(item.usage)}</div>
                    ${item.case_result ? `<div class="text-[11px] mt-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800" title="${esc(item.case_result.reason)}">🔀 ${esc(item.case_result.name)}: ${esc(item.case_result.reason)}</div>` : ''}
                </div>
                
                <div class="flex flex-col gap-1">
                    <button onclick="window.editMedItem(${index})" class="p-2 text-blue-400 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="Editar">✏️</button>
                    <button onclick="window.removeMedItem(${index})" class="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition" title="Remover">🗑️</button>
                </div>
            </div>
        `}).join('');
    },

    /**
     * Gera o HTML completo para impressão
     */
    /** Um documento só, com todos os itens (compatibilidade): `type` 'SIMPLES' ou 'ESPECIAL'. */
    getPrintHTML(data, config, authUser, type = 'SIMPLES') {
        const printType = String(type || '').toUpperCase() === 'ESPECIAL' ? 'ESPECIAL' : 'SIMPLES';
        return this.getPrintDocumentsHTML(data, config, authUser, [{ items: data.items, printType, title: null, note: '' }]);
    },

    /**
     * Vários documentos num só trabalho de impressão (uma prescrição, um documento por tipo de receituário).
     * @param {Array<{ items: object[], printType: 'SIMPLES'|'ESPECIAL', title?: string|null, note?: string }>} documents
     */
    getPrintDocumentsHTML(data, config, authUser, documents) {
        const now = new Date();
        const TZ = 'America/Sao_Paulo';
        const dateString = now.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

        const localSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
        const doctorName = localSettings.name || window.state?.userDisplayName || authUser.displayName || 'Médico Responsável';
        const doctorCRM = localSettings.crm || authUser.crm || '___';
        const doctorUF = localSettings.uf || authUser.uf || 'UF';
        const doctorRoom = localSettings.room || '';
        const councilDisplay = localSettings.councilCustomAcronym || `CRM-${doctorUF}`;

        const inst = {
            logoLeft: config?.logo2_url || '',
            logoRight: config?.logo1_url || '',
            // `semPadroes` (módulo Prescrição do médico, sem unidade): não inventa "Prefeitura/Secretaria" quando o local não informa
            mantenedora: config?.semPadroes ? (config?.nomeMantenedora || '') : (config?.nomeMantenedora || 'PREFEITURA MUNICIPAL'),
            secundaria: config?.semPadroes ? (config?.nomeSecundaria || '') : (config?.nomeSecundaria || 'SECRETARIA DE SAÚDE'),
            nome: config?.semPadroes ? (config?.nomeInstituicao || '') : (config?.nomeInstituicao || 'UNIDADE DE SAÚDE'),
            cnes: linhasEmitente(config).cnes,
            endereco: linhasEmitente(config).endereco,
            contato: linhasEmitente(config).contato,
            cidade: config?.cidade || '',
            uf: config?.uf || ''
        };

        // Um documento = um receituário (grupo); cada um tem as suas folhas (2 vias), título, nota e numeração própria
        const measurer = createHeightMeasurer(PRINT_CSS);
        let pagesHTML;
        try {
        pagesHTML = documents.map((doc) => {
            const isSpecial = String(doc.printType || '').toUpperCase() === 'ESPECIAL';
            // Máximo de medicamentos por folha (comum: 9; especial: 3) E altura real: a folha quebra também quando o conteúdo
            // não cabe (posologia longa, CID...). Observações acompanham o medicamento anterior.
            const docItems = doc.items || [];
            // CPF do prescritor só no documento que o exige (anabolizante, lista C5); nos demais não é impresso
            const docData = (data.prescriberCpf && !docItems.some(i => !i.isObs && isAnabolizante(i.catalog?.control_type)))
                ? { ...data, prescriberCpf: '' } : data;

            // Máximo de medicamentos por folha E altura real; o modo compacto só entra quando reduz o nº de folhas
            const pagesFor = (compact) => paginateItems(docItems, {
                maxMeds: maxMedsPorFolha(isSpecial),
                fits: measurer
                    ? (pageItems) => measurer.fits(this.renderVia(docData, pageItems, inst, doctorName, doctorCRM, doctorUF, doctorRoom, dateString, timeString, isSpecial, 1, 1, 1, 1, councilDisplay, doc.title, doc.note, doc.verification), compact)
                    : null,
            });
            let pages = pagesFor(false);
            let compact = false;
            if (measurer && pages.length > 1) {
                const dense = pagesFor(true);
                if (dense.length < pages.length) { pages = dense; compact = true; }
            }

            // Numeração dos itens: continua entre as páginas do documento e recomeça em cada documento
            let globalCounter = 1;
            return pages.map((pageItems, pageIndex) => {
                const startCount = globalCounter;
                globalCounter += pageItems.filter(i => !i.isObs).length;
                return `
                <div class="sheet${compact ? ' compact' : ''}">
                    ${this.renderVia(docData, pageItems, inst, doctorName, doctorCRM, doctorUF, doctorRoom, dateString, timeString, isSpecial, 1, pageIndex + 1, pages.length, startCount, councilDisplay, doc.title, doc.note, doc.verification)}
                    <div class="cut-line"></div>
                    ${this.renderVia(docData, pageItems, inst, doctorName, doctorCRM, doctorUF, doctorRoom, dateString, timeString, isSpecial, 2, pageIndex + 1, pages.length, startCount, councilDisplay, doc.title, doc.note, doc.verification)}
                </div>
            `;
            }).join('');
        }).join('');
        } finally { measurer?.dispose(); }

        return `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Receita - ${esc(data.name)}</title>
                <style>
${PRINT_CSS}
                </style>
            </head>
            <body>
                ${pagesHTML}
            </body>
            </html>
        `;
    },

    renderVia(data, items, inst, docName, docCRM, docUF, docRoom, dateString, timeString, isSpecial, viaNumber, pageNum, totalPages, startIndex, councilDisplay, docTitle = null, docNote = '', verification = undefined) {
        const title = docTitle || (isSpecial ? "RECEITA DE CONTROLE ESPECIAL" : "RECEITUÁRIO MÉDICO");
        const viaLabel = viaNumber === 1 ? "1ª VIA (FARMÁCIA)" : "2ª VIA (PACIENTE)";
        let ageStr = '';
        if (data.birthdate) ageStr = `(${data.age || ''})`;
        const emitenteLinha2 = `${esc(inst.endereco)} &nbsp;|&nbsp; Tel: ${esc(inst.contato)}${inst.cnes ? ` &nbsp;|&nbsp; CNES: ${esc(inst.cnes)}` : ''}`;

        // RENDERIZAÇÃO DOS ITENS MANUALMENTE
        let currentCounter = startIndex;

        const itemsHtml = items.map(item => {
            if (item.isObs) {
                // Item de Observação: Mantém a mesma estrutura de classes,
                // mas remove o número, o tracejado e o campo total.
                // O <span class="med-num"> vazio serve para manter o texto alinhado com as medicações!
                return `
                    <div class="med-item-container">
                        ${item.name ? `
                        <div class="med-line">
                            <span class="med-num"></span>
                            <span class="med-name">${esc(item.name)}</span>
                        </div>
                        ` : ''}
                        <span class="med-instruction">${esc(item.usage)}</span>
                    </div>
                `;
            } else {
                // Item de Medicação (Padrão Completo)
                const html = `
                    <div class="med-item-container">
                        <div class="med-line">
                            <span class="med-num">${currentCounter}.</span>
                            <span class="med-name">${printNameHtml(item)}</span>
                            <div class="med-dots"></div>
                            <span class="med-qty">${esc(item.total) || '---'}</span>
                        </div>
                        <span class="med-instruction">${esc(item.usage)}</span>
                        ${item.cid ? `<span class="med-instruction"><strong>CID-10:</strong> ${esc(formatCid({ code: String(item.cid).toUpperCase(), name: item.cid_name }))}</span>` : ''}
                    </div>
                `;
                currentCounter++; // O incremento deve ocorrer ANTES do return
                return html;
            }
        }).join('');

        // Verificação eletrônica (Fase 2): QR + código curto + hash; `null` = emissão indisponível (sem conexão);
        // `undefined` = documento sem esse recurso (impressão antiga/programática).
        let verificationHtml = '';
        if (verification) {
            const v = verification;
            const validade = v.validoAte ? new Date(v.validoAte).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
            verificationHtml = `
                <div class="verify-box">
                    ${v.qr ? `<img class="verify-qr" src="${esc(v.qr)}" alt="QR de verificação">` : ''}
                    <div class="verify-text">
                        <div><strong>Verificação:</strong> ${esc(v.url)}</div>
                        <div class="verify-sign">${v.assinatura?.digital
                            ? `<strong>Assinatura digital: SIM</strong>${v.assinatura.signatario ? ` — ${esc(v.assinatura.signatario)}` : ''}`
                            : '<strong>Assinatura digital: NÃO</strong> — válida somente com assinatura manuscrita do médico'}</div>
                        <div><strong>Código:</strong> ${esc(v.codigoCurto)} &nbsp;|&nbsp; <strong>Hash:</strong> ${esc(v.hash8)}${validade ? ` &nbsp;|&nbsp; <strong>Válida até:</strong> ${esc(validade)}` : ''}</div>
                    </div>
                </div>`;
        } else if (verification === null) {
            verificationHtml = '<div class="verify-none">Documento sem verificação eletrônica (emissão sem conexão). Sem assinatura digital: válido somente com assinatura manuscrita do médico.</div>';
        }

        return `
            <div class="via">
                <div class="header-container">
                    <div class="header-top">
                        ${inst.logoLeft ? `<img src="${esc(inst.logoLeft)}" class="header-logo">` : '<div style="width:35px"></div>'}
                        <div class="header-text">
                            <div class="header-mantenedora">${esc(inst.mantenedora)}<br>${esc(inst.secundaria)}</div>
                        </div>
                        ${inst.logoRight ? `<img src="${esc(inst.logoRight)}" class="header-logo">` : '<div style="width:35px"></div>'}
                    </div>
                    <div class="header-hospital">${esc(inst.nome)}</div>
                </div>
                <div class="rx-title">${title}<span class="rx-subtitle">${viaLabel}</span></div>
                ${docNote ? `<div class="rx-note">${esc(docNote)}</div>` : ''}
                <div class="section-label">EMITENTE</div>
                <div class="data-box">
                    <div><strong>Dr(a). ${esc(docName)}</strong> (${esc(councilDisplay)} ${esc(docCRM)})${data.prescriberCpf ? ` &nbsp;|&nbsp; <strong>CPF:</strong> ${esc(data.prescriberCpf)}` : ''}</div>
                    <div style="font-size: 8pt; margin-top: 2px; color:#444;">${emitenteLinha2}</div>
                </div>
                <div class="section-label">PACIENTE</div>
                <div class="data-box">
                    <div style="margin-bottom: 3px;"><strong>Nome:</strong> ${esc(data.name)}</div>
                    <div style="margin-bottom: 3px;">
                        <strong>Nascimento:</strong> ${esc(PrintUtils.formatBirthdate(data.birthdate))} ${data.age ? `(${esc(data.age)})` : ''}
                        ${data.gender ? ` &nbsp;|&nbsp; <strong>Sexo:</strong> ${esc(data.gender)}` : ''}
                        ${data.cpf ? ` &nbsp;|&nbsp; <strong>CPF:</strong> ${esc(cpfParaExibir(data.cpf))}` : (data.passaporte ? ` &nbsp;|&nbsp; <strong>Passaporte:</strong> ${esc(data.passaporte)}${data.passaportePais ? ` (${esc(data.passaportePais)})` : ''}` : (data.justificativaSemCpf ? ` &nbsp;|&nbsp; <strong>CPF não informado:</strong> ${esc(data.justificativaSemCpf)}` : ''))}
                        ${data.cns ? ` &nbsp;|&nbsp; <strong>CNS:</strong> ${esc(data.cns)}` : ''}
                    </div>
                    ${data.cid ? `<div style="margin-bottom: 3px;"><strong>CID-10:</strong> ${esc(String(data.cid).toUpperCase())}</div>` : ''}
                    ${data.address ? `<div><strong>Endereço:</strong> ${esc(data.address)}</div>` : ''}
                </div>
                <div class="prescription-wrapper">
                    <div class="section-label">PRESCRIÇÃO</div>
                    <div class="prescription-border">
                        <div class="med-list-container">
                            ${itemsHtml}
                            ${items.length === 0 ? '<div style="text-align:center; padding:10px; color:#ccc;">--- Espaço Reservado ---</div>' : ''}
                        </div>
                        <div class="signature-area">
                            <div style="height: 20px;"></div>
                            <div class="signature-line"></div>
                            <div style="font-size: 8pt; color: #555;">Carimbo e Assinatura do Médico</div>
                            <div class="location-date">${esc(inst.cidade) || 'Local'} ${inst.uf ? '- ' + esc(inst.uf) : ''}, ${dateString}.</div>
                        </div>
                    </div>
                </div>
                ${isSpecial ? `
                    <div style="height:5px"></div>
                    <div class="special-footer">
                        <div class="sf-col">
                            <span class="sf-title">IDENTIFICAÇÃO DO COMPRADOR</span>
                            <div class="sf-line"><span class="sf-label">Nome:</span></div>
                            <div class="sf-line">
                                <span class="sf-label">RG:</span> 
                                <span class="sf-label" style="margin-left:auto; margin-right: 25%;">Órgão:</span>
                            </div>
                            <div class="sf-line"><span class="sf-label">End:</span></div>
                            <div class="sf-line">
                                <span class="sf-label">Cidade:</span> 
                                <span class="sf-label" style="margin-left:auto; margin-right: 15%;">UF:</span>
                            </div>
                            <div class="sf-line"><span class="sf-label">Tel:</span></div>
                        </div>
                        <div class="sf-col">
                            <span class="sf-title">IDENTIFICAÇÃO DO FORNECEDOR</span>
                            <div class="sf-line" style="height:30px"></div>
                            <div style="text-align:center; font-size:7pt; color:#666">Assinatura do Farmacêutico</div>
                            <div class="sf-line" style="margin-top:auto"><span class="sf-label">Data:</span> ___/___/____</div>
                        </div>
                    </div>
                ` : ''}
                ${verificationHtml}
                <div class="system-footer">
                    <div>Impresso em ${dateString} às ${timeString} por ${esc(docName)} ${docRoom ? `(${esc(docRoom)})` : ''}</div>
                    <div>Pág. ${pageNum}/${totalPages}</div>
                </div>
            </div>
        `;
    }
};