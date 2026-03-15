import { db, state } from '../core/firebaseConfig.js';
import { Toast } from '../ui/toast.js';
import {
    collection, getDocs, doc, query, where, limit,
    runTransaction, serverTimestamp, getDoc, updateDoc
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveCatalogRef } from '../services/catalogResolver.js';

// ============================================
// FARMÁCIA MODULE
// ============================================

export function openAddStockModal() {
    const modal = document.getElementById('modal-add-stock');
    if (!modal) return;

    document.getElementById('form-add-stock').reset();
    document.getElementById('stock-search-results').classList.add('hidden');
    document.getElementById('stock-selected-preview').classList.add('hidden');
    document.getElementById('stock-details-section').classList.add('hidden');

    const strictSection = document.getElementById('strict-inventory-fields');
    if (state.config.strict_inventory_control) {
        strictSection.classList.remove('hidden');
        strictSection.classList.add('grid');
    } else {
        strictSection.classList.add('hidden');
        strictSection.classList.remove('grid');
    }

    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
        modal.classList.remove('opacity-0');
        modal.children[0].classList.remove('scale-95');

        if (state.config.strict_inventory_control) {
            document.getElementById('stock-barcode')?.focus();
        } else {
            document.getElementById('stock-search-input')?.focus();
        }
    });

    if (!modal.dataset.listenerAttached) {
        modal.dataset.listenerAttached = 'true';
        setupStockAutocomplete();
    }
}

export function closeAddStockModal() {
    const modal = document.getElementById('modal-add-stock');
    if (!modal) return;
    modal.classList.add('opacity-0');
    modal.children[0].classList.add('scale-95');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
}

function setupStockAutocomplete() {
    const searchInput = document.getElementById('stock-search-input');
    const resultsDiv = document.getElementById('stock-search-results');
    let debounceTimer;

    searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        const term = e.target.value.trim().toLowerCase();

        if (term.length < 3) {
            resultsDiv.classList.add('hidden');
            return;
        }

        debounceTimer = setTimeout(async () => {
            try {
                const catalogRef = await getActiveCatalogRef();
                const q = query(catalogRef, limit(100));
                const snap = await getDocs(q);

                const matches = [];
                snap.forEach(d => {
                    const data = d.data();
                    const nameLower = (data.name || '').toLowerCase();
                    const sigtap = (data.sigtap_code || '').toLowerCase();
                    const tuss = (data.tuss_code || '').toLowerCase();

                    if (nameLower.includes(term) || sigtap.includes(term) || tuss.includes(term)) {
                        matches.push({ id: d.id, ...data });
                    }
                });

                if (matches.length > 0) {
                    resultsDiv.innerHTML = matches.slice(0, 8).map(m => `
                        <div class="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0" data-catalog-id="${m.id}" data-catalog-json='${JSON.stringify(m).replace(/'/g, "&apos;")}'>
                            <p class="text-sm font-bold text-slate-800">${m.name}</p>
                            <p class="text-xs text-slate-500">${m.concentration || ''} - ${m.form || ''} | SIGTAP: ${m.sigtap_code || 'N/A'}</p>
                        </div>
                    `).join('');
                    resultsDiv.classList.remove('hidden');

                    Array.from(resultsDiv.children).forEach(child => {
                        child.addEventListener('click', () => {
                            const data = JSON.parse(child.dataset.catalogJson);
                            selectStockAutocomplete(data);
                            resultsDiv.classList.add('hidden');
                            searchInput.value = '';
                        });
                    });
                } else {
                    resultsDiv.innerHTML = `<div class="p-4 text-sm text-slate-500 text-center">Nenhum medicamento encontrado.</div>`;
                    resultsDiv.classList.remove('hidden');
                }

            } catch (err) {
                console.error("Autocomplete Erro:", err);
            }
        }, 400);
    });
}

