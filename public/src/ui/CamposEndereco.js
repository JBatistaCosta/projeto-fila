// Campos de endereço e de contato do paciente, iguais na ficha (aba Pacientes) e no painel lateral de cadastro rápido.
// O endereço antigo (uma linha só) vai para o campo "Rua / logradouro" enquanto não houver campos preenchidos, para nada se perder.
// CEP completo: preenche rua, bairro, cidade e UF pela BrasilAPI (`utils/buscaCep.js`); só os 8 números saem do sistema, e cidade e UF seguem o CEP; rua e bairro só se estiverem vazios.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { mascaraCep, normalizarEndereco } from '../utils/enderecoMedico.js';
import { ligarMascara } from './MascaraCampo.js';
import { buscarCep } from '../utils/buscaCep.js';

const campo = (id, rotulo, valor = '', extra = '') => `<label class="campo">${rotulo}<input id="${id}" value="${esc(valor)}" autocomplete="off" ${extra}></label>`;

/** HTML dos campos de endereço; `p` é o prefixo dos ids (ex.: "pc" → pc-cep, pc-logradouro...). Dentro de uma `.grade`. */
export function htmlCamposEndereco(p, enderecoDet = {}, legado = '') {
    const e = normalizarEndereco(enderecoDet);
    const vazio = !Object.values(e).some(Boolean);
    const rua = e.logradouro || (vazio ? String(legado || '') : '');
    return `
        <div>${campo(p + '-cep', 'CEP', mascaraCep(e.cep), 'inputmode="numeric" placeholder="00000-000"')}<span class="ajuda" id="${p}-cep-msg" aria-live="polite" style="font-size:11px"></span></div>
        <div class="largo">${campo(p + '-logradouro', 'Rua / logradouro', rua)}</div>
        ${campo(p + '-numero', 'Número', e.numero, 'placeholder="s/n"')}
        ${campo(p + '-complemento', 'Complemento', e.complemento)}
        ${campo(p + '-bairro', 'Bairro', e.bairro)}
        ${campo(p + '-cidade', 'Cidade', e.cidade)}
        ${campo(p + '-uf', 'UF', e.uf, 'maxlength="2" placeholder="CE"')}
        <input type="hidden" id="${p}-ibge" value="${esc(e.ibge)}">
        <div class="largo">${campo(p + '-referencia', 'Ponto de referência (opcional)', e.referencia, 'placeholder="Ex.: perto da praça, zona rural"')}</div>`;
}

/** HTML de telefone com WhatsApp e do contato de recado/responsável (ids: p-tel, p-whats, p-contato-nome, p-contato-par, p-contato-tel). */
export function htmlCamposContato(p, v = {}) {
    return `
        ${campo(p + '-tel', 'Telefone', v.telefone, 'type="tel" placeholder="(00) 00000-0000"')}
        <label style="display:flex;gap:6px;align-items:center;font-size:12px;color:#334155;align-self:end;padding-bottom:8px"><input type="checkbox" class="sw" id="${p}-whats" ${v.telefoneWhatsapp ? 'checked' : ''}> Este número tem WhatsApp</label>
        <div class="largo" style="margin-top:4px"><b style="font-size:12px">Contato de recado ou responsável</b> <span class="ajuda">(útil para crianças e idosos)</span></div>
        ${campo(p + '-contato-nome', 'Nome', v.contatoNome)}
        ${campo(p + '-contato-par', 'Parentesco', v.contatoParentesco, 'placeholder="Ex.: mãe, filho, cuidador"')}
        ${campo(p + '-contato-tel', 'Telefone do contato', v.contatoTelefone, 'type="tel" placeholder="(00) 00000-0000"')}`;
}

/** Máscaras de CEP, telefones e UF em maiúsculas. `raiz` é o elemento que contém os campos. */
export function ligarCamposEndereco(raiz, p) {
    const q = (id) => raiz.querySelector('#' + p + '-' + id);
    ligarMascara(q('cep'), 'cep');
    const cepInput = q('cep');
    const msg = q('cep-msg');
    let ultimo = '';
    cepInput?.addEventListener('input', async () => {
        const d = cepInput.value.replace(/\D/g, '');
        if (d.length !== 8) { ultimo = ''; if (msg) msg.textContent = ''; const h = q('ibge'); if (h) h.value = ''; return; }
        if (d === ultimo) return;
        ultimo = d;
        if (msg) msg.textContent = 'Buscando endereço…';
        const r = await buscarCep(d);
        if (cepInput.value.replace(/\D/g, '') !== d) return;   // o CEP mudou enquanto buscava
        const hib = q('ibge'); if (hib) hib.value = r?.ibge || '';   // o código do município acompanha o CEP
        if (!r) { if (msg) msg.textContent = 'Não achei esse CEP: preencha à mão.'; return; }
        // Cidade e UF seguem o CEP (é ele que define o município); rua e bairro só entram se estiverem vazios (o que foi digitado vale)
        for (const [id, valor, sempre] of [['logradouro', r.logradouro, false], ['bairro', r.bairro, false], ['cidade', r.cidade, true], ['uf', r.uf, true]]) {
            const c = q(id);
            if (c && valor && (sempre || !c.value.trim())) c.value = valor;
        }
        if (msg) msg.textContent = 'Endereço preenchido pelo CEP (cidade e UF seguem o CEP; confira rua e número).';
    });
    ligarMascara(q('tel'), 'telefone');
    ligarMascara(q('contato-tel'), 'telefone');
    const uf = q('uf');
    uf?.addEventListener('input', () => { uf.value = uf.value.replace(/[^a-zA-Z]/g, '').toUpperCase(); });
}

/** Lê o endereço (objeto `enderecoDet`) dos campos. */
export function lerEnderecoDosCampos(raiz, p) {
    const v = (id) => raiz.querySelector('#' + p + '-' + id)?.value || '';
    return normalizarEndereco({ cep: v('cep'), logradouro: v('logradouro'), numero: v('numero'), complemento: v('complemento'), bairro: v('bairro'), cidade: v('cidade'), uf: v('uf'), referencia: v('referencia'), ibge: v('ibge') });
}

/** Lê telefone, WhatsApp e contato de recado dos campos. */
export function lerContatoDosCampos(raiz, p) {
    const v = (id) => raiz.querySelector('#' + p + '-' + id)?.value || '';
    return { telefone: v('tel'), telefoneWhatsapp: !!raiz.querySelector('#' + p + '-whats')?.checked, contatoNome: v('contato-nome'), contatoParentesco: v('contato-par'), contatoTelefone: v('contato-tel') };
}
