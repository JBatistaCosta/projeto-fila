export function getLocationIcon(code) {
    if (!code) return 'layout-grid';
    if (code.includes('BUILDING')) return 'building-2';
    if (code.includes('BED') || code.includes('ICU') || code.includes('WARD') || code.includes('CRIB')) return 'bed';
    if (code.includes('SURGICAL') || code.includes('DELIVERY')) return 'stethoscope';
    if (code.includes('CONSULTATION') || code.includes('TRIAGE')) return 'activity';
    if (code.includes('WAITING') || code.includes('RECEPTION')) return 'users';
    if (code.includes('STORAGE') || code.includes('CME') || code.includes('PHARMACY')) return 'archive';
    if (code.includes('PARKING')) return 'car';
    if (code.includes('IT') || code.includes('ADMIN') || code.includes('MEETING')) return 'monitor';
    return 'layout-grid';
}

export function renderLocationTree(locations, parentId = null, locationTypes = []) {
    // 1. Filtrar o array locations onde loc.parent_id === parentId
    // Ordenar por position e fallback por order alfabético
    const children = locations
        .filter(loc => loc.parent_id === parentId)
        .sort((a, b) => (a.position - b.position) || a.name.localeCompare(b.name));

    let html = '';

    // 2. Iterar
    children.forEach(loc => {
        const hasChildren = locations.some(child => child.parent_id === loc.id);
        const typeDef = locationTypes.find(t => t.code === loc.type_code) || { name: loc.type_code };
        const icon = getLocationIcon(loc.type_code);

        // Contêiner de filhos
        const childrenContainerId = `children-of-${loc.id}`;

        html += `
            <div class="ml-4 border-l border-slate-700 pl-4 py-1 relative">
                <div class="absolute top-4 -left-[17px] w-4 h-px bg-slate-700"></div>
                <div class="flex items-center gap-2 group">
                    <button type="button" data-action="toggle" data-target="${childrenContainerId}" class="p-1 hover:bg-slate-800 rounded z-10 bg-slate-900 focus:outline-none">
                        ${hasChildren ? `<i data-lucide="chevron-down" class="w-3 h-3 text-slate-400 chevron-icon transition-transform"></i>` : `<div class="w-3 h-3"></div>`}
                    </button>
                    
                    <div draggable="true" data-action="drag-node" data-id="${loc.id}" data-parent="${loc.parent_id}" class="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg hover:border-indigo-500/50 transition-all min-w-[380px] cursor-grab active:cursor-grabbing">
                        <i data-lucide="${icon}" class="w-4 h-4 text-slate-400 pointer-events-none"></i>
                        <div class="flex-1 flex flex-col pointer-events-none">
                            <div class="flex items-center gap-2">
                                <span class="text-sm font-medium text-slate-200">${loc.name}</span>
                                <span class="text-[9px] text-slate-500 uppercase tracking-wider bg-slate-950 px-1 rounded border border-slate-800">${typeDef.name}</span>
                                ${typeDef.is_bed ? '<span class="text-[9px] text-blue-300 uppercase tracking-wider bg-blue-900/40 px-1 rounded border border-blue-800">LEITO</span>' : ''}
                            </div>
                        </div>

                        <div class="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity border-l border-slate-800 pl-2 ml-2">
                            <div class="flex flex-col gap-0.5 mr-1">
                                <button type="button" data-action="move-up" data-id="${loc.id}" class="p-0.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded"><i data-lucide="arrow-up" class="w-3 h-3 pointer-events-none"></i></button>
                                <button type="button" data-action="move-down" data-id="${loc.id}" class="p-0.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded"><i data-lucide="arrow-down" class="w-3 h-3 pointer-events-none"></i></button>
                            </div>
                            <button type="button" title="Editar" data-action="edit" data-id="${loc.id}" data-name="${loc.name}" data-type="${loc.type_code}" class="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded"><i data-lucide="pencil" class="w-3.5 h-3.5 pointer-events-none"></i></button>
                            <button type="button" title="Adicionar Filho" data-action="add-child" data-id="${loc.id}" class="p-1.5 text-emerald-500 hover:bg-emerald-500/10 rounded"><i data-lucide="plus" class="w-3.5 h-3.5 pointer-events-none"></i></button>
                            <button type="button" title="Excluir" data-action="delete" data-id="${loc.id}" class="p-1.5 text-red-500 hover:bg-red-500/10 rounded"><i data-lucide="trash-2" class="w-3.5 h-3.5 pointer-events-none"></i></button>
                        </div>
                    </div>
                </div>
                
                <!-- 3. Mágica da Recursão -->
                <div id="${childrenContainerId}" class="children-container transition-all">
                    ${hasChildren ? renderLocationTree(locations, loc.id, locationTypes) : ''}
                </div>
            </div>
        `;
    });

    return html;
}