function selectStockAutocomplete(item) {
    document.getElementById('stock-details-section').classList.remove('hidden');
    document.getElementById('stock-selected-preview').classList.remove('hidden');
    document.getElementById('btn-save-stock').disabled = false;

    document.getElementById('preview-med-name').textContent = item.name;
    document.getElementById('preview-med-desc').textContent = `${item.concentration} - ${item.form}`;
    document.getElementById('preview-med-sigtap').textContent = `SIGTAP: ${item.sigtap_code || '-'}`;
    document.getElementById('preview-med-class').textContent = item.therapeutic_class || 'S/ Classe';

    document.getElementById('stock-hidden-item-id').value = item.id;
    document.getElementById('stock-hidden-item-data').value = JSON.stringify(item);

    const mnfInput = document.getElementById('stock-manufacturer');
    if (mnfInput) {
        mnfInput.value = item.default_manufacturer || item.trade_name || '';
    }

    document.getElementById('stock-unit-label').textContent = item.form?.substring(0, 2).toUpperCase() || 'UN';

    if (state.config.strict_inventory_control && !document.getElementById('stock-barcode').value) {
        document.getElementById('stock-barcode').focus();
    } else {
        document.getElementById('stock-quantity-in').focus();
    }
}

export async function saveAddStock() {
    if (!state.pharmacy.locationId) {
        Toast.error('Selecione uma farmácia de destino antes de continuar.');
        return;
    }

    const medId = document.getElementById('stock-hidden-item-id').value;
    const medDataRaw = document.getElementById('stock-hidden-item-data').value;
    const quantityIn = parseInt(document.getElementById('stock-quantity-in').value || '0', 10);
    const unitCost = parseFloat(document.getElementById('stock-unit-cost').value || '0');

    if (!medId || quantityIn <= 0) {
        Toast.error('Selecione um medicamento válido e informe uma quantidade maior que zero.');
        return;
    }

    const btn = document.getElementById('btn-save-stock');
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...';
    if (window.lucide) window.lucide.createIcons();

    try {
        const invRef = doc(db, `institutions/${state.establishmentId}/inventories`, state.pharmacy.locationId);

        let batchInfo = null;
        if (state.config.strict_inventory_control) {
            const barcode = document.getElementById('stock-barcode').value.trim();
            const batchNum = document.getElementById('stock-batch-number').value.trim().toUpperCase();
            const expDate = document.getElementById('stock-expiration-date').value;
            const manufacturer = document.getElementById('stock-manufacturer').value.trim();

            if (!batchNum || !expDate || !manufacturer) {
                throw new Error("Modo Rigoroso exige Fabricante, Lote e Data de Validade preenchidos.");
            }
            batchInfo = { barcode, batchNum, expDate, manufacturer, quantity: quantityIn, unitCost };
        }

        const medData = JSON.parse(medDataRaw);

        await runTransaction(db, async (transaction) => {
            const invDoc = await transaction.get(invRef);

            if (!invDoc.exists()) {
                const initialData = { balances: {}, batches: {}, itemsMetadata: {} };
                initialData.balances[medData.name] = quantityIn;
                initialData.itemsMetadata[medData.name] = {
                    is_high_alert: medData.is_high_alert || false,
                    storage_condition: medData.storage_condition || '',
                    control_type: medData.control_type || '',
                    therapeutic_class: medData.therapeutic_class || ''
                };

                if (batchInfo) {
                    initialData.batches[medData.name] = [{ ...batchInfo, addedAt: serverTimestamp() }];
                }

                transaction.set(invRef, {
                    ...initialData,
                    locationName: state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)?.name || 'Farmácia',
                    updatedAt: serverTimestamp()
                });
            } else {
                const data = invDoc.data();
                const balances = data.balances || {};
                const batchesMap = data.batches || {};

                balances[medData.name] = (balances[medData.name] || 0) + quantityIn;

                if (batchInfo) {
                    const itemBatches = batchesMap[medData.name] || [];
                    itemBatches.push({ ...batchInfo, addedAt: new Date().getTime() });
                    itemBatches.sort((a, b) => new Date(a.expDate) - new Date(b.expDate));
                    batchesMap[medData.name] = itemBatches;
                }

                const metaMap = data.itemsMetadata || {};
                metaMap[medData.name] = {
                    is_high_alert: medData.is_high_alert || false,
                    storage_condition: medData.storage_condition || '',
                    control_type: medData.control_type || '',
                    therapeutic_class: medData.therapeutic_class || ''
                };

                transaction.update(invRef, {
                    balances,
                    itemsMetadata: metaMap,
                    ...(batchInfo ? { batches: batchesMap } : {}),
                    updatedAt: serverTimestamp()
                });
            }
        });

        Toast.success('Estoque Atualizado!');
        closeAddStockModal();
        initPharmacyModule();

    } catch (err) {
        console.error("Add Stock Error:", err);
        Toast.error(err.message || "Erro ao salvar estoque.");
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> Confirmar Entrada';
        if (window.lucide) window.lucide.createIcons();
    }
}

