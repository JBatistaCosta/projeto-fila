import {
    UFS
} from '../../utils/helpers.js';

export const panel = (patients, uid, attendedToday, config, announcementTemplates, currentAnnouncement, isPanelAudioActive, callHistory = []) => {
    // ── SHELL UNIFICADO ─────────────────────────────────────────────────────
    // O conteúdo visual do painel é renderizado em runtime por
    //   src/panel/panelView.js  (instanciado no main.js após este HTML montar).
    // Aqui ficam apenas: botão de ativar áudio + container alvo do mount.
    if (!isPanelAudioActive) {
        return `
        <div class="anti-burn-in p-2 h-screen flex flex-col">
            <div class="flex-grow flex flex-col justify-center">
                <h2 class="text-3xl font-bold mb-6 text-center text-gray-800">Painel de Chamados</h2>
                <div class="bg-white p-8 rounded-lg shadow-xl text-center mx-auto max-w-2xl w-full">
                    <p class="text-xl font-semibold text-gray-700 mb-4">O som do painel está desativado.</p>
                    <p class="text-gray-500 mb-6">Clique no botão abaixo para ativar os avisos sonoros neste dispositivo.</p>
                    <button data-action="activate-panel-audio" class="bg-green-500 hover:bg-green-600 text-white font-bold py-3 px-6 rounded-lg text-lg transition duration-200">
                        Ativar Som
                    </button>
                </div>
            </div>
        </div>`;
    }
    return `
        <div class="anti-burn-in min-h-screen flex flex-col">
            <div id="modal-panel-root" class="flex-grow w-full"></div>
            <div class="fixed bottom-4 left-6 z-10 opacity-80 hover:opacity-100 transition-opacity">
                <div class="backdrop-blur-md bg-white/30 border border-white/40 shadow-lg rounded-lg px-3 py-1.5 flex items-center gap-2">
                    <div class="h-6 w-6 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-md flex items-center justify-center text-white text-[10px] font-bold">drJB</div>
                    <div class="flex flex-col text-left">
                        <span class="text-[9px] text-gray-600 leading-none">Solução tecnológica</span>
                        <span class="text-[10px] font-bold text-gray-800 leading-none">João Batista Costa</span>
                    </div>
                </div>
            </div>
        </div>`;
};

export const announcements = (patients, uid, attended, config, templates) => {
    const templatesHtml = templates.map(template => {
        return `
        <div class="flex justify-between items-center bg-gray-50 p-3 rounded-lg">
            <p class="text-gray-700 text-left flex-1">${template.text}</p>
            <div class="flex items-center gap-2 ml-4">
                <button data-action="play-template-announcement" data-id="${template.id}" class="p-2 bg-green-500 hover:bg-green-600 text-white rounded-full" title="Reproduzir Modelo">
                   <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" /></svg>
                </button>
                 <button data-action="delete-template-announcement" data-id="${template.id}" class="p-2 bg-red-500 hover:bg-red-600 text-white rounded-full" title="Excluir Modelo">
                     <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg>
                </button>
            </div>
        </div>
`;
    }).join('');
    return `
        <h2 class="text-2xl font-semibold mb-4 text-gray-700">Avisos Sonoros</h2>
        <div class="bg-white p-6 rounded-lg shadow-md mb-6">
            <h3 class="text-xl font-semibold mb-4 border-b pb-2">Emitir Novo Aviso</h3>
            <div class="space-y-4">
                <textarea id="announcement-text" class="w-full p-2 border rounded-md" rows="3" placeholder="Digite a sua mensagem aqui..."></textarea>
                <div class="flex gap-4">
                    <button data-action="play-announcement" class="flex-1 bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-3 px-4 rounded-lg">Reproduzir</button>
                    <button data-action="create-announcement-template" class="flex-1 bg-gray-500 hover:bg-gray-600 text-white font-bold py-3 px-4 rounded-lg">Criar Modelo</button>
                </div>
            </div>
        </div>
        <div class="bg-white p-6 rounded-lg shadow-md">
            <h3 class="text-xl font-semibold mb-4 border-b pb-2">Modelos Salvos</h3>
            <div class="space-y-2">${templatesHtml || '<p class="text-gray-500">Nenhum modelo salvo.</p>'}</div>
        </div>
`;
};

