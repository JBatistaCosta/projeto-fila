// Campo de paciente com sugestões, o MESMO em todos os lugares (receita, atestado, aba Atestado e aba Exames).
// Regras iguais: só lista depois do mínimo (3 letras ou 6 números, igual à aba Pacientes), espera parar de digitar,
// ignora resposta velha, acha nome parecido (a busca é de quem chama), mostra idade/sexo e alergia em vermelho,
// olho para revelar CPF/mãe/endereço, Esc fecha. Escolher chama `aoEscolher(paciente)`; mudar o nome solta o vínculo (`aoSoltar`).
import { botaoOlho } from './olhoRevelar.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { buscaPacienteValida, MINIMOS_ABA, formatarNomePessoa } from '../utils/pacientesMedico.js';

/**
 * @param {object} o
 * @param {HTMLInputElement} o.input campo do nome
 * @param {(termo:string)=>Promise<Array<{paciente:object,detalhe:string,detalheCompleto?:string}>>|Array} o.buscar
 * @param {(paciente:object)=>void} o.aoEscolher
 * @param {()=>void} [o.aoSoltar] chamado quando o nome muda depois de escolher um paciente
 * @param {()=>boolean} o.revelado estado atual do olho
 * @param {(v:boolean)=>void} o.definirRevelado
 * @param {string|null} [o.vinculadoA] nome do paciente já escolhido ao abrir
 * @param {string} [o.idLista]
 * @param {(nome:string)=>Promise<object|null|undefined>} [o.aoCadastrar] se definido, o botão "Cadastrar paciente" aparece SEMPRE no fim da caixa (com ou sem resultados);
 *        devolve o paciente cadastrado (tratado como se tivesse sido escolhido na lista)
 */
export function ligarBuscaPacienteNoCampo({ input, buscar, aoEscolher, aoSoltar = () => {}, revelado, definirRevelado, vinculadoA = null, idLista = '', aoCadastrar = null }) {
    const holder = input.parentElement;
    holder.style.position = 'relative';
    const lista = document.createElement('div');
    lista.className = 'ac-lista';
    if (idLista) lista.id = idLista;
    lista.hidden = true;
    holder.appendChild(lista);
    let vinculo = vinculadoA ? String(vinculadoA).trim() : null;
    let pedido = 0;
    let timer = null;
    const fechar = () => { pedido++; lista.hidden = true; lista.innerHTML = ''; };

    const mostrar = async () => {
        const termo = input.value.trim();
        if (!buscaPacienteValida(termo, MINIMOS_ABA)) return fechar();
        const meu = ++pedido;
        let achados = [];
        try { achados = (await buscar(termo)) || []; } catch (e) { console.warn('[Paciente] busca:', e); }
        if (meu !== pedido) return;   // chegou resposta de uma digitação mais antiga
        const rodape = aoCadastrar
            ? `<div class="ac-rodape" style="padding:8px 10px;${achados.length ? 'border-top:1px solid #e2e8f0;' : ''}font-size:12px;color:#475569">${achados.length ? 'Não é nenhum deles?' : `Nenhum paciente encontrado para "${esc(termo)}".`}
                <button type="button" class="btn prim" data-cadastrar style="display:block;margin-top:6px">+ Cadastrar paciente</button></div>`
            : '';
        if (!achados.length && !aoCadastrar) { lista.hidden = true; lista.innerHTML = ''; return; }
        const aberto = revelado();
        lista.innerHTML = (achados.length ? `<div style="padding:4px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${botaoOlho(aberto)}</div>`
            + achados.map((f, i) => `<div class="ac-item" data-i="${i}"><b>${esc(formatarNomePessoa(f.paciente.name))}</b>
                <span>${esc((aberto && f.detalheCompleto) || f.detalhe || '')}</span>${f.paciente.allergies ? `<span style="color:#b91c1c;font-weight:600">⚠ Alergia: ${esc(f.paciente.allergies)}</span>` : ''}</div>`).join('') : '')
            + rodape;
        lista.querySelector('[data-olho]')?.addEventListener('mousedown', (ev) => { ev.preventDefault(); definirRevelado(!aberto); mostrar(); });
        lista.querySelector('[data-cadastrar]')?.addEventListener('mousedown', async (ev) => {
            ev.preventDefault();
            fechar();
            const novo = await aoCadastrar(termo);
            if (novo) { vinculo = String(novo.name || '').trim(); aoEscolher(novo); }
        });
        lista.hidden = false;
        lista.querySelectorAll('.ac-item').forEach((it) => it.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            const paciente = achados[Number(it.dataset.i)].paciente;
            vinculo = String(paciente.name || '').trim();   // antes de preencher: o preenchimento dispara 'input' e não pode soltar o vínculo
            aoEscolher(paciente);
            fechar();
        }));
    };

    input.addEventListener('input', () => {
        if (vinculo && input.value.trim() !== vinculo) { vinculo = null; aoSoltar(); }   // mudou o nome: já não é o paciente escolhido
        clearTimeout(timer);
        pedido++;
        if (!buscaPacienteValida(input.value, MINIMOS_ABA)) return fechar();
        timer = setTimeout(mostrar, 200);   // espera parar de digitar: cada busca vai ao servidor
    });
    input.addEventListener('blur', () => setTimeout(fechar, 150));
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
    return { definirVinculo: (nome) => { vinculo = nome ? String(nome).trim() : null; } };
}
