export const getPrescriptionItemBadgeHtml = (isStandardized) => {
    return isStandardized
        ? `<span class="px-2 py-0.5 mt-1 rounded text-[10px] bg-slate-100 text-slate-500 font-bold border border-slate-200">PADRONIZADO</span>`
        : `<span class="px-2 py-0.5 mt-1 rounded text-[10px] bg-amber-100 text-amber-700 font-bold border border-amber-200" title="Item não faz parte da lista normal desta unidade">ESPECIAL / NÃO PADRONIZADO</span>`;
};

export const createStandardizedAlertHtml = (itemName) => {
    return `
        <div class="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800 text-sm flex gap-3 shadow-sm">
            <i data-lucide="alert-triangle" class="w-5 h-5 text-amber-500 shrink-0"></i>
            <div>
                <strong>Atenção:</strong> O item <b>${itemName}</b> não está marcado como padronizado neste hospital.<br>
                <label class="flex items-center gap-2 mt-2 font-medium cursor-pointer">
                    <input type="checkbox" id="chk-special-request" class="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500" required>
                    Confirmo que é uma Prescrição Especial / Excepcional
                </label>
            </div>
        </div>
    `;
};
