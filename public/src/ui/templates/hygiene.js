import { formatTimestamp } from '../../utils/helpers.js';

export const hygiene = (state) => {
    // Collect dirty or cleaning beds from the global configuration
    const cleaningBeds = state.config?.cleaningBeds || [];
    const dirties = state.config?.dirtyBeds || [];

    // We combine them into a single list
    const tasks = [
        ...dirties.map(b => ({ bed: b, type: 'DIRTY', label: 'Aguardando Limpeza', color: 'amber', icon: '🧹', since: b.dirty_at || Date.now() })),
        ...cleaningBeds.map(b => ({ bed: b, type: 'CLEANING', label: 'Em Limpeza', color: 'blue', icon: '🧼', since: b.start_cleaning_at || Date.now() }))
    ];

    // Note: To simplify the object model for now without migrating everything,
    // we assume cleaningBeds and dirtyBeds are just arrays of strings (Bed IDs).
    // Let's refine them if they are objects. For MVP they are strings:
    const tasksFinal = [
        ...dirties.map(id => ({ id, type: 'DIRTY', label: 'Aguardando Limpeza', color: 'amber', icon: '🚩', bg: 'bg-amber-50', border: 'border-amber-200' })),
        ...cleaningBeds.map(id => ({ id, type: 'CLEANING', label: 'Em Limpeza', color: 'blue', icon: '🧼', bg: 'bg-blue-50', border: 'border-blue-200' }))
    ];

    if (tasksFinal.length === 0) {
        return `
            <div class="h-[calc(100vh-var(--header-height)-var(--mobile-nav-height))] sm:h-full flex flex-col bg-slate-50 relative pb-[var(--mobile-nav-height)] sm:pb-0">
                <div class="p-4 bg-white flex justify-between items-center shadow-sm shrink-0 border-b">
                    <h1 class="text-xl font-black text-slate-800 flex items-center gap-2">
                        <span class="p-2 bg-emerald-100 text-emerald-600 rounded-xl">✨</span>
                        Apoio & Higienização
                    </h1>
                </div>
                <div class="flex-1 flex flex-col items-center justify-center p-6 text-center">
                    <div class="w-24 h-24 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center text-4xl mb-4">✨</div>
                    <h2 class="text-xl font-bold text-slate-700">Tudo Limpo!</h2>
                    <p class="text-slate-500 mt-2">Não há leitos aguardando higienização no momento.</p>
                </div>
            </div>
        `;
    }

    return `
        <div class="h-[calc(100vh-var(--header-height)-var(--mobile-nav-height))] sm:h-full flex flex-col bg-slate-50 relative pb-[var(--mobile-nav-height)] sm:pb-0">
            <!-- Header -->
            <div class="p-4 bg-white flex justify-between items-center shadow-sm shrink-0 border-b">
                <h1 class="text-xl font-black text-slate-800 flex items-center gap-2">
                    <span class="p-2 bg-indigo-100 text-indigo-600 rounded-xl">🧹</span>
                    Apoio & Higienização
                </h1>
            </div>

            <!-- Content Area -->
            <div class="p-4 flex-1 overflow-y-auto w-full max-w-2xl mx-auto space-y-4 pb-24">
               ${tasksFinal.map(t => `
                   <div class="bg-white p-5 rounded-2xl shadow-sm border ${t.border} flex flex-col gap-4">
                       <div class="flex justify-between items-start">
                           <div>
                               <h3 class="text-2xl font-black text-slate-800">Leito ${t.id}</h3>
                               <p class="text-sm font-bold text-${t.color}-600 flex items-center gap-1 mt-1">
                                   <span>${t.icon}</span> ${t.label}
                               </p>
                           </div>
                           <div class="text-right">
                               <p class="text-xs text-slate-400 font-semibold uppercase tracking-wider">Setor</p>
                               <p class="text-sm font-bold text-slate-700">Internamento</p>
                           </div>
                       </div>
                       
                       <div class="pt-4 border-t border-slate-100 flex gap-3">
                           ${t.type === 'DIRTY' ? `
                               <button onclick="window.startBedCleaning('${t.id}')" class="flex-1 bg-${t.color}-500 hover:bg-${t.color}-600 text-white font-bold py-3 rounded-xl flex justify-center items-center gap-2 transition active:scale-95 shadow-sm">
                                   <span class="text-xl">📷</span> Ler QR Code e Iniciar
                               </button>
                           ` : `
                               <button onclick="window.finishBedCleaning('${t.id}')" class="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 rounded-xl flex justify-center items-center gap-2 transition active:scale-95 shadow-sm">
                                   <span class="text-xl">✅</span> Finalizar Limpeza
                               </button>
                           `}
                       </div>
                   </div>
               `).join('')}
            </div>
        </div>
    `;
};