export const config = (patients, uid, attendedToday, configData, announcementTemplates, currentAnnouncement, isPanelAudioActive, state) => {
    const renderRoomInputs = () => {
        let inputsHtml = '';
        const count = state.config.roomCount || 0;
        const rooms = state.config.rooms || [];
        for (let i = 0; i < count; i++) {
            const roomName = rooms[i] || '';
            inputsHtml += `<div>
                <label for="room-name-${i}" class="block text-sm font-medium text-gray-700">Sala ${i + 1}</label>
                <input type="text" id="room-name-${i}" value="${roomName}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 room-name-input">
            </div>`;
        }
        return inputsHtml;
    };

    return `
        <h2 class="text-2xl font-semibold mb-4 text-gray-700">Configurações do Sistema</h2>
    <form id="config-form" class="bg-white p-6 rounded-lg shadow-md space-y-8">

        <fieldset class="border p-4 rounded-md">
            <legend class="text-lg font-semibold px-2">Configurações de Áudio</legend>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
                <div>
                    <label for="tts-volume" class="block text-sm font-medium text-gray-700">Volume da Voz (<span id="tts-volume-label">${state.config.ttsVolume}</span>)</label>
                    <input type="range" id="tts-volume" min="0" max="10" value="${state.config.ttsVolume}" class="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer">
                </div>
                <div>
                    <label for="bell-volume" class="block text-sm font-medium text-gray-700">Volume do Sino (<span id="bell-volume-label">${state.config.bellVolume}</span>)</label>
                    <input type="range" id="bell-volume" min="0" max="10" value="${state.config.bellVolume}" class="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer">
                </div>
            </div>
        </fieldset>

        <fieldset class="border p-4 rounded-md">
            <legend class="text-lg font-semibold px-2">Identidade Visual</legend>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
                <div>
                    <label for="logo1-upload" class="block text-sm font-medium text-gray-700">Logo 1 (Instituição)</label>
                    <input type="file" id="logo1-upload" accept="image/*" class="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100">
                    <button type="button" data-logo-codigo="logo1" class="mt-2 px-3 py-2 text-sm font-semibold rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Converte a imagem em código (SVG) ou cria um logo com texto; não usa o Storage">🎨 Logo em código</button>
                    <img id="logo1-preview" src="${configData.logo1_url}" class="mt-2 h-20 ${configData.logo1_url ? '' : 'hidden'}">
                </div>
                        <div>
                            <label for="logo2-upload" class="block text-sm font-medium text-gray-700">Logo 2 (Mantenedora)</label>
                            <input type="file" id="logo2-upload" accept="image/*" class="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100">
                                <button type="button" data-logo-codigo="logo2" class="mt-2 px-3 py-2 text-sm font-semibold rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Converte a imagem em código (SVG) ou cria um logo com texto; não usa o Storage">🎨 Logo em código</button>
                    <img id="logo2-preview" src="${configData.logo2_url}" class="mt-2 h-20 ${configData.logo2_url ? '' : 'hidden'}">
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="border p-4 rounded-md">
                        <legend class="text-lg font-semibold px-2">Informações da Instituição</legend>
                        <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mt-2">
                            <div class="md:col-span-3">
                                <label for="config-nome" class="block text-sm font-medium text-gray-700">Nome da Instituição</label>
                                <input type="text" id="config-nome" value="${state.config.nomeInstituicao}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>

                            <div class="md:col-span-1">
                                <label for="config-cnes" class="block text-sm font-medium text-gray-700">CNES</label>
                                <input type="text" id="config-cnes" value="${state.config.cnes || ''}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2" placeholder="0000000">
                            </div>
                            <div class="md:col-span-4">
                                <label for="config-endereco" class="block text-sm font-medium text-gray-700">Endereço</label>
                                <input type="text" id="config-endereco" value="${state.config.endereco}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>

                            <div class="md:col-span-2">
                                <label for="config-cidade" class="block text-sm font-medium text-gray-700">Cidade</label>
                                <input type="text" id="config-cidade" value="${state.config.cidade}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>

                            <div class="md:col-span-2">
                                <label for="config-uf" class="block text-sm font-medium text-gray-700">UF</label>
                                <select id="config-uf" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                                    <option value="">Selecione</option>
                                    ${UFS.map(uf => `
                                <option value="${uf}" ${uf === (state.config.uf || '') ? 'selected' : ''}>
                                    ${uf}
                                </option>
                            `).join('')}
                                </select>
                            </div>

                            <div class="md:col-span-2">
                                <label for="config-contato1" class="block text-sm font-medium text-gray-700">Telefone de Contato 1</label>
                                <input type="text" id="config-contato1" value="${state.config.contato1}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>
                            <div class="md:col-span-2">
                                <label for="config-contato2" class="block text-sm font-medium text-gray-700">Telefone de Contato 2</label>
                                <input type="text" id="config-contato2" value="${state.config.contato2}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>
                            <div class="md:col-span-2">
                                <label for="config-mantenedora" class="block text-sm font-medium text-gray-700">Nome da Mantenedora</label>
                                <input type="text" id="config-mantenedora" value="${state.config.nomeMantenedora || ''}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>
                            <div class="md:col-span-2">
                                <label for="config-secundaria" class="block text-sm font-medium text-gray-700">Nome da Mantenedora Secundária</label>
                                <input type="text" id="config-secundaria" value="${state.config.nomeSecundaria || ''}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                            </div>
                            <div class="md:col-span-2">
                                <label for="config-admin-name" class="block text-sm font-medium text-gray-700">Nome do Administrador</label>
                                <input type="text" id="config-admin-name" value="${state.config.adminName || ''}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2" placeholder="Nome completo">
                            </div>
                            <div class="md:col-span-2">
                                <label for="config-admin-email" class="block text-sm font-medium text-gray-700">E-mail do Administrador</label>
                                <input type="email" id="config-admin-email" value="${state.config.adminEmail || ''}" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2" placeholder="admin@email.com">
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="border p-4 rounded-md border-emerald-200 bg-emerald-50/30">
                        <legend class="text-lg font-semibold px-2 text-emerald-800">Estrutura de Ambientes (Lotação)</legend>
                        <p class="text-sm text-gray-600 mt-2 mb-4">
                            Gerencie os ambientes físicos da instituição — consultórios, salas, leitos, farmácias, etc.
                            Os ambientes marcados como <strong>🏥 Aparece no login</strong> são exibidos na etapa de seleção de lotação
                            quando os profissionais entram no sistema.
                        </p>
                        <button type="button" onclick="window.openLocationsAdmin()"
                            class="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition shadow-sm">
                            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                            </svg>
                            Gerenciar Ambientes e Lotação
                        </button>
                        <!-- Campos legados (compatibilidade retroativa) -->
                        <details class="mt-4">
                            <summary class="text-xs text-gray-400 cursor-pointer hover:text-gray-600">⚙ Configuração legada de salas (texto simples)</summary>
                            <div class="mt-3">
                                <label for="room-count" class="block text-sm font-medium text-gray-700">Número de Salas</label>
                                <input type="number" id="room-count" min="1" value="${state.config.roomCount}" class="mt-1 block w-32 rounded-md border-gray-300 shadow-sm p-2">
                            </div>
                            <div id="room-names-container" class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                                ${renderRoomInputs()}
                            </div>
                        </details>
                    </fieldset>

                    <fieldset class="border p-4 rounded-md">
                        <legend class="text-lg font-semibold px-2">Gestão de Farmácia e Suprimentos</legend>
                        <div class="mt-2">
                            <label class="flex items-center space-x-3 cursor-pointer">
                                <input type="checkbox" id="config-strict-inventory" class="form-checkbox h-5 w-5 text-blue-600 rounded bg-gray-100 border-gray-300 focus:ring-blue-500" ${state.config.strict_inventory_control ? 'checked' : ''}>
                                <div class="flex flex-col">
                                    <span class="text-sm font-bold text-gray-800">Ativar Controlo Rigoroso de Estoque (FEFO)</span>
                                    <span class="text-xs text-gray-500">Exige bipe de código de barras, Lote e Validade em todas as movimentações.</span>
                                </div>
                            </label>
                        </div>
                    </fieldset>

                    <div>
                        <button type="button" data-action="save-config" class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-4 rounded-lg">Salvar Configurações</button>
                    </div>
                </form>
                `;
};