export async function initPharmacyModule() {
    if (!state.establishmentId) return;
    const container = document.getElementById('pharmacy-content-area');
    const select = document.getElementById('pharmacy-location-select');
    if (!container || !select) return;

    if (window.lucide) window.lucide.createIcons();

    try {
        const q = query(collection(db, 'hospital_locations'), where('institution_id', '==', state.establishmentId), where('has_stock', '==', true));
        const locSnap = await getDocs(q);

        state.pharmacy.locations = locSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        if (state.pharmacy.locations.length === 0) {
            select.innerHTML = '<option value="" disabled selected class="text-red-500">Nenhum ambiente configurado como Estoque/Farmácia. Peça ao administrador para criar uma Farmácia no menu Estrutura.</option>';
            select.disabled = true;
            select.classList.add('border-red-300', 'bg-red-50', 'text-red-600');

            container.innerHTML = `
                <div class="h-full flex flex-col items-center justify-center text-red-400 p-8 text-center">
                    <i data-lucide="alert-triangle" class="w-16 h-16 mb-4 text-red-300"></i>
                    <p class="text-lg font-bold text-red-600">Nenhuma Farmácia Encontrada</p>
                    <p class="text-sm mt-2 text-red-500">O sistema requer pelo menos um Ambiente (Typology) configurado com "Possui Estoque".</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        select.disabled = false;
        select.classList.remove('border-red-300', 'bg-red-50', 'text-red-600');

        select.innerHTML = '<option value="">Selecione uma Farmácia...</option>' +
            state.pharmacy.locations.map(l => `<option value="${l.id}">${l.name}</option>`).join('');

        if (state.pharmacy.locationId && state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)) {
            select.value = state.pharmacy.locationId;
        } else {
            state.pharmacy.locationId = select.value;
        }

        select.removeEventListener('change', onPharmacyLocationChange);
        select.addEventListener('change', onPharmacyLocationChange);

        container.innerHTML = `<div class="p-6 text-center text-slate-400"><i data-lucide="loader-2" class="w-6 h-6 animate-spin inline-block mb-2"></i><br>Consultando saldos...</div>`;
        if (window.lucide) window.lucide.createIcons();

        const invSnap = await getDocs(collection(db, `institutions/${state.establishmentId}/inventories`));
        state.pharmacy.inventories = {};
        invSnap.docs.forEach(d => { state.pharmacy.inventories[d.id] = d.data(); });

        renderPharmacyCurrentTab();

    } catch (err) {
        console.error("Erro no módulo Farmácia:", err);
        Toast.error("Erro ao carregar locais.");
        if (select) {
            select.innerHTML = '<option value="">Erro de Carregamento</option>';
            select.disabled = true;
            select.classList.add('border-red-300', 'bg-red-50', 'text-red-600');
        }
        container.innerHTML = `<div class="p-6 flex flex-col items-center text-center text-red-500 bg-red-50 rounded-xl m-6 border border-red-200">
            <i data-lucide="alert-circle" class="w-10 h-10 mb-2"></i>
            <p class="font-bold">Falha de Conexão ou Permissão</p>
            <p class="text-sm">${err.message}</p>
        </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
}

export function onPharmacyLocationChange(e) {
    state.pharmacy.locationId = e.target.value;
    renderPharmacyCurrentTab();
}

export function handlePharmacyTabSwitch(tabName) {
    state.pharmacy.currentTab = tabName;

    document.querySelectorAll('.pharmacy-tab-btn').forEach(btn => {
        if (btn.dataset.tab === tabName) {
            btn.classList.add('border-violet-600', 'text-violet-600', 'bg-slate-50');
            btn.classList.remove('border-transparent', 'text-slate-500');
        } else {
            btn.classList.remove('border-violet-600', 'text-violet-600', 'bg-slate-50');
            btn.classList.add('border-transparent', 'text-slate-500');
        }
    });

    renderPharmacyCurrentTab();
}

export async function renderPharmacyCurrentTab() {
    const container = document.getElementById('pharmacy-content-area');
    if (!container) return;

    if (state.pharmacy.currentTab === 'dispensation-queue') {
        renderPharmacyDispensationQueue(container);
    } else if (state.pharmacy.currentTab === 'local-stock') {
        renderPharmacyLocalStock(container);
    } else if (state.pharmacy.currentTab === 'returns') {
        renderPharmacyReturns(container);
    }
}

function renderPharmacyReturns(container) {
    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="map-pin" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Selecione uma farmácia de operação antes de processar devoluções.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = `
        <div class="max-w-4xl mx-auto">
            <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6 relative overflow-hidden">
                <div class="absolute top-0 right-0 w-32 h-32 bg-rose-500/5 rounded-bl-full -z-10"></div>
                <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
                    <i data-lucide="search" class="w-5 h-5 text-rose-500"></i>
                    Buscar Conta de Paciente para Estorno
                </h3>
                
                <div class="flex gap-3">
                    <div class="relative flex-1">
                        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <i data-lucide="user" class="w-4 h-4 text-slate-400"></i>
                        </div>
                        <input type="text" id="pharmacy-return-search" placeholder="Digite o Prontuário, Nome ou Código do Leito..." 
                            class="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all outline-none font-medium">
                    </div>
                    <button id="btn-search-returns" class="bg-rose-600 hover:bg-rose-700 text-white px-6 py-3 rounded-xl font-bold transition-colors shadow-sm flex items-center gap-2">
                        Buscar Fatura
                    </button>
                </div>
            </div>

            <div id="pharmacy-return-results" class="space-y-4">
                <div class="text-center p-8 border border-dashed border-slate-200 rounded-xl text-slate-400 bg-white/50">
                    <i data-lucide="receipt" class="w-12 h-12 mx-auto mb-3 opacity-50"></i>
                    <p>Faça uma busca para visualizar os medicamentos dispensados nas últimas horas.</p>
                </div>
            </div>
        </div>
    `;

    if (window.lucide) window.lucide.createIcons();

    const searchInput = document.getElementById('pharmacy-return-search');
    const searchBtn = document.getElementById('btn-search-returns');

    searchBtn.addEventListener('click', () => {
        const query = searchInput.value.trim();
        if (query) loadPatientBillingForReturn(query);
    });

    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const query = searchInput.value.trim();
            if (query) loadPatientBillingForReturn(query);
        }
    });
}

