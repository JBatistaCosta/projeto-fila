import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    institutionNow,
    UFS
} from '../../utils/helpers.js';

export const reception = (patients, _uid, _attended, _config, _annTemplates, _annCurrent, _isPanelAudio, _cadastro, canEdit = false) => {
    const waitingForTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem');
    setTimeout(_bindReceptionListeners, 100);

    const _recSavedId = (JSON.parse(localStorage.getItem('receptionSettings') || '{}'))['reception-station'] || '';
    const _recRooms = (typeof state !== 'undefined' && state.receptionRooms) || [];
    const _recRoom = _recRooms.find(r => r.id === _recSavedId);
    const _recRoomBadge = _recRoom
        ? `<span class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">${_recRoom.name}</span>`
        : (_recSavedId
            ? `<span class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">Guichê configurado</span>`
            : `<button onclick="document.getElementById('reception-config-panel').classList.remove('hidden');document.getElementById('reception-config-panel').scrollIntoView({behavior:'smooth',block:'nearest'})"
                   class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300 animate-pulse cursor-pointer hover:bg-red-200" title="Configure o guichê de recepção">
                   ⚠ Configurar Guichê
               </button>`);

    return `
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-semibold text-gray-700 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                Recepção - Admissão de Pacientes
                ${_recRoomBadge}
            </h2>
            <div class="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                <button onclick="window.FinishedAttendancesModal.openModal()"
                        class="bg-blue-50 flex-1 sm:flex-none border border-blue-200 hover:bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition" title="Consultar histórico de atendimentos finalizados">
                    📋 <span class="hidden sm:inline">Finalizados</span>
                </button>
                <button onclick="document.getElementById('reception-config-panel').classList.toggle('hidden')"
                        class="bg-gray-200 flex-1 sm:flex-none hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition mt-2 sm:mt-0">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                    <span class="hidden md:inline">Configurar Guichê</span>
                </button>
            </div>
        </div>

        <div id="reception-config-panel" class="hidden bg-blue-50 border border-blue-200 p-4 rounded-lg mb-4 shadow-sm">
            <div class="flex items-center justify-between mb-3">
                <h3 class="font-bold text-blue-800 text-sm uppercase">Dados do Operador (Salvos neste computador)</h3>
                <button onclick="document.getElementById('reception-config-panel').classList.add('hidden')"
                    class="text-blue-400 hover:text-blue-700 hover:bg-blue-200 rounded-lg p-1 transition" title="Recolher painel">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Guichê / Estação</label>
                    ${(() => {
                        const _savedId = (JSON.parse(localStorage.getItem('receptionSettings')||'{}'))['reception-station']||'';
                        const _rooms = state.receptionRooms || [];
                        return `<select id="local-reception-station" onchange="window.saveLocalSettings('reception')" class="w-full border rounded p-2 text-sm">
                            <option value="">— Definir Recepção para Chamado —</option>
                            ${_rooms.map(r => `<option value="${r.id}" ${r.id === _savedId ? 'selected' : ''}>${r.name}</option>`).join('')}
                        </select>`;
                    })()}
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Operador</label>
                    <input type="text" id="local-reception-name"
                        value="${(JSON.parse(localStorage.getItem('receptionSettings')||'{}'))['reception-name']||''}"
                        onchange="window.saveLocalSettings('reception')"
                        class="w-full border rounded p-2 text-sm" placeholder="Ex: Maria Silva">
                </div>
            </div>
            <div class="mt-4 flex justify-end">
                <button onclick="window.saveLocalSettings('reception')" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">Salvar Dados</button>
            </div>
            <p class="text-xs text-blue-600 mt-2">* Estes dados são usados para identificação do operador e guichê.</p>
        </div>
        
        <div class="bg-white p-4 rounded-lg shadow-md mb-6">
            <label for="reception-search-input" class="block text-sm font-medium text-gray-700">Buscar Paciente Cadastrado (Nome, Prontuário, CPF ou CNS)</label>
            <div class="flex items-end gap-2 mt-1">
                <div class="relative flex-1">
                    <input type="text" id="reception-search-input"
                        class="block w-full rounded-md border-gray-300 shadow-sm p-2 pr-8"
                        placeholder="Buscar por nome, CPF, CNS ou prontuário..."
                        oninput="document.getElementById('reception-search-clear').classList.toggle('hidden', !this.value)"
                        onkeydown="if(event.key==='Enter'){event.preventDefault();document.querySelector('[data-action=search-patient-reception]').click();}">
                    <button type="button" id="reception-search-clear"
                        class="hidden absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-xl leading-none font-bold"
                        onclick="document.getElementById('reception-search-input').value='';this.classList.add('hidden');document.getElementById('reception-search-results').innerHTML='';document.getElementById('reception-search-input').focus();"
                        title="Limpar busca">×</button>
                </div>
                <button data-action="search-patient-reception" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg whitespace-nowrap">Buscar</button>
                <button type="button" data-action="scan-qr-reception"
                    class="p-2 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg transition"
                    title="Ler QR Code do prontuário/carteirinha do paciente">
                    <svg class="h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                        <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                    </svg>
                </button>
            </div>
            <div id="reception-search-results" class="mt-2"></div>
        </div>

        <div class="bg-white p-6 rounded-lg shadow-md mb-6">
            <h3 class="text-base font-semibold text-gray-700 mb-4 border-b pb-2">Incluir na Fila de Atendimento</h3>
            <form id="add-patient-form" class="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                <input type="hidden" id="imported-prontuario">
                <div class="md:col-span-2">
                    <label for="patient-name" class="block text-sm font-medium text-gray-700">Nome Completo <span class="text-red-500">*</span></label>
                    <input type="text" id="patient-name" required class="block w-full rounded-md border-gray-300 shadow-sm p-2 mt-1">
                </div>
                <div>
                    <label for="patient-birthdate" class="block text-sm font-medium text-gray-700">Data de Nascimento <span class="text-red-500">*</span></label>
                    <div class="flex items-center gap-2 mt-1">
                        <input type="date" id="patient-birthdate" required class="block w-full rounded-md border-gray-300 shadow-sm p-2">
                        <button type="button" data-action="calculate-age" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-3 rounded-lg text-xs whitespace-nowrap">Calcular</button>
                    </div>
                    <span id="calculated-age" class="text-sm font-medium text-gray-900 mt-1 inline-block"></span>
                </div>
                <div class="md:col-span-1">
                    <label class="block text-sm font-medium text-gray-700 mb-1">Sexo</label>
                    <input type="hidden" id="patient-sexo" name="patient-sexo" value="">
                    <div class="flex gap-1.5">
                        <button type="button" data-sexo-queue="M" title="Masculino"
                            class="sexo-queue-btn flex-1 py-2 rounded-lg border border-blue-200 font-bold text-blue-600 hover:bg-blue-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                            <span class="text-lg leading-none">♂</span><span class="text-[10px]">M</span>
                        </button>
                        <button type="button" data-sexo-queue="F" title="Feminino"
                            class="sexo-queue-btn flex-1 py-2 rounded-lg border border-pink-200 font-bold text-pink-600 hover:bg-pink-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                            <span class="text-lg leading-none">♀</span><span class="text-[10px]">F</span>
                        </button>
                        <button type="button" data-sexo-queue="I" title="Indeterminado"
                            class="sexo-queue-btn flex-1 py-2 rounded-lg border border-purple-200 font-bold text-purple-600 hover:bg-purple-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                            <span class="text-lg leading-none">⚧</span><span class="text-[10px]">I</span>
                        </button>
                    </div>
                </div>
                <!-- CPF e CNS — opcionais, facilitam preenchimento de documentos -->
                <div>
                    <label for="patient-cpf" class="block text-sm font-medium text-gray-700">CPF <span class="text-gray-400 font-normal text-xs">(opcional)</span></label>
                    <input type="text" id="patient-cpf" name="patient-cpf" inputmode="numeric" maxlength="14"
                           placeholder="000.000.000-00" data-mask="000.000.000-00"
                           class="block w-full rounded-md border-gray-300 shadow-sm p-2 mt-1 font-mono text-sm">
                </div>
                <div>
                    <label for="patient-cns" class="block text-sm font-medium text-gray-700">CNS <span class="text-gray-400 font-normal text-xs">(opcional)</span></label>
                    <input type="text" id="patient-cns" name="patient-cns" inputmode="numeric" maxlength="19"
                           placeholder="000 0000 0000 0000" data-mask="000 0000 0000 0000"
                           class="block w-full rounded-md border-gray-300 shadow-sm p-2 mt-1 font-mono text-sm">
                </div>
                <div class="md:col-span-3 flex items-center gap-8 pt-2">
                    <div class="flex items-center">
                        <input id="is-priority" type="checkbox" class="h-4 w-4 text-blue-600 border-gray-300 rounded">
                        <label for="is-priority" class="ml-3 text-sm font-medium text-gray-700">Prioridade?</label>
                    </div>
                    <div class="flex items-center">
                        <input id="is-return" type="checkbox" class="h-4 w-4 text-blue-600 border-gray-300 rounded">
                        <label for="is-return" class="ml-3 text-sm font-medium text-gray-700">Paciente em Retorno?</label>
                    </div>
                </div>
                <div class="md:col-span-3 flex gap-4">
                    <button type="submit" class="flex-1 bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 px-4 rounded-lg">Adicionar Paciente</button>
                    <button type="button" data-action="send-to-radiology" class="flex-1 bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 px-4 rounded-lg">Exame RX</button>
                </div>
            </form>
        </div>
        
        <div class="bg-white p-6 rounded-lg shadow-md">
            <h3 class="text-xl font-semibold mb-2 border-b pb-2">Aguardando Triagem (${waitingForTriage.length})</h3>
            <div class="overflow-x-auto">
                <table class="w-full text-sm">
                    <thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th>Cód. Atend.</th><th>Nº Prontuário</th><th>Nome</th><th>Tipo</th><th>Data Nasc.</th><th>Idade</th><th>Status</th><th>Ações</th></tr></thead>
                    <tbody>${waitingForTriage.length > 0 ? waitingForTriage.map(p => `
                        <tr class="bg-white border-b hover:bg-gray-50">
                            <td>${p.visitId || '-'}</td>
                            <td>${p.prontuario || '-'}</td>
                            <td>${p.name}</td>
                            <td class="text-center font-bold">${p.isPriority ? 'P' : 'C'}</td>
                            <td>${formatBirthdateString(p.birthdate)}</td>
                            <td>${p.age}</td>
                            <td><span class="px-2 py-1 text-xs rounded-full ${p.status === 'chamado-triagem' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100'}">${p.status === 'chamado-triagem' ? 'CHAMADO' : 'AGUARDANDO'}</span></td>
                            <td>
                                <div class="flex items-center gap-1">
                                    <button data-action="print-ficha" data-id="${p.id}" class="text-gray-400 hover:text-blue-600 p-1.5 rounded-full hover:bg-blue-50 transition" title="Ficha de Atendimento">📄</button>
                                    <button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1.5 rounded-full hover:bg-red-50 transition" title="Excluir Cadastro"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg></button>
                                </div>
                            </td>
                        </tr>`).join('') : '<tr><td colspan="8" class="text-center py-4">Nenhum paciente.</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>`;
};

