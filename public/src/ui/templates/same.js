export const same = () => {
    return `
        <div class="animate-in fade-in duration-500">
            <div class="bg-white border text-gray-800 rounded-2xl overflow-hidden shadow-xl min-h-[500px]">
                <div class="p-6 border-b flex justify-between items-center bg-gray-50">
                    <h3 class="text-xl font-bold flex items-center gap-2">
                        <span class="w-8 h-8 bg-amber-100 text-amber-600 rounded-lg flex items-center justify-center">
                            <i data-lucide="folder-open" class="w-5 h-5"></i>
                        </span>
                        SAME - Arquivo Médico
                    </h3>
                </div>
                <div class="p-6">
                    <div class="flex flex-col md:flex-row gap-3 mb-6">
                        <div class="relative flex-1">
                            <span class="absolute inset-y-0 left-0 flex items-center pl-3">
                                <i data-lucide="search" class="w-5 h-5 text-gray-400"></i>
                            </span>
                            <input type="text" id="same-search-input" placeholder="Buscar por Nome, Prontuário, CPF ou CNS..."
                                class="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition shadow-sm outline-none">
                        </div>
                        <button data-action="search-same"
                            class="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold transition shadow-md whitespace-nowrap">
                            Buscar
                        </button>
                    </div>
                    
                    <div id="same-results" class="space-y-4">
                        <div class="p-16 text-center text-gray-400 flex flex-col items-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
                            <i data-lucide="file-search" class="w-16 h-16 mb-4 text-gray-300"></i>
                            <p class="text-lg">Pesquise para encontrar prontuários de pacientes.</p>
                            <p class="text-sm mt-2">Busque por Nome, Prontuário, CNS ou CPF.</p>
                        </div>
                    </div>
                </div>
                <!-- Detalhe do Paciente -->
                <div id="same-patient-detail" class="hidden p-6 border-t bg-gray-50"></div>
            </div>
        </div>
    `;
};
