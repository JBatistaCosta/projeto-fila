// src/ui/templates.js
import { 
    formatBirthdateString, 
    formatTimestamp, 
    getPriorityClass, 
    getFinalStatusText, 
    calculateAge,
    UFS 
} from '../utils/helpers.js';

export const Templates = {   
    reception(patients) {
        // Filtra pacientes para a tabela de visualização rápida
        const waitingForTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem');
        
        return `
            <h2 class="text-2xl font-semibold mb-4 text-gray-700">Recepção - Admissão de Pacientes</h2>
            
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
    },

    cadastro() {
        // Este template é principalmente estático. Os resultados de busca são injetados via JS.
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
    },

    triage(patients, userUid) {
        // 1. Lógica para pacientes AGUARDANDO TRIAGEM
        const toTriage = patients.filter(p => p.status === 'aguardando-triagem' || p.status === 'chamado-triagem' || (p.status === 'em-triagem' && p.triagedBy === userUid));
        
        // 2. Lógica para pacientes AGUARDANDO MÉDICO (Ordenação customizada para visualização)
        const sorter = (a, b) => {
            const riskDifference = (a.priority || 99) - (b.priority || 99);
            if (riskDifference !== 0) return riskDifference;
            const priorityA = a.isPriority ? 1 : 0;
            const priorityB = b.isPriority ? 1 : 0;
            const legalPriorityDifference = priorityB - priorityA;
            if (legalPriorityDifference !== 0) return legalPriorityDifference;
            return (a.triageTimestamp?.seconds || 0) - (b.triageTimestamp?.seconds || 0);
        };
        const waitingDoctor = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter);

        let html = `<h2 class="text-2xl font-semibold mb-4 text-gray-700">Triagem</h2>
                    <div class="bg-white p-6 rounded-lg shadow-md mb-8">
                        <h3 class="text-xl font-semibold mb-2 border-b pb-2">Pacientes para Triar (${toTriage.length})</h3>
                        <div class="overflow-x-auto">
                            <table class="w-full text-sm">
                                <thead class="text-xs text-gray-700 uppercase bg-gray-50">
                                    <tr>
                                        <th>Cód.</th>
                                        <th>Nome</th>
                                        <th>Chegada</th>
                                        <th>Tipo</th>
                                        <th>Idade</th>
                                        <th>Ações</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${toTriage.length > 0 ? toTriage.map(p => {
                                        let actionsHtml;
                                        if (p.status === 'em-triagem') {
                                            actionsHtml = ` <span class="text-green-700 font-semibold">Em atendimento...</span> 
                                                            <button data-action="no-show-triage" data-id="${p.id}" class="bg-red-500 hover:bg-red-700 text-white font-bold py-1 px-2 rounded text-xs">Cancelar</button> `;
                                        } else if (p.status === 'chamado-triagem') {
                                            actionsHtml = ` <button data-action="recall-triage" data-id="${p.id}" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-3 rounded text-xs">Chamar Novamente</button>
                                                            <button data-action="start-triage" data-id="${p.id}" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-3 rounded text-xs">Atender</button> `;
                                        } else {
                                            actionsHtml = ` <button data-action="call-for-triage" data-id="${p.id}" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-3 rounded text-xs">Chamar</button>
                                                            <button data-action="start-triage" data-id="${p.id}" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-3 rounded text-xs">Atender</button>
                                                            <button data-action="no-show-triage" data-id="${p.id}" class="bg-gray-400 hover:bg-gray-500 text-white font-bold py-2 px-3 rounded text-xs">Faltou</button> `;
                                        }
                                        return `
                                            <tr class="bg-white border-b hover:bg-gray-50 ${p.status === 'em-triagem' ? 'bg-green-50' : ''}">
                                                <td>${p.visitId || '-'}</td>
                                                <td class="font-medium text-gray-900">${p.name}</td>
                                                <td>${formatTimestamp(p.receptionTimestamp)}</td>
                                                <td class="font-bold">${p.isPriority ? 'P' : 'C'}</td>
                                                <td>${p.age}</td>
                                                <td class="flex gap-2">${actionsHtml}</td>
                                            </tr>`
                                    }).join('') : '<tr><td colspan="6" class="text-center py-4">Nenhum paciente na fila de triagem.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>`;

        html += `
            <div class="bg-white p-6 rounded-lg shadow-md border-l-4 border-indigo-500">
                <div class="flex justify-between items-center border-b pb-2 mb-2">
                    <h3 class="text-xl font-semibold text-indigo-700">Aguardando Médico (Visualização e Reclassificação)</h3>
                    <span class="bg-indigo-100 text-indigo-800 text-xs font-semibold px-2.5 py-0.5 rounded">${waitingDoctor.length} na fila</span>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-sm">
                        <thead class="text-xs text-gray-700 uppercase bg-gray-50">
                            <tr>
                                <th>Pos.</th>
                                <th>Risco Atual</th>
                                <th>Hora Chegada</th>
                                <th>Nome</th>
                                <th>Idade</th>
                                <th class="text-right">Ação</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${waitingDoctor.length > 0 ? waitingDoctor.map((p, index) => {
                                const prio = getPriorityClass(p.priority);
                                return `
                                    <tr class="bg-white border-b hover:bg-gray-50">
                                        <td class="font-bold text-gray-500">#${index + 1}</td>
                                        <td><span class="px-2 py-1 text-xs rounded-full ${prio.bgc} ${prio.textc} font-bold">${prio.text}</span></td>
                                        <td>${formatTimestamp(p.receptionTimestamp)}</td>
                                        <td class="font-medium text-gray-900">${p.name}</td>
                                        <td>${p.age}</td>
                                        <td class="text-right">
                                            <button data-action="reclassify-risk" data-id="${p.id}" class="bg-indigo-100 hover:bg-indigo-200 text-indigo-700 border border-indigo-300 font-bold py-1 px-3 rounded text-xs">
                                                Reclassificar
                                            </button>
                                        </td>
                                    </tr>`
                            }).join('') : '<tr><td colspan="6" class="text-center py-4 text-gray-500">Fila médica vazia.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        return html;
    },
    doctor(patients, userUid, attendedToday, config) {
        // Lógica de ordenação idêntica à da triagem
        const sorter = (a, b) => {
            const riskDifference = (a.priority || 99) - (b.priority || 99);
            if (riskDifference !== 0) return riskDifference;
            const priorityA = a.isPriority ? 1 : 0;
            const priorityB = b.isPriority ? 1 : 0;
            const legalPriorityDifference = priorityB - priorityA;
            if (legalPriorityDifference !== 0) return legalPriorityDifference;
            return (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0);
        };
        
        const waiting = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter); 
        const returning = patients.filter(p => p.status === 'aguardando-retorno' || p.status === 'chamado-retorno').sort((a,b) => a.receptionTimestamp.seconds - b.receptionTimestamp.seconds);
        const attended = patients.filter(p => (p.status === 'em-atendimento' || p.status === 'chamado-medico' || p.status === 'em-retorno') && p.attendedBy === userUid); 
        
        let html = `
            <div class="flex justify-between items-center mb-6">
                <h2 class="text-2xl font-semibold text-gray-700">Atendimento Médico</h2>
                
                <button onclick="document.getElementById('doctor-config-panel').classList.toggle('hidden')" 
                        class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0l-.1.41a2 2 0 01-1.2 1.2l-.41.1c-1.56.38-1.56 2.6 0 2.98l.41.1a2 2 0 011.2 1.2l.1.41c.38 1.56 2.6 1.56 2.98 0l.1-.41a2 2 0 011.2-1.2l.41-.1c1.56-.38 1.56-2.6 0-2.98l-.41-.1a2 2 0 01-1.2-1.2l-.1-.41zM10 5a5 5 0 100 10 5 5 0 000-10z" clip-rule="evenodd" /></svg>
                    Configurar Consultório
                </button>
            </div>

            <div id="doctor-config-panel" class="hidden bg-blue-50 border border-blue-200 p-4 rounded-lg mb-6 shadow-sm">
                <h3 class="font-bold text-blue-800 mb-3 text-sm uppercase">Dados do Profissional (Salvos neste computador)</h3>
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    
                    <div>
                        <label class="block text-xs font-bold text-gray-600 mb-1">Sala de Atendimento</label>
                        <select id="local-room-select" class="w-full border rounded p-2 text-sm doctor-local-setting">
                            <option value="">Selecione a Sala...</option>
                            ${config.rooms ? config.rooms.map(room => `<option value="${room}">${room}</option>`).join('') : ''}
                        </select>
                    </div>

                    <div class="lg:col-span-2">
                        <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Médico (Completo)</label>
                        <input type="text" id="local-doc-name" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Ex: Dr. João Silva">
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-gray-600 mb-1">CRM</label>
                        <input type="text" id="local-doc-crm" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Ex: 12345">
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-gray-600 mb-1">UF CRM</label>
                        <select id="local-doc-uf" class="w-full border rounded p-2 text-sm doctor-local-setting">
                            <option value="">UF</option>
                            ${UFS.map(uf => `
                                <option value="${uf}" ${uf === (config.uf || '') ? 'selected' : ''}>
                                    ${uf}
                                </option>
                            `).join('')}
                        </select>
                    </div>

                     <div>
                        <label class="block text-xs font-bold text-gray-600 mb-1">CNS (Opcional)</label>
                        <input type="text" id="local-doc-cns" class="w-full border rounded p-2 text-sm doctor-local-setting" placeholder="Cartão SUS">
                    </div>
                </div>
                <p class="text-xs text-blue-600 mt-2">* Estes dados serão usados automaticamente nas impressões de receitas e atestados.</p>
            </div>

            <div class="bg-white p-6 rounded-lg shadow-md">
                `; 
        
        if(attended.length > 0) { 
            html += attended.map(p => { 
                const prio = getPriorityClass(p.priority); 
                let actionButtonsHtml; 
                if (p.status === 'chamado-medico' || p.status === 'chamado-retorno') { 
                    actionButtonsHtml = ` <button data-action="recall-doctor" data-id="${p.id}" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Chamar Novamente</button> <button data-action="cancel-call-doctor" data-id="${p.id}" class="bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Cancelar</button> <button data-action="start-consultation" data-id="${p.id}" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Atender</button> <button data-action="no-show-doctor" data-id="${p.id}" class="bg-gray-400 hover:bg-gray-500 text-white font-bold py-2 px-4 rounded-lg text-sm">Não Compareceu</button> `; 
                } else { 
                    actionButtonsHtml = ` <button data-action="finish-consultation" data-id="${p.id}" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-lg">Finalizar</button>
                                        <button data-action="cancel-attendance" data-id="${p.id}" class="bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded-lg">Cancelar Atendimento</button>
                                        <button data-action="no-show-doctor" data-id="${p.id}" class="bg-gray-400 hover:bg-gray-500 text-white font-bold py-2 px-4 rounded-lg text-sm">Não Compareceu</button> `; 
                }
    
                if (typeof window !== 'undefined') {
                    window.savedPrescriptions = p.receitas || []; 
                    window.savedCertificates = p.atestados || []; // Garante a injeção dos atestados na janela global
                }

                // Render das Receitas
                const receitasList = p.receitas || [];
                const receitasHtml = receitasList.length > 0 ? receitasList.map((receita, index) => `
                    <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2">
                        <div class="flex items-center gap-3">
                            <span class="text-2xl bg-blue-100 p-2 rounded-lg text-blue-600">📄</span>
                            <div>
                                <div class="text-xs text-gray-400">${receita.date} às ${receita.time}</div>
                                <div class="font-bold text-sm text-gray-800 line-clamp-1">${receita.summary || 'Receita Médica'}</div>
                            </div>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="window.printSavedPrescription(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir Receita">🖨️</button>
                            <button onclick="window.viewPrescription(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                            <button onclick="window.editPrescription(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                            <button onclick="window.deletePrescription(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
                        </div>
                    </div>
                `).join('') : '<p class="text-sm text-gray-500 italic">Nenhuma receita gerada ainda.</p>';

                // Render dos Atestados (NOVO)
                const atestadosList = p.atestados || [];
                const atestadosHtml = atestadosList.length > 0 ? atestadosList.map((atestado, index) => `
                    <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2 border-l-4 border-l-green-500">
                        <div class="flex items-center gap-3">
                            <span class="text-2xl bg-green-100 p-2 rounded-lg text-green-600">📝</span>
                            <div>
                                <div class="text-xs text-gray-400">${atestado.date} às ${atestado.time}</div>
                                <div class="font-bold text-sm text-gray-800 line-clamp-1">${atestado.summary || 'Atestado Médico'}</div>
                            </div>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="window.printSavedCertificate(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir Atestado">🖨️</button>
                            <button onclick="window.viewCertificate(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                            <button onclick="window.editCertificate(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                            <button onclick="window.deleteCertificate(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
                        </div>
                    </div>
                `).join('') : '<p class="text-sm text-gray-500 italic">Nenhum atestado gerado ainda.</p>';
                
                return `<div class="bg-white p-4 rounded-lg shadow-md border-l-4 border-red-500 mb-6"> 
                    <div class="flex justify-between items-start"> 
                        <div>
                            <p class="font-bold text-lg">${p.name} <span class="text-sm text-gray-500 font-normal">#${p.visitId || 'N/A'}</span></p> 
                            <p class="text-sm text-gray-600"> DN: ${formatBirthdateString(p.birthdate)} (${p.age})</p> 
                            <span class="text-xs font-bold py-1 px-2 rounded-full ${prio.bgc} ${prio.textc}">${prio.text}</span> 
                            <span class="ml-2 text-sm font-bold text-gray-700">Tipo: ${p.isPriority ? 'P' : 'C'}</span> 
                            ${p.status.includes('chamado') ? `<p class="text-sm font-semibold text-red-700 mt-1">Chamado</p>` : ''}
                        </div> 
                        <div class="flex items-center gap-2"> 
                            ${actionButtonsHtml} 
                            <button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full hover:bg-red-100" title="Excluir Cadastro"> 
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg> 
                            </button> 
                        </div> 
                    </div> 
                    
                    <div class="mt-4 border-t pt-4"> 
                        <textarea data-action="save-notes" data-id="${p.id}" class="mt-1 block w-full rounded-md p-2 border-gray-300 shadow-sm focus:border-red-500 focus:ring focus:ring-red-200 focus:ring-opacity-50" rows="4" placeholder="Anotações...">${p.doctorNotes || ''}</textarea> 
                        
                        <div class="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                            
                            <div class="bg-blue-50/30 p-3 rounded-lg border border-blue-100">
                                <div class="flex justify-between items-center mb-3">
                                    <h4 class="text-sm font-bold text-blue-800 flex items-center gap-2">📄 Receitas</h4>
                                    <button type="button" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                        data-id="${p.id}" data-nome="${p.name}" data-nasc="${p.birthdate}" data-peso="${p.weight || ''}" data-cpf="${p.cpf || ''}" data-endereco="${p.address || ''}" data-gender="${p.gender || ''}"
                                        onclick="window.abrirPrescricao(this)">
                                        <span>+ Nova Receita</span>
                                    </button>
                                </div>
                                <div id="prescription-history-list" class="space-y-2">
                                    ${receitasHtml}
                                </div>
                            </div>

                            <div class="bg-green-50/30 p-3 rounded-lg border border-green-100">
                                <div class="flex justify-between items-center mb-3">
                                    <h4 class="text-sm font-bold text-green-800 flex items-center gap-2">📝 Atestados</h4>
                                    <button type="button" class="bg-green-600 hover:bg-green-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm flex items-center gap-2 transition"
                                        data-id="${p.id}" data-nome="${p.name}" data-nasc="${p.birthdate}" data-peso="${p.weight || ''}" data-cpf="${p.cpf || ''}" data-endereco="${p.address || ''}" data-gender="${p.gender || ''}"
                                        onclick="window.openCertificate(this)">
                                        <span>+ Novo Atestado</span>
                                    </button>
                                </div>
                                <div id="certificate-history-list" class="space-y-2">
                                    ${atestadosHtml}
                                </div>
                            </div>

                        </div>
                    </div>
                </div>`; 
            }).join(''); 
        } 
        
        html += `<h3 class="text-xl font-semibold mb-2 border-b pb-2">Aguardando Atendimento (${waiting.length})</h3> <div class="overflow-x-auto"><table class="w-full text-sm"><thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th>Cód. Atend.</th><th>Nº Prontuário</th><th>Triagem</th><th>Risco</th><th>Nome</th><th>Tipo</th><th>Data Nasc.</th><th>Idade</th><th>Ações</th></tr></thead><tbody>`; 
        html += waiting.length > 0 ? waiting.map(p => { 
            const prio = getPriorityClass(p.priority); 
            return `<tr class="bg-white border-b hover:bg-gray-50"><td>${p.visitId || '-'}</td><td>${p.prontuario || '-'}</td><td>${formatTimestamp(p.receptionTimestamp)}</td><td><span class="px-2 py-1 text-xs rounded-full ${prio.bgc} ${prio.textc}">${prio.text}</span></td><td>${p.name}</td><td class="text-center font-bold">${p.isPriority ? 'P' : 'C'}</td><td>${formatBirthdateString(p.birthdate)}</td><td>${p.age}</td> <td class="flex items-center gap-2"> <button data-action="call-patient" data-id="${p.id}" class="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-3 rounded-lg text-xs">Chamar</button><button data-action="attend-patient-direct" data-id="${p.id}" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-3 rounded-lg text-xs">Atender</button> <button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full hover:bg-red-100" title="Excluir Cadastro"> <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg> </button> </td></tr>`; 
        }).join('') : '<tr><td colspan="9" class="text-center py-4">Nenhum paciente.</td></tr>'; 
        html += `</tbody></table></div>`;
        
        html += `<h3 class="text-xl font-semibold mt-8 mb-2 border-b pb-2">Aguardando Retorno (${returning.length})</h3> <div class="overflow-x-auto"><table class="w-full text-sm"><thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th>Cód. Atend.</th><th>Nº Prontuário</th><th>Nome</th><th>Tipo</th><th>Data Nasc.</th><th>Idade</th><th>Origem</th><th>Status</th><th>Ações</th></tr></thead><tbody>`; 
        html += returning.length > 0 ? returning.map(p => {
            const statusText = p.status === 'chamado-retorno' ? 'CHAMADO' : 'AGUARDANDO';
            const statusClass = p.status === 'chamado-retorno' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100';
            let actionsHtml;
            if (p.status === 'chamado-retorno') {
                actionsHtml = `<button data-action="recall-doctor" data-id="${p.id}" class="bg-blue-500 text-white py-1 px-2 text-xs rounded">Chamar Novamente</button> <button data-action="cancel-call-doctor" data-id="${p.id}" class="bg-yellow-500 text-white py-1 px-2 text-xs rounded">Cancelar</button> <button data-action="start-consultation" data-id="${p.id}" class="bg-green-500 text-white py-1 px-2 text-xs rounded">Atender</button>`;
            } else {
                actionsHtml = `<button data-action="call-patient" data-id="${p.id}" class="bg-red-500 text-white py-1 px-2 text-xs rounded">Chamar</button>`;
            }
            return `<tr class="bg-white border-b hover:bg-gray-50"><td>${p.visitId || '-'}</td><td>${p.prontuario || '-'}</td><td>${p.name}</td><td class="text-center font-bold">${p.isPriority ? 'P' : 'C'}</td><td>${formatBirthdateString(p.birthdate)}</td><td>${p.age}</td><td>${p.returnOrigin || 'Recepção'}</td><td><span class="px-2 py-1 text-xs rounded-full ${statusClass}">${statusText}</span></td><td class="flex items-center gap-2"> <div class="flex flex-wrap gap-1">${actionsHtml} <button data-action="no-show-doctor" data-id="${p.id}" class="bg-gray-400 text-white py-1 px-2 text-xs rounded">Não Compareceu</button> <button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full" title="Excluir"><svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg></button></div></td></tr>`;
        }).join('') : '<tr><td colspan="9" class="text-center py-4">Nenhum paciente em retorno.</td></tr>';
        html += `</tbody></table></div></div>`;
        
        return html; 
    },

    radiology(patients) {
        const waitingAmbulatorial = patients.filter(p => ['aguardando-rx-ambulatorial', 'chamado-rx-ambulatorial', 'em-rx-ambulatorial'].includes(p.status));
        const waitingHospitalar = patients.filter(p => ['aguardando-rx-hospitalar', 'chamado-rx-hospitalar', 'em-rx-hospitalar'].includes(p.status));

        const renderPatientList = (pList) => {
            if (pList.length === 0) return '<tr><td colspan="7" class="text-center py-4">Nenhum paciente.</td></tr>';
            
            return pList.map(p => {
                let actionsHtml = '';
                if (p.status === 'aguardando-rx-ambulatorial') {
                    actionsHtml = `<button data-action="call-radiology" data-id="${p.id}" class="bg-blue-500 text-white py-1 px-2 text-xs rounded">Chamar</button>
                                   <button data-action="attend-radiology" data-id="${p.id}" class="bg-green-500 text-white py-1 px-2 text-xs rounded">Atender</button>`;
                } else if (p.status === 'chamado-rx-ambulatorial') {
                    actionsHtml = `<button data-action="recall-radiology" data-id="${p.id}" class="bg-blue-500 text-white py-1 px-2 text-xs rounded">Chamar Novamente</button>
                                   <button data-action="cancel-call-radiology" data-id="${p.id}" class="bg-yellow-500 text-white py-1 px-2 text-xs rounded">Cancelar</button>
                                   <button data-action="attend-radiology" data-id="${p.id}" class="bg-green-500 text-white py-1 px-2 text-xs rounded">Atender</button>`;
                } else if (p.status === 'em-rx-ambulatorial') {
                    actionsHtml = `<button data-action="cancel-attend-radiology" data-id="${p.id}" class="bg-yellow-500 text-white py-1 px-2 text-xs rounded">Cancelar</button>
                                   <button data-action="finish-radiology" data-id="${p.id}" class="bg-green-600 text-white py-1 px-2 text-xs rounded">Finalizar Atendimento</button>`;
                }

                return `<tr class="bg-white border-b hover:bg-gray-50">
                            <td>${p.visitId || '-'}</td>
                            <td>${p.prontuario || '-'}</td>
                            <td>${p.name}</td>
                            <td class="text-center font-bold">${p.isPriority ? 'P' : 'C'}</td>
                            <td>${formatBirthdateString(p.birthdate)}</td>
                            <td>${p.age}</td>
                            <td class="flex items-center gap-2">
                                <div class="flex flex-wrap gap-1">${actionsHtml}</div>
                                <button data-action="delete-patient" data-id="${p.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full" title="Excluir"><svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg></button>
                            </td>
                        </tr>`;
            }).join('');
        };

        return `<h2 class="text-2xl font-semibold mb-4 text-gray-700">Radiologia</h2>
                    <div class="bg-white p-6 rounded-lg shadow-md mb-6">
                        <h3 class="text-xl font-semibold mb-2 border-b pb-2">Exames Ambulatoriais (${waitingAmbulatorial.length})</h3>
                        <div class="overflow-x-auto"><table class="w-full text-sm">
                            <thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th>Cód. Atend.</th><th>Nº Prontuário</th><th>Nome</th><th>Tipo</th><th>Data Nasc.</th><th>Idade</th><th>Ações</th></tr></thead>
                            <tbody>${renderPatientList(waitingAmbulatorial)}</tbody>
                        </table></div>
                    </div>
                    <div class="bg-white p-6 rounded-lg shadow-md">
                        <h3 class="text-xl font-semibold mb-2 border-b pb-2">Atendimento Hospitalar (${waitingHospitalar.length})</h3>
                        <div class="overflow-x-auto"><table class="w-full text-sm">
                            <thead class="text-xs text-gray-700 uppercase bg-gray-50"><tr><th>Cód. Atend.</th><th>Nº Prontuário</th><th>Nome</th><th>Tipo</th><th>Data Nasc.</th><th>Idade</th><th>Ações</th></tr></thead>
                            <tbody>${renderPatientList(waitingHospitalar)}</tbody>
                        </table></div>
                    </div>`;
    },

    panel(patients, uid, attendedToday, config, announcementTemplates, currentAnnouncement, isPanelAudioActive) {        console.log("--- DEBUG PAINEL ---");
        console.log("Config recebida:", config);
        // ---------------------------------------------------------

        // DEFINIÇÃO DE VARIÁVEIS SEGURAS
        // Se config for nulo, usa um objeto vazio para não dar erro
        const safeConfig = config || {}; 
        
        // Define valores padrão se não existirem
        const nomeInstituicao = safeConfig.nomeInstituicao || 'Instituição (Nome não definido)';
        // Corrigindo a classe de altura: h-30 não existe no tailwind padrão, usamos h-24 ou style fixo
    
        // 1. DEFINIÇÃO DO CABEÇALHO
        // Usamos 'config?.parametro' para evitar erros se a configuração estiver vazia
        const panelHeaderHtml = `
            <div style="background-color: white; padding: 10px; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                
                <div style="flex: 1; text-align: left;">
                    ${safeConfig.logo1_url 
                        ? `<img src="${safeConfig.logo1_url}" alt="Logo 1" style="height: 80px; width: auto; max-width: 100%; object-fit: contain;">` 
                        : '<div style="height: 80px; width: 80px; background-color: #f0f0f0; display: flex; align-items: center; justify-content: center; color: #999; font-size: 10px;">Sem Logo 1</div>'
                    }
                </div>

                <div style="flex: 2; text-align: center; padding: 0 10px;">
                    <h1 style="font-size: 24px; font-weight: bold; color: #1f2937; line-height: 1.2;">
                        ${nomeInstituicao}
                    </h1>
                </div>

                <div style="flex: 1; text-align: right;">
                    ${safeConfig.logo2_url 
                        ? `<img src="${safeConfig.logo2_url}" alt="Logo 2" style="height: 80px; width: auto; max-width: 100%; object-fit: contain; margin-left: auto;">` 
                        : '<div style="height: 80px; width: 80px; background-color: #f0f0f0; display: flex; align-items: center; justify-content: center; color: #999; font-size: 10px; margin-left: auto;">Sem Logo 2</div>'
                    }
                </div>
            </div>
        `;
    
        // 2. TELA DE BLOQUEIO DE SOM (Se o áudio não estiver ativo)
        if (!isPanelAudioActive) {
            return `
                <div class="anti-burn-in p-2 h-screen flex flex-col">
                    ${panelHeaderHtml} <div class="flex-grow flex flex-col justify-center">
                        <h2 class="text-3xl font-bold mb-6 text-center text-gray-800">Painel de Chamados</h2>
                        <div class="bg-white p-8 rounded-lg shadow-xl text-center mx-auto max-w-2xl w-full">
                            <p class="text-xl font-semibold text-gray-700 mb-4">O som do painel está desativado.</p>
                            <p class="text-gray-500 mb-6">Clique no botão abaixo para ativar os avisos sonoros neste dispositivo.</p>
                            <button data-action="activate-panel-audio" class="bg-green-500 hover:bg-green-600 text-white font-bold py-3 px-6 rounded-lg text-lg transition duration-200">
                                Ativar Som
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }
    
        // 3. LÓGICA DE CONTEÚDO NORMAL
        let content = '<div class="flex flex-col items-center justify-center h-full"><p class="text-3xl text-gray-400 animate-pulse font-light">Aguardando chamada...</p></div>';
        
        if (currentAnnouncement && currentAnnouncement.text) {
            content = `
                <div class="text-center">
                    <p class="text-3xl sm:text-4xl font-extrabold text-red-600 break-words mb-4">AVISO</p>
                    <div class="teleprompter-container">
                        <p class="text-2xl sm:text-3xl font-semibold teleprompter-text">${currentAnnouncement.text}</p>
                    </div>
                </div>`;
        } else {
            const called = patients.find(p => p.status.startsWith('chamado-'));
            if (called) {
                let destination = 'Atendimento';
                let destColor = 'text-gray-700';
                
                // Definição de Cores por Setor
                if (called.status.includes('triagem')) { destination = 'Triagem'; destColor = 'text-orange-600'; }
                else if (called.status.includes('medico') || called.status.includes('retorno')) { destination = 'Consultório Médico'; destColor = 'text-blue-600'; }
                else if (called.status.includes('rx')) { destination = 'Radiologia'; destColor = 'text-purple-600'; }
    
                content = `
                    <div class="p-6 rounded-lg bg-blue-50 border border-blue-200 patient-called h-full flex flex-col justify-center">
                        <p class="text-4xl sm:text-6xl font-extrabold text-blue-700 break-words mb-4">${called.name}</p>
                        <p class="text-2xl sm:text-3xl font-semibold text-gray-700 mb-2">Dirija-se à</p>
                        <p class="text-3xl sm:text-5xl font-bold ${destColor}">${destination}</p>
                    </div>`;
            }
        }
    
        // 4. RETORNO FINAL (Tela Principal)
        return `
            <div class="anti-burn-in p-2 min-h-screen flex flex-col">
                ${panelHeaderHtml}
                
                <h2 class="text-2xl font-bold mt-4 mb-2 text-center text-gray-700">Painel de Chamados</h2>
                
                <div class="bg-white p-4 rounded-lg shadow-xl flex-grow flex flex-col">
                    <div id="panel-current-call" class="text-center py-4 flex-grow flex items-center justify-center">
                        ${content}
                    </div>
                </div>
    
                <div class="fixed bottom-4 left-6 z-10 opacity-80 hover:opacity-100 transition-opacity">
                    <div class="backdrop-blur-md bg-white/30 border border-white/40 shadow-lg rounded-lg px-3 py-1.5 flex items-center gap-2">
                        <div class="h-6 w-6 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-md flex items-center justify-center text-white text-[10px] font-bold">
                            drJB
                        </div>
                        <div class="flex flex-col text-left">
                            <span class="text-[9px] text-gray-600 leading-none">Solução tecnológica</span>
                            <span class="text-[10px] font-bold text-gray-800 leading-none">João Batista Costa</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    announcements (patients, uid, attended, config, templates) {
        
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
    },

    monitoring(patients, uid, attendedToday) {
        const sorter = (a, b) => {
            const riskDifference = (a.priority || 99) - (b.priority || 99);
            if (riskDifference !== 0) return riskDifference;
            const priorityA = a.isPriority ? 1 : 0;
            const priorityB = b.isPriority ? 1 : 0;
            const legalPriorityDifference = priorityB - priorityA;
            if (legalPriorityDifference !== 0) return legalPriorityDifference;
            return (a.receptionTimestamp?.seconds || 0) - (b.receptionTimestamp?.seconds || 0);
        };
        const waiting = patients.filter(p => p.status === 'aguardando-atendimento').sort(sorter);
        
        return `
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                    <h2 class="text-2xl font-bold text-gray-800 flex items-center">
                        <span class="bg-blue-600 w-2 h-8 mr-3 rounded-full"></span> 
                        Acompanhamento do Dia
                    </h2>
                    <p class="text-sm text-gray-500 ml-5">Fluxo operacional de pacientes</p>
                </div>
                
                <div class="relative w-full md:w-96">
                    <span class="absolute inset-y-0 left-0 flex items-center pl-3">
                        <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </span>
                    <input 
                        type="text" 
                        id="searchPatient" 
                        placeholder="Nome, prontuário ou código..." 
                        class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm transition-all shadow-sm"
                    >
                </div>
            </div>
            
            <div class="flex flex-col gap-8">
                <div class="bg-white rounded-xl shadow-lg border-t-4 border-blue-500 overflow-hidden">
                    <div class="p-4 bg-blue-50 border-b border-blue-100 flex justify-between items-center">
                        <h3 class="text-lg font-bold text-blue-800 uppercase tracking-wider">Aguardando Atendimento</h3>
                        <span class="bg-blue-500 text-white px-3 py-1 rounded-full text-xs font-bold">${waiting.length} Pacientes</span>
                    </div>
                    <div class="overflow-x-auto text-left">
                        <table class="w-full text-sm">
                            <thead class="bg-gray-50 text-gray-600 uppercase text-xs font-semibold">
                                <tr>
                                    <th class="px-6 py-3">Cód / Prontuário</th>
                                    <th class="px-6 py-3">Nome do Paciente</th>
                                    <th class="px-6 py-3">Nascimento (Idade)</th>
                                    <th class="px-6 py-3 text-center">Classificação</th>
                                    <th class="px-6 py-3 text-center">Tipo</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100">
                                ${waiting.length > 0 ? waiting.map(p => {
                                    const prio = getPriorityClass(p.priority);
                                    return `
                                    <tr class="hover:bg-blue-50/30 transition-colors">
                                        <td class="px-6 py-4 font-mono text-xs">
                                            <div class="text-blue-600 font-bold">#${p.visitId || '-'}</div>
                                            <div class="text-gray-400 text-[10px]">Pront: ${p.prontuario || '-'}</div>
                                        </td>
                                        <td class="px-6 py-4 font-semibold text-gray-800 uppercase">${p.name}</td>
                                        <td class="px-6 py-4 text-gray-500 whitespace-nowrap">
                                            ${formatBirthdateString(p.birthdate)} 
                                            <span class="text-gray-400 ml-1 font-medium">(${p.age})</span>
                                        </td>
                                        <td class="px-6 py-4 text-center">
                                            <span class="inline-block w-24 px-2 py-1 rounded text-[10px] font-black uppercase ${prio.bgc} ${prio.textc} shadow-sm border border-black/5">
                                                ${prio.text}
                                            </span>
                                        </td>
                                        <td class="px-6 py-4 text-center">
                                            <span class="text-lg ${p.isPriority ? 'text-orange-500' : 'text-gray-300'}" title="${p.isPriority ? 'Prioritário' : 'Normal'}">
                                                ${p.isPriority ? 'P' : 'C'}
                                            </span>
                                        </td>
                                    </tr>`
                                }).join('') : '<tr><td colspan="5" class="text-center py-12 text-gray-400 italic bg-gray-50/50">Nenhum registro encontrado.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="bg-white rounded-xl shadow-lg border-t-4 border-green-500 overflow-hidden">
                    <div class="p-4 bg-green-50 border-b border-green-100 flex justify-between items-center">
                        <h3 class="text-lg font-bold text-green-800 uppercase tracking-wider">Atendimentos Concluídos</h3>
                        <span class="bg-green-600 text-white px-3 py-1 rounded-full text-xs font-bold">${attendedToday.length} Finalizados</span>
                    </div>
                    <div class="overflow-x-auto text-left">
                        <table class="w-full text-sm">
                            <thead class="bg-gray-50 text-gray-600 uppercase text-xs font-semibold">
                                <tr>
                                    <th class="px-6 py-3">Paciente / Identificação</th>
                                    <th class="px-6 py-3 text-center">Risco</th>
                                    <th class="px-6 py-3 text-center">Fluxo Temporal</th>
                                    <th class="px-6 py-3">Status Final</th>
                                    <th class="px-6 py-3 text-center">RX</th>
                                    <th class="px-6 py-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100">
                            ${Array.isArray(attendedToday) && attendedToday.length > 0 
                                ? attendedToday.map(p => {
                                    const prio = getPriorityClass(p.priority);
                                    return `
                                    <tr class="hover:bg-green-50/30 transition-colors">
                                        <td class="px-6 py-4">
                                            <div class="font-bold text-gray-800 uppercase">${p.name}</div>
                                            <div class="text-[11px] text-gray-500 font-medium">
                                                ${formatBirthdateString(p.birthdate)} 
                                                <span class="text-gray-400 italic">(${p.age})</span>
                                            </div>
                                        </td>
                                        <td class="px-6 py-4 text-center">
                                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${prio.bgc} ${prio.textc}">
                                                ${prio.text}
                                            </span>
                                        </td>
                                        <td class="px-6 py-4 text-center">
                                            <div class="text-[10px] text-gray-400 italic">Entrada: ${formatTimestamp(p.receptionTimestamp)}</div>
                                            <div class="text-[11px] text-green-600 font-bold">Saída: ${formatTimestamp(p.finishTimestamp)}</div>
                                        </td>
                                        <td class="px-6 py-4">
                                            <span class="text-[10px] font-bold px-2 py-1 bg-gray-100 rounded text-gray-500 uppercase tracking-tighter">${getFinalStatusText(p.status)}</span>
                                        </td>
                                        
                                        <td class="px-6 py-4">
                                            <i class="fas fa-radiation" 
                                            style="cursor:pointer; color:#e67e22; font-size:1.2rem;"
                                            onclick="abrirPesquisaDrive('${p.name.replace(/'/g, "\\'")}')">
                                            </i>
                                        </td>
                                    
                                        <td class="px-6 py-4 text-right">
                                            <button data-action="delete-patient" data-collection="history" data-id="${p.id}" class="text-gray-300 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-all shadow-sm border border-transparent hover:border-red-100">
                                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                </svg>
                                            </button>
                                        </td>
                                    </tr>`
                                }).join('') : '<tr><td colspan="5" class="text-center py-12 text-gray-400 italic bg-gray-50/50">Nenhum atendimento finalizado hoje.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    },

    config (patients, uid, attendedToday, config, announcementTemplates, currentAnnouncement, isPanelAudioActive) {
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
                            <img id="logo1-preview" src="${config.logo1_url}" class="mt-2 h-20 ${config.logo1_url ? '' : 'hidden'}">
                        </div>
                        <div>
                            <label for="logo2-upload" class="block text-sm font-medium text-gray-700">Logo 2 (Mantenedora)</label>
                            <input type="file" id="logo2-upload" accept="image/*" class="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100">
                            <img id="logo2-preview" src="${config.logo2_url}" class="mt-2 h-20 ${config.logo2_url ? '' : 'hidden'}">
                        </div>
                    </div>
                </fieldset>

                <fieldset class="border p-4 rounded-md">
                     <legend class="text-lg font-semibold px-2">Informações da Instituição</legend>
                     <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mt-2"> <div class="md:col-span-3">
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
                     </div>
                </fieldset>

                <fieldset class="border p-4 rounded-md">
                     <legend class="text-lg font-semibold px-2">Estrutura de Atendimento</legend>
                     <div class="mt-2">
                        <label for="room-count" class="block text-sm font-medium text-gray-700">Número de Salas de Atendimento</label>
                        <input type="number" id="room-count" min="1" value="${state.config.roomCount}" class="mt-1 block w-32 rounded-md border-gray-300 shadow-sm p-2">
                     </div>
                     <div id="room-names-container" class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                        ${renderRoomInputs()}
                     </div>
                </fieldset>
                
                <div>
                    <button type="button" data-action="save-config" class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-4 rounded-lg">Salvar Configurações</button>
                </div>
            </form>
        `;
    },
    
    indicadores() {
        return `
            <h2 class="text-2xl font-semibold mb-4 text-gray-700">Indicadores - Atendimentos por Triagem</h2>
            <div class="bg-white p-6 rounded-lg shadow-md mb-6">
                <div class="flex flex-wrap gap-4 items-end">
                    <div>
                        <label for="indicador-date" class="block text-sm font-medium text-gray-700">Pesquisar por Data</label>
                        <input type="date" id="indicador-date" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                    </div>
                    <div>
                        <label for="indicador-month" class="block text-sm font-medium text-gray-700">Pesquisar por Mês</label>
                        <input type="month" id="indicador-month" class="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                    </div>
                    <button data-action="search-indicadores" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Pesquisar</button>
                </div>
            </div>
            <div id="indicadores-results-container" class="bg-white p-6 rounded-lg shadow-md overflow-x-auto">
                <p class="text-gray-500">Selecione uma data ou mês e clique em "Pesquisar".</p>
            </div>
        `;
    }
};