// ─── Input helpers (masked display, raw storage) ──────────────────────────
function _applyMask(value, mask) {
    let v = value.replace(/\D/g, '');
    let r = '';
    let vi = 0;
    for (let i = 0; i < mask.length && vi < v.length; i++) {
        if (mask[i] === '0') { r += v[vi++]; }
        else { r += mask[i]; }
    }
    return r;
}

function _bindCadastroListeners() {
    // Auto-uppercase name fields
    ['nomeCompleto', 'nomeMae', 'nomePai'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
            const pos = el.selectionStart;
            el.value = el.value.toUpperCase();
            el.setSelectionRange(pos, pos);
        });
    });

    // CPF mask: 000.000.000-00
    const cpfEl = document.getElementById('cpf');
    if (cpfEl) cpfEl.addEventListener('input', () => { cpfEl.value = _applyMask(cpfEl.value, '000.000.000-00'); });

    // CNS mask: 000 0000 0000 0000
    const cnsEl = document.getElementById('cns');
    if (cnsEl) cnsEl.addEventListener('input', () => { cnsEl.value = _applyMask(cnsEl.value, '000 0000 0000 0000'); });

    // Data de nascimento: máscara dd/mm/aaaa + badge de idade + blindagem rollover
    const dataNascEl = document.getElementById('dataNascimento');
    const ageBadge = document.getElementById('age-badge');
    if (dataNascEl) {
        const _setInvalid = (msg) => {
            if (ageBadge) { ageBadge.textContent = msg; ageBadge.className = 'ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700'; }
            dataNascEl.dataset.invalid = '1';
        };
        dataNascEl.addEventListener('input', () => {
            dataNascEl.value = _applyMask(dataNascEl.value, '00/00/0000');
            if (!ageBadge) return;
            const raw = dataNascEl.value.replace(/\D/g, '');
            if (raw.length < 8) { ageBadge.classList.add('hidden'); delete dataNascEl.dataset.invalid; return; }
            const d = parseInt(raw.substring(0, 2), 10);
            const mInput = parseInt(raw.substring(2, 4), 10);
            const y = parseInt(raw.substring(4, 8), 10);
            // Blindagem contra Date rollover (ex: 31/02 → 03/03)
            const birth = new Date(y, mInput - 1, d);
            if (birth.getFullYear() !== y || (birth.getMonth() + 1) !== mInput || birth.getDate() !== d) {
                _setInvalid('Data inexistente'); return;
            }
            // Comparar com data atual no fuso da instituição
            const now = institutionNow();
            const nowDate = new Date(now.year, now.month - 1, now.day);
            if (birth > nowDate) { _setInvalid('Data futura'); return; }
            let age = now.year - y;
            if (now.month < mInput || (now.month === mInput && now.day < d)) age--;
            if (age > 130 || age < 0) {
                _setInvalid('ERRO');
            } else {
                ageBadge.textContent = `${age} anos`;
                ageBadge.className = 'ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700';
                delete dataNascEl.dataset.invalid;
            }
        });
    }

    // Phone masks (contato principal + emergência)
    ['tel1', 'tel2', 'emergency-tel'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => { el.value = _applyMask(el.value, '(00) 00000-0000'); });
    });

    // CEP mask + auto-fill address (with loader and IBGE)
    const cepEl = document.getElementById('cep');
    if (cepEl) {
        cepEl.addEventListener('input', () => { cepEl.value = _applyMask(cepEl.value, '00000-000'); });
        cepEl.addEventListener('blur', async () => {
            const cep = cepEl.value.replace(/\D/g, '');
            if (cep.length !== 8) return;
            // Show loader
            const loaderEl = document.getElementById('cep-loader');
            if (loaderEl) loaderEl.classList.remove('hidden');
            cepEl.disabled = true;
            try {
                const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
                const d = await r.json();
                if (d.erro) {
                    if (typeof Toast !== 'undefined') Toast.warning('CEP não encontrado. Preencha o endereço manualmente.');
                    ['logradouro', 'bairro', 'cidade', 'uf', 'ibge'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
                } else {
                    const fill = (id, val) => { const e = document.getElementById(id); if (e && val) e.value = val; };
                    fill('logradouro', d.logradouro?.toUpperCase());
                    fill('bairro', d.bairro?.toUpperCase());
                    fill('cidade', d.localidade?.toUpperCase());
                    fill('uf', d.uf?.toUpperCase());
                    fill('ibge', d.ibge || '');
                    document.getElementById('numero')?.focus();
                }
            } catch (_) {
                if (typeof Toast !== 'undefined') Toast.error('Erro ao buscar CEP. Verifique sua conexão.');
            } finally {
                cepEl.disabled = false;
                if (loaderEl) loaderEl.classList.add('hidden');
            }
        });
    }

    // "S/N" checkbox
    const semNumeroCheck = document.getElementById('sem-numero');
    const numeroInput = document.getElementById('numero');
    if (semNumeroCheck && numeroInput) {
        semNumeroCheck.addEventListener('change', () => {
            numeroInput.disabled = semNumeroCheck.checked;
            if (semNumeroCheck.checked) numeroInput.value = 'S/N';
        });
    }

    // "Pai/Mãe não consta" checkboxes
    ['mae', 'pai'].forEach(who => {
        const check = document.getElementById(`${who}-nao-consta`);
        const inp = document.getElementById(`nome${who === 'mae' ? 'Mae' : 'Pai'}`);
        if (check && inp) check.addEventListener('change', () => { inp.disabled = check.checked; if (check.checked) inp.value = ''; });
    });

    // Auto-uppercase: logradouro, bairro, cidade, municipioNascimento, emergency-name
    ['logradouro', 'bairro', 'cidade', 'profissao', 'municipioNascimento', 'emergency-name'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
            const pos = el.selectionStart;
            el.value = el.value.toUpperCase();
            el.setSelectionRange(pos, pos);
        });
    });

    // Mostrar/ocultar campos de nascimento conforme nacionalidade
    const nacionalidadeEl = document.getElementById('nacionalidade');
    const nascimentoBrFields = document.getElementById('nascimento-br-fields');
    function _toggleNascimentoBr() {
        if (!nascimentoBrFields) return;
        const isBr = (nacionalidadeEl?.value || '').trim().toLowerCase() === 'brasileira';
        nascimentoBrFields.classList.toggle('hidden', !isBr);
        if (!isBr) {
            const mun = document.getElementById('municipioNascimento');
            const ufN = document.getElementById('ufNascimento');
            if (mun) mun.value = '';
            if (ufN) ufN.value = '';
        }
    }
    if (nacionalidadeEl) {
        nacionalidadeEl.addEventListener('input', _toggleNascimentoBr);
        nacionalidadeEl.addEventListener('change', _toggleNascimentoBr);
        _toggleNascimentoBr(); // estado inicial
    }

    // Botões de sexo (M/F/I) — cores distintas por género
    const SEXO_COLORS = {
        M: ['bg-blue-500',   'text-white', 'shadow-md', 'scale-110', 'border-blue-500'],
        F: ['bg-pink-500',   'text-white', 'shadow-md', 'scale-110', 'border-pink-500'],
        I: ['bg-purple-500', 'text-white', 'shadow-md', 'scale-110', 'border-purple-500'],
    };
    const SEXO_BASE_TEXT = { M: 'text-blue-600', F: 'text-pink-600', I: 'text-purple-600' };
    const ALL_SEXO_ACTIVE = ['bg-blue-500','bg-pink-500','bg-purple-500','text-white','shadow-md','scale-110','border-blue-500','border-pink-500','border-purple-500'];

    // Helper global — reutilizado em main.js para displayPatientData, loadDraft e reset
    window._activateSexoBtn = function(value) {
        document.querySelectorAll('.sexo-btn').forEach(btn => {
            btn.classList.remove(...ALL_SEXO_ACTIVE);
            // Restaura cor de texto base (resolve conflito text-*-600 vs text-white)
            const base = SEXO_BASE_TEXT[btn.dataset.sexo];
            if (base) btn.classList.add(base);
            if (value && btn.dataset.sexo === value) {
                btn.classList.remove(base);
                btn.classList.add(...(SEXO_COLORS[value] || []));
            }
        });
    };

    document.querySelectorAll('.sexo-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            window._activateSexoBtn(btn.dataset.sexo);
            const sexoInput = document.getElementById('sexo');
            if (sexoInput) {
                sexoInput.value = btn.dataset.sexo;
                sexoInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });
    });

    // Botões de limpeza (X) em cada input
    document.querySelectorAll('.clear-input-btn').forEach(btn => {
        const targetId = btn.dataset.clearFor;
        const field = document.getElementById(targetId);
        if (!field) return;
        const updateClearVisibility = () => btn.classList.toggle('hidden', !field.value);
        field.addEventListener('input', updateClearVisibility);
        updateClearVisibility(); // estado inicial (visível ao editar paciente com valor)
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            field.value = '';
            field.focus();
            field.dispatchEvent(new Event('input', { bubbles: true }));
        });
    });

    // Preview QR em tempo real no cabeçalho do formulário
    let _qrDebounce = null;
    const _updateQRPreview = () => {
        clearTimeout(_qrDebounce);
        _qrDebounce = setTimeout(() => {
            const canvas = document.getElementById('reception-qr-preview');
            if (!canvas || !window.QRCode) return;
            const nome = document.getElementById('nomeCompleto')?.value || '';
            const dn   = document.getElementById('dataNascimento')?.value || '';
            const mae  = document.getElementById('nomeMae')?.value || '';
            if (!nome && !dn) { canvas.style.opacity = '0.2'; return; }
            canvas.style.opacity = '1';
            const payload = { i: window._currentCadastroId || 'NOVO', n: nome, d: dn, m: mae };
            const raw = JSON.stringify(payload);
            let h = 5381;
            for (let i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) | 0;
            payload.k = (h >>> 0).toString(16).slice(-4).padStart(4, '0');
            window.QRCode.toCanvas(canvas, JSON.stringify(payload), {
                width: 80, margin: 1, errorCorrectionLevel: 'M'
            }).catch(() => {});
        }, 300);
    };
    ['nomeCompleto', 'dataNascimento', 'nomeMae'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', _updateQRPreview);
    });
    _updateQRPreview();
}

