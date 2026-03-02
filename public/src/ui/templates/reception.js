import {
    formatBirthdateString,
    formatTimestamp,
    getPriorityClass,
    getFinalStatusText,
    calculateAge,
    UFS
} from '../../utils/helpers.js';

export const reception = (patients) => {
    const waitingForTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem');

    return `
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-semibold text-gray-700 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                Recepção - Admissão de Pacientes
            </h2>
            <button onclick="document.getElementById('reception-config-panel').classList.toggle('hidden')" 
                    class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                Configurar Guichê
            </button>
        </div>

        <div id="reception-config-panel" class="hidden bg-blue-50 border border-blue-200 p-4 rounded-lg mb-4 shadow-sm">
            <h3 class="font-bold text-blue-800 mb-3 text-sm uppercase">Dados do Operador (Salvos neste computador)</h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-xs font-bold text-gray-600 mb-1">Guichê / Estação</label>
                    <input type="text" id="local-reception-station" class="w-full border rounded p-2 text-sm" placeholder="Ex: Guichê 1">
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Operador</label>
                    <input type="text" id="local-reception-name" class="w-full border rounded p-2 text-sm" placeholder="Ex: Maria Silva">
                </div>
            </div>
            <div class="mt-4 flex justify-end">
                <button onclick="window.saveLocalSettings('reception')" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm text-sm transition">Salvar Dados</button>
            </div>
            <p class="text-xs text-blue-600 mt-2">* Estes dados são usados para identificação do operador e guichê.</p>
        </div>
        
        <div class="bg-white p-4 rounded-lg shadow-md mb-6">
            <label for="reception-search-input" class="block text-sm font-medium text-gray-700">Buscar Paciente Cadastrado (Nome, Prontuário, CPF ou CNS)</label>
            <div class="flex items-end gap-4 mt-1">
                <input type="text" id="reception-search-input" class="block w-full rounded-md border-gray-300 shadow-sm p-2">
                <button data-action="search-patient-reception" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Buscar</button>
            </div>
            <div id="reception-search-results" class="mt-2"></div>
        </div>

        <div class="bg-white p-6 rounded-lg shadow-md mb-6">
            <form id="add-patient-form" class="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                <input type="hidden" id="imported-prontuario">
                <div class="md:col-span-2">
                    <label for="patient-name" class="block text-sm font-medium text-gray-700">Nome Completo</label>
                    <div class="flex items-center gap-2 mt-1">
                        <input type="text" id="patient-name" required class="block w-full rounded-md border-gray-300 shadow-sm p-2">
                        <button type="button" data-action="show-qr" class="p-2 bg-gray-200 hover:bg-gray-300 rounded-full" title="Gerar QR Code para paciente inserir nome">
                            <svg class="h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 4a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zm2 2V4h2v2H5zM3 10a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1v-2zm2 2v-2h2v2H5zM10 4a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 01-1 1h-2a1 1 0 01-1-1V4zm2 2V4h2v2h-2zM8 9a1 1 0 00-1 1v6a1 1 0 001 1h6a1 1 0 001-1v-6a1 1 0 00-1-1H8z" clip-rule="evenodd" /></svg>
                        </button>
                        <button type="button" data-action="listen-name" class="p-2 bg-gray-200 hover:bg-gray-300 rounded-full" title="Falar nome do paciente">
                            <svg class="h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"><path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" /><path fill-rule="evenodd" d="M5.5 8.5A.5.5 0 016 9v1a4 4 0 004 4h.01a4 4 0 004-4V9a.5.5 0 011 0v1a5 5 0 01-4.5 4.975V17h1.5a.5.5 0 010 1h-5a.5.5 0 010-1H10v-2.025A5 5 0 015.5 10V9a.5.5 0 01.5-.5z" clip-rule="evenodd" /></svg>
                        </button>
                    </div>
                </div>
                <div>
                    <label for="patient-birthdate" class="block text-sm font-medium text-gray-700">Data de Nascimento</label>
                    <div class="flex items-center gap-2 mt-1">
                        <input type="date" id="patient-birthdate" required class="block w-full rounded-md border-gray-300 shadow-sm p-2">
                            <button type="button" data-action="listen-birthdate" class="p-2 bg-gray-200 hover:bg-gray-300 rounded-full" title="Falar data de nascimento">
                            <svg class="h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"><path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" /><path fill-rule="evenodd" d="M5.5 8.5A.5.5 0 016 9v1a4 4 0 004 4h.01a4 4 0 004-4V9a.5.5 0 011 0v1a5 5 0 01-4.5 4.975V17h1.5a.5.5 0 010 1h-5a.5.5 0 010-1H10v-2.025A5 5 0 015.5 10V9a.5.5 0 01.5-.5z" clip-rule="evenodd" /></svg>
                        </button>
                        <button type="button" data-action="calculate-age" class="bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-2 px-3 rounded-lg text-xs">Calcular</button>
                    </div>
                    <span id="calculated-age" class="text-sm font-medium text-gray-900 mt-1 inline-block"></span>
                </div>
                <div class="md:col-span-3 flex items-center gap-8 pt-4">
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
                    <button type="button" data-action="send-to-radiology" class="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-3 px-4 rounded-lg">Exame RX</button>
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
                            <td><button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full hover:bg-red-100" title="Excluir Cadastro"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg></button></td>
                        </tr>`).join('') : '<tr><td colspan="8" class="text-center py-4">Nenhum paciente.</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>`;
};