export async function loadPatientBillingForReturn(searchQuery) {
    const resultsDiv = document.getElementById('pharmacy-return-results');
    const btn = document.getElementById('btn-search-returns');
    if (!resultsDiv) return;

    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Buscando...`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const qStr = searchQuery.toLowerCase();
        let matchedPatient = null;
        for (const p of state.activeInpatients) {
            if (p.prontuario.toLowerCase() === qStr ||
                (p.nomeCompleto && p.nomeCompleto.toLowerCase().includes(qStr)) ||
                (p.bedCode && p.bedCode.toLowerCase() === qStr)) {
                matchedPatient = p;
                break;
            }
        }

        if (!matchedPatient) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-rose-200 bg-rose-50 rounded-xl text-rose-600">
                    <i data-lucide="user-x" class="w-8 h-8 mx-auto mb-2 text-rose-400"></i>
                    <p class="font-bold">Paciente não encontrado</p>
                    <p class="text-sm text-rose-500">Certifique-se de que o paciente está internado (Ativo) e tente novamente.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        if (!matchedPatient.mirrorId) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-amber-200 bg-amber-50 rounded-xl text-amber-600">
                    <i data-lucide="alert-triangle" class="w-8 h-8 mx-auto mb-2 text-amber-400"></i>
                    <p class="font-bold">Conta não vinculada</p>
                    <p class="text-sm text-amber-600">Este paciente não possui um espelho de faturamento ativo.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        const billingRef = collection(db, `institutions/${state.establishmentId}/internamentos_historico/${matchedPatient.mirrorId}/conta_paciente`);
        const billingSnap = await getDocs(billingRef);

        const validItems = [];
        billingSnap.forEach(d => {
            const item = d.data();
            if (item.category === 'MEDICACAO' && item.quantity > 0 && item.status !== 'RETURNED') {
                validItems.push({ id: d.id, ...item });
            }
        });

        if (validItems.length === 0) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-slate-200 bg-slate-50 rounded-xl text-slate-500">
                    <i data-lucide="check-circle" class="w-8 h-8 mx-auto mb-2 text-slate-400"></i>
                    <p class="font-bold">Nenhum item faturado</p>
                    <p class="text-sm text-slate-500">O paciente ${matchedPatient.nomeCompleto} não possui medicamentos passíveis de devolução nesta conta.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        validItems.sort((a, b) => (b.timestamp?.toMillis?.() || 0) - (a.timestamp?.toMillis?.() || 0));

        resultsDiv.innerHTML = `
            <div class="flex items-center gap-4 mb-4 bg-slate-100 p-4 rounded-xl border border-slate-200">
                <div class="w-12 h-12 bg-white rounded-lg flex items-center justify-center text-slate-600 font-bold shadow-sm">
                    ${(matchedPatient.nomeCompleto || 'P')[0]}
                </div>
                <div>
                    <h4 class="font-bold text-slate-800">${matchedPatient.nomeCompleto}</h4>
                    <p class="text-sm text-slate-500">Prontuário: <span class="font-mono text-slate-700">${matchedPatient.prontuario || '-'}</span> | Leito: <span class="font-bold text-slate-700">${matchedPatient.bedCode || '-'}</span></p>
                </div>
            </div>

            <div class="bg-white border text-left rounded-xl shadow-sm overflow-hidden">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-slate-500 text-sm font-bold uppercase tracking-wider">
                            <th class="p-4">Medicamento / Item</th>
                            <th class="p-4">Dispensação</th>
                            <th class="p-4 text-center">Qtd Atual</th>
                            <th class="p-4 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody class="text-sm border-slate-100">
                        ${validItems.map(item => `
                            <tr class="hover:bg-slate-50 border-b border-slate-100 last:border-0 transition-colors group">
                                <td class="p-4">
                                    <p class="font-bold text-slate-800">${item.serviceName}</p>
                                    ${item.dispensationBatch ? `<span class="inline-flex items-center text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded mt-1 border border-slate-200 font-mono">Lote: ${item.dispensationBatch}</span>` : ''}
                                </td>
                                <td class="p-4 text-slate-500">
                                    <div class="flex flex-col">
                                        <span class="text-xs">${item.timestamp ? new Date(item.timestamp.toDate()).toLocaleString('pt-BR') : '-'}</span>
                                        <span class="text-[10px] text-slate-400 truncate w-32" title="${item.dispensationDesc || '-'}">${item.dispensationDesc || '-'}</span>
                                    </div>
                                </td>
                                <td class="p-4 text-center">
                                    <span class="inline-flex items-center justify-center min-w-[32px] px-2 py-1 rounded bg-slate-100 text-slate-700 font-black border border-slate-200">
                                        ${item.quantity}
                                    </span>
                                </td>
                                <td class="p-4 text-right">
                                    <button data-action="open-return-modal" 
                                            data-patient-id="${matchedPatient.mirrorId}" 
                                            data-bill-id="${item.id}"
                                            data-med-name="${item.serviceName}"
                                            data-max-qty="${item.quantity}"
                                            data-batch="${item.dispensationBatch || ''}"
                                            class="bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 px-3 py-1.5 rounded-lg font-bold shadow-sm transition-colors text-xs opacity-0 group-hover:opacity-100 focus:opacity-100">
                                        Devolver
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error("Erro listando devoluções:", err);
        Toast.error("Erro ao carregar conta do paciente.");
    } finally {
        btn.disabled = false;
        btn.innerHTML = `Buscar Fatura`;
    }
}

function renderPharmacyLocalStock(container) {
    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="map-pin" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Selecione uma farmácia acima para visualizar o estoque local.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    const inventory = state.pharmacy.inventories[state.pharmacy.locationId];
    if (!inventory || !inventory.balances || Object.keys(inventory.balances).length === 0) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="package-x" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Esta farmácia não possui itens em estoque.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    const metadata = inventory.itemsMetadata || {};

    const rows = Object.entries(inventory.balances).map(([medId, qt]) => {
        const isLow = qt < 10;
        const meta = metadata[medId] || {};

        let badgesHtml = '';
        if (meta.is_high_alert) badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200" title="Medicamento de Alto Risco">Alto Risco</span>`;
        if (meta.storage_condition?.toLowerCase().includes('refriger') || meta.storage_condition?.toLowerCase().includes('2 a 8') || meta.storage_condition?.toLowerCase().includes('termol')) {
            badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200" title="Termolábil / Refrigerado">Refrigerado</span>`;
        }
        if (meta.control_type) {
            badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-100 border border-slate-900" title="Controle Especial">Controlado</span>`;
        }

        return `
            <tr class="hover:bg-slate-50 transition border-b border-slate-100 last:border-0 font-medium">
                <td class="p-4">
                    <div class="flex flex-col">
                        <span class="text-slate-800">${medId} <span class="text-xs text-slate-400 font-normal ml-1">(Ativo/Descrição)</span></span>
                        <div class="flex gap-2 mt-1">
                            ${badgesHtml}
                        </div>
                    </div>
                </td>
                <td class="p-4 text-right">
                    <span class="inline-flex items-center justify-center px-3 py-1 rounded-full text-sm font-bold ${isLow ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}">
                        ${qt} unw
                    </span>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
            <div class="flex gap-2">
                <button data-action="filter-stock" data-filter="all" class="px-3 py-1.5 text-xs font-bold bg-slate-100 border border-slate-300 rounded-lg text-slate-700 shadow-sm transition-colors">Todos</button>
                <button data-action="filter-stock" data-filter="refrigerated" class="px-3 py-1.5 text-xs font-bold bg-white border border-blue-200 rounded-lg text-blue-600 hover:bg-blue-50 hover:border-blue-300 shadow-sm flex items-center gap-1 transition-colors"><div class="w-2 h-2 rounded-full bg-blue-500"></div> Refrigerados</button>
                <button data-action="filter-stock" data-filter="controlled" class="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 shadow-sm flex items-center gap-1 transition-colors"><div class="w-2 h-2 rounded-full bg-slate-800"></div> Controlados</button>
            </div>
            
            <button data-action="open-add-stock" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition-all flex items-center gap-2">
                <i data-lucide="plus-circle" class="w-4 h-4"></i> Adicionar Estoque
            </button>
        </div>
        <div class="bg-white border text-left rounded-xl shadow-sm overflow-hidden">
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="bg-slate-50 border-b border-slate-200 text-slate-500 text-sm font-bold uppercase tracking-wider">
                        <th class="p-4">Medicamento / Item</th>
                        <th class="p-4 text-right">Qtd Atual</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows}
                </tbody>
            </table>
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    const filterBtns = container.querySelectorAll('[data-action="filter-stock"]');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const filterType = e.currentTarget.dataset.filter;

            filterBtns.forEach(b => {
                const isAll = b.dataset.filter === 'all';
                b.className = isAll ?
                    'px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 shadow-sm transition-colors' :
                    b.className.replace('bg-blue-100 border-blue-400 text-blue-800', 'bg-white border-blue-200 text-blue-600 hover:bg-blue-50')
                        .replace('bg-slate-200 border-slate-400 text-slate-900', 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100');
            });

            if (filterType === 'all') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-slate-100 border border-slate-300 rounded-lg text-slate-700 shadow-sm transition-colors";
            } else if (filterType === 'refrigerated') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-blue-100 border border-blue-400 rounded-lg text-blue-800 shadow-sm flex items-center gap-1 transition-colors";
            } else if (filterType === 'controlled') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-slate-200 border border-slate-400 rounded-lg text-slate-900 shadow-sm flex items-center gap-1 transition-colors";
            }

            const trs = container.querySelectorAll('tbody tr');
            trs.forEach(tr => {
                if (filterType === 'all') {
                    tr.style.display = '';
                    return;
                }
                const html = tr.innerHTML.toLowerCase();
                const hasRefrig = html.includes('refrigerado');
                const hasCtrl = html.includes('controlado');

                if (filterType === 'refrigerated' && hasRefrig) {
                    tr.style.display = '';
                } else if (filterType === 'controlled' && hasCtrl) {
                    tr.style.display = '';
                } else {
                    tr.style.display = 'none';
                }
            });
        });
    });
}

function renderPharmacyDispensationQueue(container) {
    let pendingPrescriptions = [];

    const aggregate = (patList) => {
        patList.forEach(pat => {
            if (pat.hospitalPrescriptions && Array.isArray(pat.hospitalPrescriptions)) {
                pat.hospitalPrescriptions.forEach((presc, idx) => {
                    if (presc.dispensationStatus === 'PENDING_DISPENSATION') {
                        pendingPrescriptions.push({ patient: pat, prescription: presc, index: idx });
                    }
                });
            }
        });
    };

    aggregate(state.patients);
    aggregate(state.activeInpatients);

    const uniquePending = Array.from(new Map(pendingPrescriptions.map(item => [item.prescription.createdAt + item.patient.id, item])).values());

    const badge = document.getElementById('pharmacy-queue-badge');
    if (badge) {
        badge.textContent = uniquePending.length;
        if (uniquePending.length > 0) badge.classList.remove('hidden');
        else badge.classList.add('hidden');
    }

    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8 bg-white border rounded-xl border-dashed">
                <i data-lucide="alert-circle" class="w-16 h-16 mb-4 text-amber-300"></i>
                <p class="text-lg">Atenção Farmacêutico!</p>
                <p class="text-sm">Por favor, selecione em qual <strong>farmácia</strong> você está operando hoje no menu superior para poder realizar dispensações.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    if (uniquePending.length === 0) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="check-circle-2" class="w-16 h-16 mb-4 text-emerald-300"></i>
                <p class="text-lg text-emerald-600 font-bold">Fila Vazia</p>
                <p class="text-sm text-slate-500">Nenhuma prescrição pendente de dispensação no momento.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            ${uniquePending.map(item => `
                <div class="bg-white border text-slate-800 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow relative">
                    <div class="absolute top-0 right-0 p-3">
                        <span class="bg-amber-100 text-amber-700 text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-full shadow-sm animate-pulse">Pendente</span>
                    </div>
                    <div class="p-5 border-b bg-slate-50/50">
                        <div class="flex items-center gap-3 mb-2 pt-2">
                            <div class="w-10 h-10 bg-slate-200 text-slate-600 rounded-lg flex items-center justify-center font-bold">
                                ${(item.patient.name || item.patient.nomeCompleto || 'P')[0].toUpperCase()}
                            </div>
                            <div>
                                <p class="font-bold text-sm leading-tight text-slate-900">${item.patient.name || item.patient.nomeCompleto || 'Sem nome'}</p>
                                <p class="text-xs text-slate-500">Prontuário: <span class="font-mono text-slate-700">${item.patient.prontuario || '-'}</span></p>
                            </div>
                        </div>
                        <div class="text-[11px] text-slate-400 flex justify-between mt-3 font-medium">
                            <span>MÉDICO: Dr(a) Prescritor</span>
                            <span>${new Date(item.prescription.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                    </div>
                    <div class="p-5">
                        <p class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Itens Solicitados</p>
                        <ul class="space-y-3 mb-5">
                            ${(item.prescription.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros').map(med => `
                                <li class="flex justify-between items-start gap-2 border-b border-dashed border-slate-100 pb-2 last:border-0 last:pb-0">
                                    <div class="text-xs font-semibold text-slate-700">
                                        <i data-lucide="pill" class="w-3 h-3 inline-block text-violet-400 mr-1"></i>
                                        ${med.name}
                                    </div>
                                    <span class="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold whitespace-nowrap">${med.dose}</span>
                                </li>
                            `).join('')}
                            ${(item.prescription.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros').length === 0 ? '<li class="text-xs text-slate-400 italic">Sem medicamentos farmacológicos.</li>' : ''}
                        </ul>
                        
                        <button data-action="dispense-prescription" data-pat-id="${item.patient.id}" data-presc-index="${item.index}"
                            class="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl transition shadow-sm text-sm flex items-center justify-center gap-2">
                            <i data-lucide="package-check" class="w-4 h-4"></i>
                            Dispensar Lote
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();
}

export async function handleDispensePrescription(patientId, prescIndex, showConfirmationModalCb, hideModalCb) {
    const confirmationFn = showConfirmationModalCb || window.showConfirmationModal;
    const hideFn = hideModalCb || window.hideModal || (() => { });

    if (!state.pharmacy.locationId) {
        Toast.error("Escolha a farmácia de operação antes de dispensar.");
        return;
    }

    const locName = state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)?.name || 'Local Desconhecido';

    if (!confirmationFn) {
        throw new Error("UI Confirmation function missing in context for Dispensation");
    }

    confirmationFn(`Confirma a dispensação deste lote via <strong>${locName}</strong>? O estoque será deduzido automaticamente.`, async () => {
        try {
            let patRef = doc(db, `institutions/${state.establishmentId}/patients/${patientId}`);
            let patSnap = await getDoc(patRef);
            let isInternamento = false;

            if (!patSnap.exists()) {
                patRef = doc(db, `institutions/${state.establishmentId}/internamentos_ativos`, patientId);
                patSnap = await getDoc(patRef);
                isInternamento = patSnap.exists();
                if (!isInternamento) throw new Error("Paciente não encontrado no sistema ativo.");
            }

            const patData = patSnap.data();
            const prescs = [...(patData.hospitalPrescriptions || [])];
            const presc = prescs[prescIndex];

            if (!presc || presc.dispensationStatus === 'DISPENSED') {
                Toast.error('Prescrição inválida ou já dispensada.');
                hideModal();
                return;
            }

            const pharmItems = (presc.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros');
            if (pharmItems.length === 0) {
                presc.dispensationStatus = 'DISPENSED';
                await updateDoc(patSnap.ref, { hospitalPrescriptions: prescs });
                Toast.success('Prescrição não exigia itens da farmácia. Status atualizado.');
                hideModal();
                initPharmacyModule();
                return;
            }

            const invRef = doc(db, `institutions/${state.establishmentId}/inventories`, state.pharmacy.locationId);

            const deductionMap = {};
            pharmItems.forEach(item => {
                const qtdStr = item.dose.replace(/\D/g, '');
                const qt = qtdStr ? parseInt(qtdStr) : 1;
                deductionMap[item.name] = (deductionMap[item.name] || 0) + qt;
            });

            await runTransaction(db, async (transaction) => {
                const invDoc = await transaction.get(invRef);
                if (!invDoc.exists()) throw new Error("Inventário não inicializado para este local.");
                const invData = invDoc.data();
                const balances = invData.balances || {};
                const batchesMap = invData.batches || {};

                for (const [itemName, qtRequired] of Object.entries(deductionMap)) {
                    let currentBal = balances[itemName] || 0;
                    if (currentBal < qtRequired) {
                        throw new Error(`Estoque Insuficiente para '${itemName}'. Disp: ${currentBal}, Solicitado: ${qtRequired}`);
                    }

                    if (state.config.strict_inventory_control) {
                        let remainingToDeduct = qtRequired;
                        const itemBatches = batchesMap[itemName] || [];

                        itemBatches.sort((a, b) => new Date(a.expDate) - new Date(b.expDate));

                        for (let i = 0; i < itemBatches.length && remainingToDeduct > 0; i++) {
                            const b = itemBatches[i];
                            if (b.quantity > 0) {
                                const deduction = Math.min(b.quantity, remainingToDeduct);
                                b.quantity -= deduction;
                                remainingToDeduct -= deduction;
                            }
                        }

                        if (remainingToDeduct > 0) {
                            throw new Error(`Inconsistência de Lotes: '${itemName}' tem saldo total mas não há lotes suficientes para deduzir ${qtRequired}.`);
                        }

                        batchesMap[itemName] = itemBatches.filter(b => b.quantity > 0);
                    }

                    balances[itemName] = currentBal - qtRequired;
                }

                transaction.update(invRef, { balances, batches: batchesMap });

                if (patData.mirrorId) {
                    const billingItemsRef = collection(db, `institutions/${state.establishmentId}/internamentos_historico/${patData.mirrorId}/conta_paciente`);

                    for (const [itemName, qtRequired] of Object.entries(deductionMap)) {
                        const newDocRef = doc(billingItemsRef);
                        transaction.set(newDocRef, {
                            serviceName: itemName,
                            category: 'MEDICACAO',
                            quantity: qtRequired,
                            unitPrice: 0,
                            timestamp: serverTimestamp(),
                            professionalId: state.user?.uid || 'Sistema',
                            dispensationDesc: `Lote Prescrição #${prescIndex}`
                        });
                    }
                }

                presc.dispensationStatus = 'DISPENSED';
                transaction.update(patRef, { hospitalPrescriptions: prescs });
            });

            Toast.success('Lote dispensado com sucesso!');
            initPharmacyModule();
        } catch (error) {
            console.error('Erro na dispensação:', error);
            Toast.error(error.message || 'Erro ao processar transação.');
        } finally {
            hideModal();
        }
    });
}
