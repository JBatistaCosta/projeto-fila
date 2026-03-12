import { db } from '../core/firebaseConfig.js';
import { Toast } from '../ui/toast.js';
// Em admin, showToast global é usado no projeto base. 
// Onde não existir usaremos nosso Toast module recém modularizado
const notify = (window.showToast) ? window.showToast : (msg, type) => {
    if (type === 'error') console.error(msg);
    else console.log(msg);
    // fallback if no toast system
    if (Toast && Toast[type]) Toast[type](msg);
};

export async function processCmedCsv(file, btnElement) {
    if (!file) throw new Error("Nenhum arquivo selecionado.");

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    notify(isExcel ? 'Convertendo Excel... isso pode levar alguns segundos' : 'Lendo CSV...', 'info');
    if (btnElement) btnElement.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Lendo arquivo...`;

    console.time('import');

    let jsonArray = [];

    if (isExcel) {
        if (!window.XLSX) throw new Error("Biblioteca SheetJS (XLSX) não carregada.");

        jsonArray = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheet = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheet];

                    // Extrai como matriz (array de arrays) para pular os metadados do cabeçalho
                    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

                    if (!rawData || rawData.length === 0) {
                        return reject(new Error("A planilha lida está completamente vazia. Verifique a aba."));
                    }

                    const normalizeText = (str) => {
                        if (typeof str !== 'string') return '';
                        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
                    };

                    // Identificando o cabeçalho real (primeira linha que contém "SUBSTANCIA")
                    let headerIndex = -1;
                    const maxInspect = Math.min(100, rawData.length);

                    for (let i = 0; i < maxInspect; i++) {
                        const row = rawData[i];
                        console.log(`Analisando linha ${i}:`, row); // Debug Visual Solicitado

                        if (row && Array.isArray(row)) {
                            const hasSubstancia = row.some(cell => {
                                const norm = normalizeText(cell);
                                return norm === 'SUBSTANCIA' || norm === 'PRINCIPIO ATIVO';
                            });

                            if (hasSubstancia) {
                                headerIndex = i;
                                break;
                            }
                        }
                    }

                    if (headerIndex === -1) {
                        return reject(new Error("Não foi possível encontrar o cabeçalho (esperava-se a coluna 'SUBSTÂNCIA' ou similar). Revise o log do Console."));
                    }

                    const headers = rawData[headerIndex].map(h => {
                        return h ? String(h).trim() : '';
                    });

                    const mappedData = [];

                    // Converte de volta para array de objetos
                    for (let i = headerIndex + 1; i < rawData.length; i++) {
                        const rowArray = rawData[i];
                        // Pula linhas totalmente vazias
                        if (!rowArray || rowArray.length === 0 || rowArray.every(c => c === undefined || c === null || c === '')) continue;

                        const rowObj = {};
                        headers.forEach((colName, index) => {
                            if (colName) rowObj[colName] = rowArray[index];
                        });
                        mappedData.push(rowObj);
                    }
                    resolve(mappedData);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = (err) => reject(err);
            reader.readAsArrayBuffer(file);
        });

    } else {
        if (!window.Papa) throw new Error("Biblioteca PapaParse não carregada.");
        jsonArray = await new Promise((resolve, reject) => {
            Papa.parse(file, {
                header: true,
                skipEmptyLines: true,
                delimitersToGuess: [';', ','],
                complete: (results) => resolve(results.data),
                error: (error) => reject(error)
            });
        });
    }

    if (!jsonArray || jsonArray.length === 0) {
        console.timeEnd('import');
        throw new Error("Arquivo vazio ou formato inválido.");
    }

    notify(`Processando e extraindo features de ${jsonArray.length} medicamentos...`, 'info');

    const { writeBatch, doc, collection } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
    const catalogRef = collection(db, 'global_medication_catalog');

    const findCol = (row, possibleNames) => {
        const keys = Object.keys(row);
        for (const target of possibleNames) {
            const found = keys.find(k => k.trim().toUpperCase() === target.toUpperCase());
            if (found && row[found]) return row[found].trim();
        }
        return '';
    };

    const parsePresentation = (presentationStr) => {
        const p = presentationStr.toUpperCase();
        let dosage = '';
        let form = '';
        let unit_volume = '';
        let package_factor = 1;

        const packMatch = p.match(/(?:X|C\/|COM\s+)(\d+)(?:\s+)?(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|UNID|BL|FLAC)/) ||
            p.match(/^(\d+)\s+(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|UNID|BL|FLAC)/);
        if (packMatch) package_factor = parseInt(packMatch[1], 10);

        if (p.includes('COMP') || p.includes('DRG')) form = 'Comprimido / Drágea';
        else if (p.includes('CAP')) form = 'Cápsula';
        else if (p.includes('SOL') && p.includes('INJ')) form = 'Solução Injetável';
        else if (p.includes('PO') && p.includes('INJ')) form = 'Pó para Injetável';
        else if (p.includes('XPE') || p.includes('XAROPE')) form = 'Xarope';
        else if (p.includes('GOTA') || p.includes('GOTAS')) form = 'Gotas Solução';
        else if (p.includes('POM') || p.includes('CREM')) form = 'Pomada / Creme';

        const doseMatch = p.match(/(\d+(?:,\d+)?\s*(?:MG|G|MCG|UI|U|MEQ)(?:\/ML)?)/);
        if (doseMatch) dosage = doseMatch[1].replace(',', '.');

        const volMatch = p.match(/(\d+(?:,\d+)?\s*(?:ML))/);
        if (volMatch) unit_volume = volMatch[1].replace(',', '.');

        return { dosage, form, unit_volume, package_factor };
    };


    const chunkSize = 450;
    const chunks = [];
    const validRows = [];

    jsonArray.forEach(row => {
        const substance = findCol(row, ['SUBSTÂNCIA', 'PRINCIPIO ATIVO', 'PRINCÍPIO ATIVO', 'NOME', 'NAME']);
        if (!substance) return;

        const presentation = findCol(row, ['APRESENTAÇÃO', 'APRESENTACAO', 'CONCENTRAÇÃO', 'CONCENTRACAO', 'FORM']);
        const ean1 = findCol(row, ['EAN 1', 'CODIGO BARRAS', 'EAN']);
        const registro = findCol(row, ['REGISTRO', 'REGISTRO ANVISA']);

        const eanOrReg = (ean1 && ean1 !== '-') ? ean1 : ((registro && registro !== '-') ? registro : null);
        if (!eanOrReg) return;

        const tradeContext = findCol(row, ['PRODUTO', 'NOME COMERCIAL', 'TRADE_NAME']);
        const manufacturer = findCol(row, ['LABORATÓRIO', 'LABORATORIO', 'FABRICANTE', 'MANUFACTURER']);
        const t_class = findCol(row, ['CLASSE TERAPÊUTICA', 'CLASSE TERAPEUTICA', 'THERAPEUTIC_CLASS']);
        const tarja = findCol(row, ['TARJA', 'TIPO_RECEITUARIO', 'CONTROL_TYPE']);
        const pf = findCol(row, ['PF SEM IMPOSTOS', 'PF 0%', 'BASE_COST']);
        const sigtap = findCol(row, ['SIGTAP_CODE', 'SIGTAP']);

        const parsedData = parsePresentation(presentation);

        // Gera search_terms com cada PALAVRA individual para busca parcial
        const generateSearchTerms = (...fields) => {
            const terms = new Set();
            fields.forEach(f => {
                if (!f || typeof f !== 'string') return;
                const lower = f.toLowerCase().trim();
                // Adiciona o texto completo
                if (lower) terms.add(lower);
                // Adiciona cada palavra individual (mínimo 3 chars)
                lower.split(/\s+/).forEach(word => {
                    const clean = word.replace(/[^a-záàâãéèêíïóôõúüç0-9]/gi, '');
                    if (clean.length >= 3) terms.add(clean);
                });
            });
            return [...terms].slice(0, 30); // Firestore limita arrays em queries
        };

        const searchTerms = generateSearchTerms(substance, tradeContext, eanOrReg);

        validRows.push({
            id: eanOrReg,
            data: {
                sigtap_code: sigtap || null,
                trade_name: tradeContext || substance || null,
                default_manufacturer: manufacturer || null,
                name: substance || null,
                presentation: presentation || null,
                concentration: parsedData.dosage || null,
                form: parsedData.form || null,
                unit_volume: parsedData.unit_volume || null,
                package_factor: parsedData.package_factor || 1,
                therapeutic_class: t_class || null,
                control_type: tarja || null,
                is_high_alert: (tarja.includes('PRETA') || t_class.includes('OPIACEOS') || t_class.includes('ONCOLOGICOS')),
                base_cost_unformatted: pf || null,
                is_standardized: false,
                search_terms: searchTerms,
                updated_at: new Date()
            }
        });
    });

    if (validRows.length === 0) throw new Error('Nenhuma linha do CMED possui os requisitos mínimos (Substância e EAN/Registro).');

    for (let i = 0; i < validRows.length; i += chunkSize) {
        chunks.push(validRows.slice(i, i + chunkSize));
    }

    let totalSaved = 0;
    if (btnElement) btnElement.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Processando lote 1/${chunks.length}...`;

    for (let c = 0; c < chunks.length; c++) {
        const batch = writeBatch(db);
        const chunk = chunks[c];

        chunk.forEach((item) => {
            const itemRef = doc(catalogRef, String(item.id).replace(/\D/g, ''));
            batch.set(itemRef, item.data, { merge: true });
        });

        await batch.commit();
        totalSaved += chunk.length;
        if (btnElement) {
            const perc = Math.round(((c + 1) / chunks.length) * 100);
            btnElement.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Salvando lote ${c + 1}/${chunks.length} (${perc}%)...`;
        }
    }

    notify(`Inteligência CMED Concluída! ${totalSaved} apresentações gravadas.`, 'success');
}