export const cadastro = () => {
    return `
        <h2 class="text-2xl font-semibold mb-4 text-gray-700">Cadastro de Pacientes</h2>
        
        <div class="bg-white p-4 rounded-lg shadow-md mb-6">
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div class="md:col-span-2">
                    <label for="patient-search-input" class="block text-sm font-medium text-gray-700">Pesquisar por Nome, Prontuário, CPF ou CNS</label>
                    <input type="text" id="patient-search-input" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                </div>
                <div>
                    <button data-action="search-patient" class="w-full bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Pesquisar</button>
                </div>
                <div>
                    <button data-action="new-patient-form" class="w-full bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-lg">Novo Paciente</button>
                </div>
            </div>
            <div id="patient-search-results-container" class="mt-4"></div>
        </div>
        
        <form id="permanent-patient-form" class="bg-white p-6 rounded-lg shadow-md">
            <div class="flex justify-between items-center border-b pb-4 mb-6">
                <h3 id="form-title" class="text-xl font-semibold">Novo Paciente</h3>
                <div id="form-buttons" class="flex gap-2"></div>
            </div>

            <div class="space-y-6">
                <fieldset class="border p-4 rounded-md">
                    <legend class="text-lg font-semibold px-2">Dados Pessoais</legend>
                    <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
                        <div class="md:col-span-1">
                            <label for="prontuario" class="block text-sm font-medium text-gray-700">Nº Prontuário</label>
                            <input type="text" id="prontuario" name="prontuario" readonly class="mt-1 block w-full rounded-md border-gray-300 bg-gray-100 p-2">
                        </div>
                        <div class="md:col-span-3">
                            <label for="nomeCompleto" class="block text-sm font-medium text-gray-700">Nome Completo*</label>
                            <input type="text" id="nomeCompleto" name="nomeCompleto" required class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-2">
                            <label for="dataNascimento" class="block text-sm font-medium text-gray-700">Data de Nascimento</label>
                            <input type="date" id="dataNascimento" name="dataNascimento" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-2">
                                <label class="block text-sm font-medium text-gray-700">Sexo</label>
                                <div class="mt-2 flex items-center gap-x-6">
                                <div class="flex items-center">
                                    <input id="sexo-m" name="sexo" type="radio" value="M" class="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500">
                                    <label for="sexo-m" class="ml-2 block text-sm font-medium leading-6 text-gray-900">Masculino</label>
                                </div>
                                <div class="flex items-center">
                                    <input id="sexo-f" name="sexo" type="radio" value="F" class="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500">
                                    <label for="sexo-f" class="ml-2 block text-sm font-medium leading-6 text-gray-900">Feminino</label>
                                </div>
                                </div>
                        </div>
                        <div class="md:col-span-2">
                            <label for="cns" class="block text-sm font-medium text-gray-700">CNS</label>
                            <input type="text" id="cns" name="cns" data-mask="000 0000 0000 0000" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-2">
                            <label for="cpf" class="block text-sm font-medium text-gray-700">CPF</label>
                            <input type="text" id="cpf" name="cpf" data-mask="000.000.000-00" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-4">
                            <label for="nomeMae" class="block text-sm font-medium text-gray-700">Nome da Mãe</label>
                            <div class="flex items-center gap-4 mt-1">
                                <input type="text" id="nomeMae" name="nomeMae" class="block w-full rounded-md border-gray-300 p-2">
                                <input type="checkbox" id="mae-nao-consta" class="h-4 w-4"> <label for="mae-nao-consta" class="text-sm">Não consta</label>
                            </div>
                        </div>
                        <div class="md:col-span-4">
                            <label for="nomePai" class="block text-sm font-medium text-gray-700">Nome do Pai</label>
                            <div class="flex items-center gap-4 mt-1">
                                <input type="text" id="nomePai" name="nomePai" class="block w-full rounded-md border-gray-300 p-2">
                                <input type="checkbox" id="pai-nao-consta" class="h-4 w-4"> <label for="pai-nao-consta" class="text-sm">Não consta</label>
                            </div>
                        </div>
                            <div class="md:col-span-2">
                                <label for="nacionalidade" class="block text-sm font-medium text-gray-700">Nacionalidade</label>
                                <input list="nacionalidades" id="nacionalidade" name="nacionalidade" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                                <datalist id="nacionalidades">
                                    <option value="Brasileira">
                                    <option value="Estrangeira">
                                </datalist>
                            </div>
                            <div class="md:col-span-1">
                                <label for="municipioNascimento" class="block text-sm font-medium text-gray-700">Município de Nascimento</label>
                                <input type="text" id="municipioNascimento" name="municipioNascimento" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                            </div>
                            <div class="md:col-span-1">
                                <label for="ufNascimento" class="block text-sm font-medium text-gray-700">UF</label>
                                <input type="text" id="ufNascimento" name="ufNascimento" maxlength="2" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                            </div>
                    </div>
                </fieldset>

                <fieldset class="border p-4 rounded-md">
                    <legend class="text-lg font-semibold px-2">Endereço</legend>
                    <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
                        <div>
                            <label for="cep" class="block text-sm font-medium text-gray-700">CEP</label>
                            <input type="text" id="cep" name="cep" data-mask="00000-000" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-2">
                            <label for="logradouro" class="block text-sm font-medium text-gray-700">Logradouro</label>
                            <input type="text" id="logradouro" name="logradouro" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div>
                            <label for="numero" class="block text-sm font-medium text-gray-700">Número</label>
                                <div class="flex items-center gap-4 mt-1">
                                <input type="text" id="numero" name="numero" class="block w-full rounded-md border-gray-300 p-2">
                                <input type="checkbox" id="sem-numero" class="h-4 w-4"> <label for="sem-numero" class="text-sm">S/N</label>
                                </div>
                        </div>
                        <div class="md:col-span-2">
                            <label for="bairro" class="block text-sm font-medium text-gray-700">Bairro</label>
                            <input type="text" id="bairro" name="bairro" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div class="md:col-span-2">
                            <label for="complemento" class="block text-sm font-medium text-gray-700">Complemento</label>
                            <input type="text" id="complemento" name="complemento" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                            <div>
                            <label for="cidade" class="block text-sm font-medium text-gray-700">Cidade</label>
                            <input type="text" id="cidade" name="cidade" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div>
                            <label for="uf" class="block text-sm font-medium text-gray-700">UF</label>
                            <input type="text" id="uf" name="uf" value="CE" maxlength="2" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                    </div>
                </fieldset>

                <fieldset class="border p-4 rounded-md">
                    <legend class="text-lg font-semibold px-2">Contato</legend>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                        <div>
                            <label for="tel1" class="block text-sm font-medium text-gray-700">Telefone 1</label>
                            <input type="tel" id="tel1" name="tel1" data-mask="(00) 00000-0000" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div>
                            <label for="tel2" class="block text-sm font-medium text-gray-700">Telefone 2</label>
                            <input type="tel" id="tel2" name="tel2" data-mask="(00) 00000-0000" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                        <div>
                            <label for="email" class="block text-sm font-medium text-gray-700">Email</label>
                            <input type="email" id="email" name="email" class="mt-1 block w-full rounded-md border-gray-300 p-2">
                        </div>
                    </div>
                </fieldset>
            </div>
        </form>
        
        <div id="patient-visit-history" class="mt-6"></div>
    `;
};
