// Máscara de digitação para CPF, CNS e telefone, igual em todos os campos (ficha, painel lateral, receita, atestado).
// Aceita digitar só números ou colar já formatado; o cursor não pula quando se edita no meio; CPF/CNS completos mas errados
// ganham aviso (borda vermelha + texto), sem travar a digitação. Quem salva/imprime decide se bloqueia (ver `validarPaciente`).
import { mascaraCpf, mascaraCns, mascaraTelefone, cpfValido, cnsValido } from '../utils/pacientesMedico.js';
import { mascaraCep } from '../utils/enderecoMedico.js';

const TIPOS = {
    cpf: { fn: mascaraCpf, completo: 11, valido: cpfValido, msg: 'CPF inválido: confira os números.', placeholder: '000.000.000-00' },
    cns: { fn: mascaraCns, completo: 15, valido: cnsValido, msg: 'CNS com dígito verificador diferente: confira os números.', placeholder: '000 0000 0000 0000' },
    cep: { fn: mascaraCep, completo: 8, valido: null, msg: '', placeholder: '00000-000' },
    telefone: { fn: mascaraTelefone, completo: 0, valido: null, msg: '', placeholder: '(00) 00000-0000' },
};
const nDigitos = (t) => String(t).replace(/\D/g, '').length;

/** @param {HTMLInputElement} input @param {'cpf'|'cns'|'cep'|'telefone'} tipo */
export function ligarMascara(input, tipo) {
    const cfg = TIPOS[tipo];
    if (!input || !cfg || input.dataset.mascara) return;
    input.dataset.mascara = tipo;
    input.inputMode = 'numeric';
    if (!input.placeholder) input.placeholder = cfg.placeholder;
    const aviso = document.createElement('small');
    aviso.style.cssText = 'display:none;color:#b91c1c;font-size:11px;font-weight:600;margin-top:2px';
    aviso.setAttribute('role', 'alert');
    input.insertAdjacentElement('afterend', aviso);

    const conferir = () => {
        const d = String(input.value).replace(/\D/g, '');
        const ruim = !!cfg.valido && d.length === cfg.completo && !cfg.valido(d);
        input.style.borderColor = ruim ? '#dc2626' : '';
        input.setAttribute('aria-invalid', ruim ? 'true' : 'false');
        aviso.textContent = ruim ? cfg.msg : '';
        aviso.style.display = ruim ? 'block' : 'none';
    };
    const aplicar = () => {
        const antes = input.value;
        const emFoco = document.activeElement === input;
        const pos = emFoco ? input.selectionStart : null;
        const digitosAntes = pos == null ? 0 : nDigitos(antes.slice(0, pos));
        const novo = cfg.fn(antes);
        if (novo !== antes) {
            input.value = novo;
            if (emFoco) {   // devolve o cursor para depois do mesmo número de dígitos
                let cont = 0; let i = 0;
                while (i < novo.length && cont < digitosAntes) { if (/\d/.test(novo[i])) cont++; i++; }
                try { input.setSelectionRange(i, i); } catch { /* campo sem seleção */ }
            }
        }
        conferir();
    };
    input.addEventListener('input', aplicar);
    input.addEventListener('change', aplicar);
    aplicar();
}