// ─── Helpers de sexo para o formulário de fila ───────────────────────────────
const _SEXO_QUEUE_COLORS = {
    M: ['bg-blue-500',   'text-white', 'shadow-md', 'scale-110', 'border-blue-500'],
    F: ['bg-pink-500',   'text-white', 'shadow-md', 'scale-110', 'border-pink-500'],
    I: ['bg-purple-500', 'text-white', 'shadow-md', 'scale-110', 'border-purple-500'],
};
const _SEXO_QUEUE_BASE_TEXT = { M: 'text-blue-600', F: 'text-pink-600', I: 'text-purple-600' };
const _ALL_SEXO_QUEUE_ACTIVE = ['bg-blue-500','bg-pink-500','bg-purple-500','text-white','shadow-md','scale-110','border-blue-500','border-pink-500','border-purple-500'];

function _bindReceptionListeners() {
    // Botões M/F/I do formulário de fila
    window._activateSexoQueueBtn = function(value) {
        document.querySelectorAll('.sexo-queue-btn').forEach(btn => {
            btn.classList.remove(..._ALL_SEXO_QUEUE_ACTIVE);
            const base = _SEXO_QUEUE_BASE_TEXT[btn.dataset.sexoQueue];
            if (base) btn.classList.add(base);
            if (value && btn.dataset.sexoQueue === value) {
                btn.classList.remove(base);
                btn.classList.add(...(_SEXO_QUEUE_COLORS[value] || []));
            }
        });
        const inp = document.getElementById('patient-sexo');
        if (inp) inp.value = value || '';
    };

    document.querySelectorAll('.sexo-queue-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            window._activateSexoQueueBtn(btn.dataset.sexoQueue);
        });
    });
}

