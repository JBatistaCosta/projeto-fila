import {
    formatBirthdateString,
} from '../../utils/helpers.js';

export const radiology = (patients) => {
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
};
