export const reports = (patients, uid, state) => {
    return `
    <div class="h-full flex flex-col bg-slate-50 relative animate-fade-in max-w-7xl mx-auto">
        <div class="flex-shrink-0 bg-white border-b border-slate-200 px-6 py-5">
            <h2 class="text-2xl font-black text-slate-800 flex items-center gap-3">
                <i data-lucide="receipt" class="w-7 h-7 text-indigo-500"></i>
                Repasse Médico
            </h2>
            <p class="text-slate-500 text-sm mt-1">Gere extratos de honorários a partir das contas auditadas e configuradas com percentual de repasse.</p>
        </div>

        <div class="p-6">
            <!-- FILTERS -->
            <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 mb-6">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Médico / Profissional</label>
                        <select id="report-doctor-select" class="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-sm text-slate-700 outline-none focus:border-indigo-500">
                            <option value="">Carregando profissionais...</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Competência</label>
                        <input type="month" id="report-competence" class="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-sm text-slate-700 outline-none focus:border-indigo-500">
                    </div>
                    <div class="flex items-end">
                        <button onclick="window.generateTransferReport()" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold p-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 h-[42px]">
                            <i data-lucide="search" class="w-4 h-4"></i> Gerar Relatório
                        </button>
                    </div>
                </div>
            </div>

            <div id="report-loading" class="hidden py-10 text-center">
                <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mx-auto mb-3"></i>
                <p class="text-slate-500 font-semibold">Processando Atendimentos...</p>
            </div>

            <!-- RESULTS -->
            <div id="report-results-container" class="hidden">
                 <div class="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-6" id="report-print-area">
                     <div class="p-8 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                         <div>
                            <h3 class="text-xl font-black text-slate-800" id="report-title-doctor">Extrato de Repasse</h3>
                            <p class="text-slate-500 text-sm mt-1" id="report-subtitle-comp">Competência: --</p>
                         </div>
                         <div class="text-right">
                            <p class="text-xs font-bold text-slate-400 uppercase">Percentual Base</p>
                            <p class="text-2xl font-black text-indigo-600" id="report-percentage-display">--%</p>
                         </div>
                     </div>
                     
                     <div class="p-0 overflow-x-auto">
                        <table class="w-full text-left border-collapse">
                            <thead>
                                <tr class="bg-white border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                                    <th class="p-4 font-bold">Data</th>
                                    <th class="p-4 font-bold">Paciente</th>
                                    <th class="p-4 font-bold">Procedimento</th>
                                    <th class="p-4 font-bold text-right text-indigo-400">Vl. SP (Original)</th>
                                    <th class="p-4 font-bold text-right text-emerald-500">Repasse LÍQUIDO</th>
                                </tr>
                            </thead>
                            <tbody id="report-table-body" class="divide-y divide-slate-100">
                                <!-- Dynamic rows -->
                            </tbody>
                        </table>
                     </div>
                     
                     <!-- SUMMARY -->
                     <div class="p-6 bg-slate-900 border-t border-slate-800">
                        <div class="flex flex-col md:flex-row gap-6 justify-end items-end">
                            <div class="text-right">
                                <p class="text-xs font-bold text-slate-500 uppercase">Prod. Bruta (SP)</p>
                                <p class="text-lg font-bold text-slate-300" id="report-summary-gross">R$ 0,00</p>
                            </div>
                            <div class="hidden md:block w-px h-10 bg-slate-700"></div>
                            <div class="text-right">
                                <p class="text-xs font-bold text-emerald-500 uppercase">Líquido a Receber</p>
                                <p class="text-3xl font-black text-emerald-400" id="report-summary-net">R$ 0,00</p>
                            </div>
                        </div>
                     </div>
                 </div>
                 
                 <div class="flex justify-end mb-10">
                    <button onclick="window.exportToPDF()" class="bg-slate-800 hover:bg-slate-700 text-white px-6 py-3 rounded-xl font-bold transition-colors flex items-center gap-2 shadow-sm">
                        <i data-lucide="file-down" class="w-5 h-5"></i> Exportar Extrato PDF
                    </button>
                 </div>
            </div>
            
            <div id="report-empty-state" class="hidden text-center py-20 bg-white rounded-2xl shadow-sm border border-slate-200">
                <div class="bg-slate-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100">
                    <i data-lucide="inbox" class="w-10 h-10 text-slate-300"></i>
                </div>
                <h3 class="text-lg font-bold text-slate-700">Nenhum registro encontrado</h3>
                <p class="text-slate-500 text-sm mt-1 max-w-sm mx-auto">Não existem contas auditadas para este profissional na competência selecionada.</p>
            </div>
        </div>
    </div>
    
    <style>
        @media print {
            body * { visibility: hidden; }
            #report-print-area, #report-print-area * { visibility: visible; }
            #report-print-area { position: absolute; left: 0; top: 0; width: 100%; border: none; box-shadow: none; }
        }
    </style>

    <script>
        if (typeof window._reportsUiInitialized === 'undefined') {
            window._reportsUiInitialized = true;
            
            // Format currency helper
            window._formatRepasseCurrency = (val) => {
                return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
            };

            window.initTransferReportUI = async function() {
                try {
                    const { collection, getDocs, getDoc, doc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
                    
                    // Fetch App Roles to know which roles have a transfer percentage
                    const rolesSnap = await getDocs(collection(window.db, 'app_roles'));
                    window._rolePercentages = {};
                    rolesSnap.forEach(d => {
                        const rData = d.data();
                        if (rData.transfer_percentage !== undefined && rData.transfer_percentage !== null) {
                            window._rolePercentages[d.id] = parseFloat(rData.transfer_percentage);
                        }
                    });

                    // Fetch users
                    const usersSnap = await getDocs(collection(window.db, 'institutions/' + window.state.establishmentId + '/users'));
                    const select = document.getElementById('report-doctor-select');
                    let options = '<option value="">Selecione um profissional...</option>';
                    
                    window._usersData = {}; // cache user data
                    
                    usersSnap.forEach(uDoc => {
                        const data = uDoc.data();
                        window._usersData[uDoc.id] = data;
                        
                        // Check if user has a role with transfer percentage
                        let hasPercentage = false;
                        let maxPercentage = 0;
                        
                        if (data.roles && Array.isArray(data.roles)) {
                            data.roles.forEach(roleId => {
                                if (window._rolePercentages[roleId] !== undefined) {
                                    hasPercentage = true;
                                    maxPercentage = Math.max(maxPercentage, window._rolePercentages[roleId]);
                                }
                            });
                        }
                        
                        // Set the calculated max percentage to the user object for later use
                        window._usersData[uDoc.id].calculatedTransferPercentage = maxPercentage;
                        
                        const label = data.fullName ? data.fullName : uDoc.id;
                        const percLabel = hasPercentage ? \` (\${maxPercentage}% Repasse)\` : '';
                        
                        options += \`<option value="\${uDoc.id}">\${label}\${percLabel}</option>\`;
                    });
                    
                    if(select) select.innerHTML = options;

                    // Set current month
                    const now = new Date();
                    document.getElementById('report-competence').value = now.toISOString().slice(0,7);
                } catch(e) {
                    console.error("Erro ao inicializar Relatórios:", e);
                    window.Toast && window.Toast.error("Erro ao carregar lista de profissionais.");
                }
            };

            window.generateTransferReport = async function() {
                const doctorId = document.getElementById('report-doctor-select').value;
                const comp = document.getElementById('report-competence').value; // YYYY-MM
                
                if (!doctorId) return window.Toast && window.Toast.error("Selecione um profissional.");
                if (!comp) return window.Toast && window.Toast.error("Infome a competência Mês/Ano.");
                
                const container = document.getElementById('report-results-container');
                const empty = document.getElementById('report-empty-state');
                const loading = document.getElementById('report-loading');
                
                container.classList.add('hidden');
                empty.classList.add('hidden');
                loading.classList.remove('hidden');
                
                try {
                    const { collection, getDocs, query, where } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
                    
                    // Fetch accounts created/audited by this doctor (assuming attendedBy implies they are the executer)
                    const q = query(
                        collection(window.db, \`institutions/\${window.state.establishmentId}/atendimentos_historico\`),
                        where('faturamento_status', '==', 'AUDITADA'),
                        where('attendedBy', '==', doctorId)
                    );
                    
                    const snap = await getDocs(q);
                    
                    // Filter by competence locally (parsing dates)
                    const results = [];
                    snap.forEach(doc => {
                        const data = doc.data();
                        const dateStr = data.faturamento_data || data.finishTimestamp?.toDate?.().toISOString() || data.timestamp;
                        if (dateStr && typeof dateStr === 'string' && dateStr.startsWith(comp)) {
                            if (data.faturamento_espelho && Array.isArray(data.faturamento_espelho)) {
                                results.push({ id: doc.id, date: dateStr, patientName: data.patientName, mirror: data.faturamento_espelho });
                            }
                        }
                    });
                    
                    loading.classList.add('hidden');
                    
                    if (results.length === 0) {
                        empty.classList.remove('hidden');
                        return;
                    }
                    
                    // Process Data
                    const userObj = window._usersData[doctorId];
                    const percentage = userObj?.calculatedTransferPercentage || 0;
                    
                    let tableHTML = '';
                    let totalBrutoSP = 0;
                    let totalLiquido = 0;
                    
                    results.sort((a,b) => a.date.localeCompare(b.date)).forEach(atendimento => {
                        const localeDate = new Date(atendimento.date).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit', year:'numeric'});
                        
                        atendimento.mirror.forEach(item => {
                            // Convert vl_sp if present
                            let spValue = parseFloat(item.vl_sp) || 0;
                            
                            // Values in DATASUS are divided by 100 for visual currency
                            if (spValue > 0) {
                                spValue = spValue / 100;
                            }
                            
                            const liquidValue = spValue * (percentage / 100);
                            
                            if (spValue > 0) {
                                totalBrutoSP += (spValue * item.qty);
                                totalLiquido += (liquidValue * item.qty);
                                
                                tableHTML += \`
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="p-4 text-sm text-slate-500">\${localeDate}</td>
                                    <td class="p-4 text-sm text-slate-800 font-bold">\${atendimento.patientName || '-'}</td>
                                    <td class="p-4 text-sm text-slate-600">\${item.code} - \${item.description} \${item.qty > 1 ? '<span class="text-[10px] bg-slate-200 px-1 rounded ml-1">x'+item.qty+'</span>' : ''}</td>
                                    <td class="p-4 text-sm text-right text-indigo-500 font-mono">\${window._formatRepasseCurrency(spValue * item.qty)}</td>
                                    <td class="p-4 text-sm text-right text-emerald-600 font-mono font-bold">\${window._formatRepasseCurrency(liquidValue * item.qty)}</td>
                                </tr>
                                \`;
                            }
                        });
                    });
                    
                    if (totalBrutoSP === 0) {
                        empty.classList.remove('hidden');
                        return;
                    }
                    
                    // Update UI
                    document.getElementById('report-title-doctor').textContent = \`Extrato: \${userObj?.fullName || doctorId}\`;
                    const [yyyy, mm] = comp.split('-');
                    document.getElementById('report-subtitle-comp').textContent = \`Competência: \${mm}/\${yyyy}\`;
                    document.getElementById('report-percentage-display').textContent = \`\${percentage}%\`;
                    
                    document.getElementById('report-table-body').innerHTML = tableHTML;
                    document.getElementById('report-summary-gross').textContent = window._formatRepasseCurrency(totalBrutoSP);
                    document.getElementById('report-summary-net').textContent = window._formatRepasseCurrency(totalLiquido);
                    
                    container.classList.remove('hidden');
                    if(window.lucide) window.lucide.createIcons();
                    
                } catch(e) {
                    loading.classList.add('hidden');
                    console.error("Erro ao gerar relatório:", e);
                    window.Toast && window.Toast.error("Erro ao gerar relatório. Verifique o console.");
                }
            };
            
            window.exportToPDF = function() {
                window.print();
            };
        }
        
        setTimeout(() => {
            if (window._reportsUiInitialized) window.initTransferReportUI();
            if (window.lucide) window.lucide.createIcons();
        }, 100);
    </script>
    `;
};