// SVG do botão de limpeza reutilizado em todos os inputs
const _CLEAR_BTN = (id) => `<button type="button" data-clear-for="${id}" title="Limpar"
    class="clear-input-btn absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer hidden z-10">
    <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
    </svg>
</button>`;

export const cadastro = (canEdit = false) => {
    // Schedule listener binding after DOM update
    setTimeout(_bindCadastroListeners, 150);

    return `
        <!-- Search Bar -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-5">
            <div class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div class="md:col-span-2">
                    <label for="patient-search-input" class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">
                        Pesquisar Paciente
                    </label>
                    <div class="relative">
                        <input type="text" id="patient-search-input"
                            placeholder="Nome, CPF (000.000.000-00), CNS ou prontuário..."
                            class="w-full rounded-lg border border-gray-300 p-2.5 pl-9 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition">
                        <svg class="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z"/></svg>
                    </div>
                </div>
                <div>
                    <button data-action="search-patient"
                        class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-lg text-sm transition shadow-sm">
                        🔍 Pesquisar
                    </button>
                </div>
                ${canEdit ? `<div>
                    <button data-action="new-patient-form"
                        class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-lg text-sm transition shadow-sm">
                        ➕ Novo Paciente
                    </button>
                </div>` : ''}
            </div>
            <div id="patient-search-results-container" class="mt-3"></div>
        </div>

        <!-- Patient Form -->
        <form id="permanent-patient-form" class="space-y-4" onsubmit="return false">

            <!-- Sticky Header with Actions -->
            <div id="form-sticky-header" class="sticky top-0 z-30 bg-white border border-gray-200 rounded-xl shadow-md p-3 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                    <div id="form-status-dot" class="w-2.5 h-2.5 rounded-full bg-emerald-500 flex-shrink-0"></div>
                    <h3 id="form-title" class="text-base font-bold text-gray-800 truncate">Novo Paciente</h3>
                    <span id="form-prontuario-badge" class="hidden text-xs font-mono bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full"></span>
                </div>
                <!-- Preview QR em tempo real -->
                <div class="flex items-center gap-1 flex-shrink-0" title="QR Code do paciente (atualiza em tempo real)">
                    <canvas id="reception-qr-preview" width="80" height="80"
                        style="width:40px;height:40px;opacity:0.2;border-radius:3px;"></canvas>
                </div>
                <div id="form-buttons" class="flex gap-2 flex-shrink-0">
                    ${canEdit ? `<button type="button" data-action="save-new-patient"
                        class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-5 rounded-lg text-sm transition shadow-sm flex items-center gap-1">
                        💾 Salvar
                    </button>` : `<span class="text-xs text-amber-600 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">🔒 Acesso somente leitura</span>`}
                    <button type="button" data-action="print-sheet"
                        class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Imprimir Ficha de Atendimento">
                        🖨 Ficha
                    </button>
                    <button type="button" data-action="print-sheet-pro"
                        class="bg-violet-600 hover:bg-violet-700 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Imprimir Ficha PRO (endereço completo + barra de risco Manchester)">
                        🏥 Ficha PRO
                    </button>
                    <button type="button" data-action="print-label"
                        class="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Imprimir Etiqueta Prontuário (50×25mm)">
                        🏷 Etiqueta
                    </button>
                    <button type="button" data-action="print-wristband"
                        class="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Imprimir Pulseira de Atendimento">
                        💊 Pulseira
                    </button>
                    <button type="button" data-action="print-carteirinha"
                        class="bg-teal-600 hover:bg-teal-700 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Imprimir Carteirinha do Paciente (dobrada ao meio)">
                        🪪 Carteirinha
                    </button>
                    <button type="button" data-action="print-carteirinha-lote"
                        class="bg-cyan-700 hover:bg-cyan-800 text-white font-bold py-2 px-3 rounded-lg text-sm transition shadow-sm" title="Gerar carteirinhas em lote para múltiplos pacientes">
                        🪪 Lote
                    </button>
                </div>
            </div>

            <!-- Card 1: Identificação e Dados Pessoais -->
            <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div class="bg-blue-50 border-b border-blue-100 px-4 py-2.5 flex items-center gap-2">
                    <span class="text-blue-600 text-lg">👤</span>
                    <h4 class="font-bold text-blue-800 text-sm uppercase tracking-wide">Identificação e Dados Pessoais</h4>
                </div>
                <div class="p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
                    <!-- Linha 1: Nome Completo (3) | Data de Nascimento (1) -->
                    <div class="md:col-span-3">
                        <label for="nomeCompleto" class="block text-xs font-bold text-gray-600 mb-1">
                            Nome Completo <span class="text-red-500">*</span>
                        </label>
                        <div class="relative group">
                            <input type="text" id="nomeCompleto" name="nomeCompleto" required autocomplete="off"
                                placeholder="NOME EM MAIÚSCULAS (auto-formatado)"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition uppercase">
                            ${_CLEAR_BTN('nomeCompleto')}
                        </div>
                    </div>
                    <div>
                        <label for="dataNascimento" class="block text-xs font-bold text-gray-600 mb-1">
                            Data de Nascimento
                            <span id="age-badge" class="hidden ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold"></span>
                        </label>
                        <div class="relative group">
                            <input type="text" id="dataNascimento" name="dataNascimento"
                                placeholder="dd/mm/aaaa" maxlength="10" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-blue-500 outline-none transition">
                            ${_CLEAR_BTN('dataNascimento')}
                        </div>
                    </div>
                    <!-- Linha 2: Sexo (1) | Cor/Etnia (1) | Profissão (2) -->
                    <div class="md:col-span-1">
                        <label class="block text-xs font-bold text-gray-600 mb-1">Sexo <span class="text-red-500">*</span></label>
                        <input type="hidden" id="sexo" name="sexo" value="">
                        <div class="flex gap-1.5">
                            <button type="button" data-sexo="M" title="Masculino"
                                class="sexo-btn flex-1 py-2 rounded-lg border border-blue-200 font-bold text-blue-600 hover:bg-blue-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                                <span class="text-lg leading-none">♂</span><span class="text-[10px]">M</span>
                            </button>
                            <button type="button" data-sexo="F" title="Feminino"
                                class="sexo-btn flex-1 py-2 rounded-lg border border-pink-200 font-bold text-pink-600 hover:bg-pink-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                                <span class="text-lg leading-none">♀</span><span class="text-[10px]">F</span>
                            </button>
                            <button type="button" data-sexo="I" title="Indeterminado"
                                class="sexo-btn flex-1 py-2 rounded-lg border border-purple-200 font-bold text-purple-600 hover:bg-purple-50 transition-all duration-150 flex items-center justify-center gap-0.5">
                                <span class="text-lg leading-none">⚧</span><span class="text-[10px]">I</span>
                            </button>
                        </div>
                    </div>
                    <div>
                        <label for="corEtnia" class="block text-xs font-bold text-gray-600 mb-1">Cor / Etnia
                            <span class="text-[10px] text-gray-400 font-normal ml-1">(IBGE)</span>
                        </label>
                        <select id="corEtnia" name="corEtnia"
                            class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition bg-white">
                            <option value="">-- Selecionar --</option>
                            <option value="Branca">Branca</option>
                            <option value="Preta">Preta</option>
                            <option value="Parda">Parda</option>
                            <option value="Amarela">Amarela</option>
                            <option value="Indigena">Indígena</option>
                            <option value="Sem Informacao">Sem Informação</option>
                        </select>
                    </div>
                    <div class="md:col-span-2">
                        <label for="profissao" class="block text-xs font-bold text-gray-600 mb-1">💼 Profissão</label>
                        <div class="relative group">
                            <input type="text" id="profissao" name="profissao"
                                placeholder="INFORME A PROFISSÃO ATUAL"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition uppercase">
                            ${_CLEAR_BTN('profissao')}
                        </div>
                        <p class="text-[10px] text-gray-400 mt-0.5">ℹ️ Se aposentado, informar a profissão anterior</p>
                    </div>
                    <!-- Linha 3: Nome da Mãe (2) | Nome do Pai (2) -->
                    <div class="md:col-span-2">
                        <label for="nomeMae" class="block text-xs font-bold text-gray-600 mb-1">Nome da Mãe</label>
                        <div class="flex items-center gap-3">
                            <div class="flex-1 relative group">
                                <input type="text" id="nomeMae" name="nomeMae"
                                    class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition uppercase">
                                ${_CLEAR_BTN('nomeMae')}
                            </div>
                            <label class="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer whitespace-nowrap">
                                <input type="checkbox" id="mae-nao-consta" class="h-3.5 w-3.5"> Não consta
                            </label>
                        </div>
                    </div>
                    <div class="md:col-span-2">
                        <label for="nomePai" class="block text-xs font-bold text-gray-600 mb-1">Nome do Pai</label>
                        <div class="flex items-center gap-3">
                            <div class="flex-1 relative group">
                                <input type="text" id="nomePai" name="nomePai"
                                    class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition uppercase">
                                ${_CLEAR_BTN('nomePai')}
                            </div>
                            <label class="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer whitespace-nowrap">
                                <input type="checkbox" id="pai-nao-consta" class="h-3.5 w-3.5"> Não consta
                            </label>
                        </div>
                    </div>
                    <!-- Linha 4 (Dinâmica): Nacionalidade (1) | UF Nascimento (1) | Município Nascimento (2) -->
                    <div class="md:col-span-4 grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                            <label for="nacionalidade" class="block text-xs font-bold text-gray-600 mb-1">Nacionalidade</label>
                            <div class="relative group">
                                <input list="nacionalidades" id="nacionalidade" name="nacionalidade" value="Brasileira"
                                    class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition">
                                ${_CLEAR_BTN('nacionalidade')}
                                <datalist id="nacionalidades">
                                    <option value="Brasileira"><option value="Estrangeira">
                                </datalist>
                            </div>
                        </div>
                        <!-- Campos de nascimento — visíveis apenas quando Nacionalidade = Brasileira -->
                        <div id="nascimento-br-fields" class="md:col-span-3 grid grid-cols-3 gap-4">
                            <div>
                                <label for="ufNascimento" class="block text-xs font-bold text-gray-600 mb-1">UF de Nascimento</label>
                                <select id="ufNascimento" name="ufNascimento"
                                    class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition bg-white">
                                    <option value="">--</option>
                                    ${UFS.map(uf => `<option value="${uf}">${uf}</option>`).join('')}
                                </select>
                            </div>
                            <div class="col-span-2">
                                <label for="municipioNascimento" class="block text-xs font-bold text-gray-600 mb-1">Município de Nascimento</label>
                                <div class="relative group">
                                    <input type="text" id="municipioNascimento" name="municipioNascimento"
                                        class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition uppercase">
                                    ${_CLEAR_BTN('municipioNascimento')}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Card 2: Documentação -->
            <div class="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden">
                <div class="bg-blue-50 border-b border-blue-100 px-4 py-2.5 flex items-center gap-2">
                    <span class="text-blue-600 text-lg">🪪</span>
                    <h4 class="font-bold text-blue-800 text-sm uppercase tracking-wide">Documentação Única</h4>
                    <span class="text-[10px] text-blue-500 font-medium ml-auto">Campos únicos por paciente — essenciais para RNDS</span>
                </div>
                <div class="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label for="prontuario" class="block text-xs font-bold text-gray-600 mb-1">
                            Nº Prontuário
                            <span class="text-[10px] text-gray-400 font-normal ml-1">(gerado automaticamente)</span>
                        </label>
                        <input type="text" id="prontuario" name="prontuario" readonly
                            class="w-full rounded-lg border border-gray-200 bg-gray-100 p-2.5 text-sm font-mono text-gray-500 cursor-not-allowed">
                    </div>
                    <div>
                        <label for="cpf" class="block text-xs font-bold text-gray-600 mb-1">CPF</label>
                        <div class="relative group">
                            <input type="text" id="cpf" name="cpf" placeholder="000.000.000-00" maxlength="14" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-blue-500 outline-none transition">
                            ${_CLEAR_BTN('cpf')}
                        </div>
                    </div>
                    <div>
                        <label for="cns" class="block text-xs font-bold text-gray-600 mb-1">CNS — Cartão Nacional de Saúde</label>
                        <div class="relative group">
                            <input type="text" id="cns" name="cns" placeholder="000 0000 0000 0000" maxlength="19" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-blue-500 outline-none transition">
                            ${_CLEAR_BTN('cns')}
                        </div>
                    </div>
                </div>
                <!-- Conferência de Identidade -->
                <div class="mx-4 mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex flex-col gap-1.5">
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                        <input type="checkbox" id="doc-verified"
                            class="h-4 w-4 rounded border-blue-400 text-blue-600 focus:ring-blue-500">
                        <span class="text-xs font-bold text-blue-800">✅ Documento original conferido no ato da admissão</span>
                    </label>
                    <div id="last-verification-info" class="hidden text-[11px] text-blue-600 pl-6">
                        Última conferência em: <span id="last-verification-date" class="font-semibold"></span>
                    </div>
                </div>
            </div>

            <!-- Card 3: Endereço -->
            <div class="bg-white rounded-xl border border-orange-200 shadow-sm overflow-hidden">
                <div class="bg-orange-50 border-b border-orange-100 px-4 py-2.5 flex items-center gap-2">
                    <span class="text-orange-600 text-lg">📍</span>
                    <h4 class="font-bold text-orange-800 text-sm uppercase tracking-wide">Localização e Endereço</h4>
                </div>
                <div class="p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                        <label for="cep" class="block text-xs font-bold text-gray-600 mb-1">CEP
                            <span class="text-[10px] text-gray-400 font-normal ml-1">(auto-preenche)</span>
                        </label>
                        <div class="relative group">
                            <input type="text" id="cep" name="cep" placeholder="00000-000" maxlength="9" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 text-sm font-mono focus:ring-2 focus:ring-orange-500 outline-none transition pr-14">
                            ${_CLEAR_BTN('cep').replace('right-2.5', 'right-8')}
                            <svg id="cep-loader" class="hidden animate-spin h-4 w-4 text-orange-500 absolute right-2.5 top-3" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                            </svg>
                        </div>
                    </div>
                    <div class="md:col-span-2">
                        <label for="logradouro" class="block text-xs font-bold text-gray-600 mb-1">Logradouro</label>
                        <div class="relative group">
                            <input type="text" id="logradouro" name="logradouro"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition uppercase">
                            ${_CLEAR_BTN('logradouro')}
                        </div>
                    </div>
                    <div>
                        <label for="numero" class="block text-xs font-bold text-gray-600 mb-1">Número</label>
                        <div class="flex items-center gap-2">
                            <input type="text" id="numero" name="numero"
                                class="flex-1 rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition">
                            <label class="flex items-center gap-1 text-xs text-gray-500 cursor-pointer whitespace-nowrap">
                                <input type="checkbox" id="sem-numero" class="h-3.5 w-3.5"> S/N
                            </label>
                        </div>
                    </div>
                    <div>
                        <label for="bairro" class="block text-xs font-bold text-gray-600 mb-1">Bairro</label>
                        <div class="relative group">
                            <input type="text" id="bairro" name="bairro"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition uppercase">
                            ${_CLEAR_BTN('bairro')}
                        </div>
                    </div>
                    <div>
                        <label for="complemento" class="block text-xs font-bold text-gray-600 mb-1">Complemento</label>
                        <div class="relative group">
                            <input type="text" id="complemento" name="complemento"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition">
                            ${_CLEAR_BTN('complemento')}
                        </div>
                    </div>
                    <div>
                        <label for="cidade" class="block text-xs font-bold text-gray-600 mb-1">Cidade</label>
                        <div class="relative group">
                            <input type="text" id="cidade" name="cidade"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition uppercase">
                            ${_CLEAR_BTN('cidade')}
                        </div>
                    </div>
                    <div class="md:col-span-1">
                        <label for="uf" class="block text-xs font-bold text-gray-600 mb-1">UF</label>
                        <select id="uf" name="uf"
                            class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-orange-500 outline-none transition bg-white">
                            <option value="">--</option>
                            ${UFS.map(uf => `<option value="${uf}">${uf}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label for="ibge" class="block text-xs font-bold text-gray-600 mb-1">🏦 Cód. IBGE
                            <span class="text-[10px] text-gray-400 font-normal ml-1">(preench. automático)</span>
                        </label>
                        <input type="text" id="ibge" name="ibge" readonly
                            class="w-full rounded-lg border border-gray-200 bg-gray-100 p-2.5 text-sm font-mono text-gray-500 cursor-not-allowed"
                            placeholder="Preenchido pelo CEP">
                    </div>
                </div>
            </div>

            <!-- Card 4: Contato -->
            <div class="bg-white rounded-xl border border-emerald-200 shadow-sm overflow-hidden">
                <div class="bg-emerald-50 border-b border-emerald-100 px-4 py-2.5 flex items-center gap-2">
                    <span class="text-emerald-600 text-lg">📱</span>
                    <h4 class="font-bold text-emerald-800 text-sm uppercase tracking-wide">Canais de Contato</h4>
                </div>
                <div class="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label for="tel1" class="block text-xs font-bold text-gray-600 mb-1">
                            📱 Telefone / WhatsApp Principal
                        </label>
                        <div class="relative group">
                            <input type="tel" id="tel1" name="tel1" placeholder="(00) 00000-0000" maxlength="15" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-none transition">
                            ${_CLEAR_BTN('tel1')}
                        </div>
                    </div>
                    <div>
                        <label for="tel2" class="block text-xs font-bold text-gray-600 mb-1">📞 Telefone Secundário</label>
                        <div class="relative group">
                            <input type="tel" id="tel2" name="tel2" placeholder="(00) 00000-0000" maxlength="15" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-none transition">
                            ${_CLEAR_BTN('tel2')}
                        </div>
                    </div>
                    <div>
                        <label for="email" class="block text-xs font-bold text-gray-600 mb-1">✉️ Email</label>
                        <div class="relative group">
                            <input type="email" id="email" name="email" placeholder="paciente@email.com"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition">
                            ${_CLEAR_BTN('email')}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Card 5: Contato de Emergência -->
            <div class="bg-white rounded-xl border border-red-200 shadow-sm overflow-hidden">
                <div class="bg-red-50 border-b border-red-100 px-4 py-2.5 flex items-center gap-2">
                    <span class="text-red-600 text-lg">🚨</span>
                    <h4 class="font-bold text-red-800 text-sm uppercase tracking-wide">Contato de Emergência</h4>
                    <span class="text-[10px] text-red-400 font-medium ml-auto">Opcional</span>
                </div>
                <div class="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div class="md:col-span-1">
                        <label for="emergency-name" class="block text-xs font-bold text-gray-600 mb-1">Nome do Responsável</label>
                        <div class="relative group">
                            <input type="text" id="emergency-name" name="emergency-name"
                                placeholder="NOME COMPLETO"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm focus:ring-2 focus:ring-red-400 outline-none transition uppercase">
                            ${_CLEAR_BTN('emergency-name')}
                        </div>
                    </div>
                    <div>
                        <label for="emergency-relation" class="block text-xs font-bold text-gray-600 mb-1">Vínculo / Parentesco</label>
                        <select id="emergency-relation" name="emergency-relation"
                            class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-red-400 outline-none transition bg-white">
                            <option value="">-- Selecionar --</option>
                            <option value="Pai">Pai</option>
                            <option value="Mãe">Mãe</option>
                            <option value="Cônjuge">Cônjuge</option>
                            <option value="Filho(a)">Filho(a)</option>
                            <option value="Irmão/Irmã">Irmão/Irmã</option>
                            <option value="Outro">Outro</option>
                        </select>
                    </div>
                    <div>
                        <label for="emergency-tel" class="block text-xs font-bold text-gray-600 mb-1">📞 Telefone de Contato</label>
                        <div class="relative group">
                            <input type="tel" id="emergency-tel" name="emergency-tel"
                                placeholder="(00) 00000-0000" maxlength="15" inputmode="numeric"
                                class="w-full rounded-lg border border-gray-300 p-2.5 pr-8 text-sm font-mono focus:ring-2 focus:ring-red-400 outline-none transition">
                            ${_CLEAR_BTN('emergency-tel')}
                        </div>
                    </div>
                </div>
            </div>

            <p class="text-xs text-gray-400 text-center pb-2"><span class="text-red-400">*</span> Campo obrigatório</p>
        </form>
        
        <div id="patient-visit-history" class="mt-6"></div>
    `;
};
