// Painel lateral (à direita) para cadastrar um paciente sem sair da receita, do atestado ou das abas.
// Aberto pelo botão "Cadastrar paciente" do campo de paciente (ui/PacienteLookup.js).
// Quem chama entrega `salvar(dados)` (grava, confere duplicados) e recebe o paciente salvo em `aoSalvar`.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { Toast } from './toast.js';
import { ligarBuscaAlergia } from './AlergiaPicker.js';
import { aprimorarCampoData, primeiraDataInvalida } from './CampoData.js';
import { validarPaciente } from '../utils/pacientesMedico.js';
import { ligarMascara } from './MascaraCampo.js';
import { htmlCamposEndereco, htmlCamposContato, ligarCamposEndereco, lerEnderecoDosCampos, lerContatoDosCampos } from './CamposEndereco.js';

const ID = 'painel-paciente';

export function fecharPainelPaciente() { document.getElementById(ID)?.remove(); document.getElementById(ID + '-fundo')?.remove(); }

/**
 * @param {object} o
 * @param {string} [o.nome] nome já digitado no campo
 * @param {(dados:object)=>Promise<object|null>} o.salvar devolve o paciente salvo, ou null se o médico desistiu (ex.: duplicado)
 * @param {(paciente:object)=>void} o.aoSalvar
 * @param {()=>void} [o.aoFechar] fechou sem salvar (✕, Cancelar, Esc ou clique fora)
 * @param {object} [o.inicial] paciente existente (edição da ficha da clínica): preenche os campos
 * @param {string} [o.titulo] título do painel (padrão "Cadastrar paciente")
 * @param {string} [o.textoSalvar] texto do botão (padrão "Salvar e usar")
 * @param {boolean} [o.clinico] false esconde peso, altura e alergias (cadastro da clínica: dado clínico fica fora; etapa 3b)
 */
export function abrirPainelPaciente({ nome = '', salvar, aoSalvar, aoFechar = () => {}, inicial = null, titulo = 'Cadastrar paciente', textoSalvar = 'Salvar e usar', clinico = true }) {
    fecharPainelPaciente();
    const fundo = document.createElement('div');
    fundo.id = ID + '-fundo';
    fundo.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.35);z-index:100000';
    const painel = document.createElement('aside');
    painel.id = ID;
    painel.setAttribute('role', 'dialog');
    painel.setAttribute('aria-label', titulo);
    painel.style.cssText = 'position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);background:#fff;z-index:100001;box-shadow:-8px 0 24px rgba(0,0,0,.2);display:flex;flex-direction:column;font-family:inherit';
    const ini = inicial || {};
    const campo = (id, rotulo, valor = '', extra = '') => `<label class="campo">${rotulo}<input id="pp-${id}" value="${esc(valor)}" autocomplete="off" ${extra}></label>`;
    painel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #e2e8f0">
            <b style="font-size:15px">${esc(titulo)}</b>
            <button type="button" class="btn" id="pp-fechar" aria-label="Fechar">✕</button>
        </div>
        <div style="padding:14px 16px;overflow:auto;flex:1">
            <div class="grade">
                <div class="largo">${campo('name', 'Nome completo *', ini.name ?? nome)}</div>
                <label class="campo">Nascimento<input id="pp-birth" type="date" value="${esc(ini.birthdate || '')}"></label>
                <label class="campo">Sexo<select id="pp-gender">${['', 'Masculino', 'Feminino', 'Indeterminado'].map(g => `<option value="${g}" ${g === (ini.gender || '') ? 'selected' : ''}>${g || 'Selecione'}</option>`).join('')}</select></label>
                <div class="largo">${campo('mae', 'Nome da mãe (ajuda a separar homônimos)', ini.nomeMae)}</div>
                ${campo('cpf', 'CPF', ini.cpf, 'inputmode="numeric" placeholder="000.000.000-00"')}
                ${campo('cns', 'CNS (cartão SUS)', ini.cns, 'inputmode="numeric"')}
                ${campo('email', 'E-mail (para enviar documentos)', ini.email, 'type="email" placeholder="paciente@exemplo.com" autocomplete="off"')}
                ${clinico ? `${campo('weight', 'Peso (kg)', '', 'inputmode="decimal" data-num="dec"')}
                ${campo('height', 'Altura (cm)', '', 'inputmode="decimal" data-num="dec"')}
                <div class="largo">${campo('allergies', 'Alergias', '', 'placeholder="Ex.: dipirona, penicilina" style="color:#b91c1c;font-weight:600"')}</div>` : ''}
            </div>
            <details style="margin-top:10px" ${inicial ? 'open' : ''}><summary style="cursor:pointer;font-size:12px;font-weight:700;color:#1d4ed8">Telefone, endereço e contato de recado (opcional)</summary>
                <div class="grade" style="margin-top:8px">${htmlCamposContato('pp', ini)}${htmlCamposEndereco('pp', ini.enderecoDet, ini.address)}</div>
            </details>
            <p class="ajuda">${inicial ? 'Só o nome é obrigatório.' : 'Só o nome é obrigatório. Dá para completar depois na aba Pacientes.'}</p>
        </div>
        <div style="display:flex;gap:8px;padding:12px 16px;border-top:1px solid #e2e8f0">
            <button type="button" class="btn prim" id="pp-salvar">${esc(textoSalvar)}</button>
            <button type="button" class="btn" id="pp-cancelar">Cancelar</button>
        </div>`;
    document.body.append(fundo, painel);
    const q = (id) => painel.querySelector('#pp-' + id);
    if (clinico) ligarBuscaAlergia(q('allergies'));
    aprimorarCampoData(q('birth'), { nascimento: true, mostrarIdade: true });
    [['cpf', 'cpf'], ['cns', 'cns']].forEach(([id, tipo]) => ligarMascara(q(id), tipo));
    ligarCamposEndereco(painel, 'pp');
    let salvo = false;
    const fechar = () => { document.removeEventListener('keydown', aoTecla, true); fecharPainelPaciente(); if (!salvo) aoFechar(); };
    const aoTecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', aoTecla, true);
    q('fechar').onclick = fechar; q('cancelar').onclick = fechar; fundo.onclick = fechar;
    q('salvar').onclick = async () => {
        const dados = {
            name: q('name').value, birthdate: q('birth').value, gender: q('gender').value, nomeMae: q('mae').value, cpf: q('cpf').value, cns: q('cns').value,
            ...lerContatoDosCampos(painel, 'pp'), enderecoDet: lerEnderecoDosCampos(painel, 'pp'), email: q('email').value,
            ...(clinico ? { weight: q('weight').value, height: q('height').value, allergies: q('allergies').value } : {}),
        };
        const dataRuim = primeiraDataInvalida(painel);
        if (dataRuim) return Toast.error(dataRuim);
        const problemas = validarPaciente(dados);
        if (problemas.length) { q('name').focus(); return Toast.error(problemas[0]); }
        const botao = q('salvar');
        botao.disabled = true;
        try {
            const paciente = await salvar(dados);
            if (!paciente) { botao.disabled = false; return; }
            salvo = true;
            fechar();
            aoSalvar(paciente);
        } catch (e) { console.error(e); botao.disabled = false; Toast.error('Não foi possível salvar o paciente.'); }
    };
    q('name').focus();
    q('name').setSelectionRange(q('name').value.length, q('name').value.length);
}
