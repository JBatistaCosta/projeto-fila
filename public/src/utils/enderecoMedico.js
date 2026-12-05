// Endereço em campos (paciente e local de atendimento do médico): CEP, rua, número, complemento, bairro, cidade, UF, referência.
// O texto de uma linha (`address` do paciente, `endereco` do local) continua sendo montado a partir das partes, então tudo que já lê
// esses campos (receita, atestado, pedidos de exame, APAC) segue funcionando. Sem consulta de CEP em serviço externo (LGPD).

const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');

export const CAMPOS_ENDERECO = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'referencia', 'ibge'];   // ibge: código do município (7 números), vem da busca de CEP

/** 62170000 → 62170-000 (aceita texto já formatado). */
export function mascaraCep(v) {
    const d = digitos(v).slice(0, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
export const cepValido = (v) => digitos(v).length === 8;

/** Partes limpas: só os campos conhecidos; CEP só com números; UF em maiúsculas. */
export function normalizarEndereco(raw = {}) {
    const out = {};
    for (const k of CAMPOS_ENDERECO) out[k] = txt(raw?.[k]);
    out.cep = digitos(out.cep).slice(0, 8);
    out.ibge = digitos(out.ibge).slice(0, 7);
    out.uf = out.uf.toUpperCase();
    return out;
}

export const temEndereco = (raw = {}) => CAMPOS_ENDERECO.some((k) => !!normalizarEndereco(raw)[k]);

/** Problemas do endereço (vazio = ok). Tudo é opcional; só confere o formato do que foi preenchido. */
export function validarEndereco(raw = {}) {
    const e = normalizarEndereco(raw);
    const erros = [];
    if (e.cep && e.cep.length !== 8) erros.push('CEP deve ter 8 números.');
    if (e.uf && !/^[A-Z]{2}$/.test(e.uf)) erros.push('UF deve ter 2 letras (ex.: CE).');
    return erros;
}

/** "Rua X, 483, apto 2 — Centro — Mucambo/CE — CEP 62170-000 — ref.: perto da praça". Vazio se não há nenhuma parte. */
export function enderecoEmLinha(raw = {}) {
    const e = normalizarEndereco(raw);
    return [
        [e.logradouro, e.numero, e.complemento].filter(Boolean).join(', '),
        e.bairro,
        [e.cidade, e.uf].filter(Boolean).join('/'),
        e.cep ? `CEP ${mascaraCep(e.cep)}` : '',
        e.referencia ? `ref.: ${e.referencia}` : '',
    ].filter(Boolean).join(' — ');
}

/** Parte "rua, número, complemento — bairro" do local (cidade, UF e CEP saem separados no cabeçalho da receita). */
export function ruaDoLocal(raw = {}) {
    const e = normalizarEndereco(raw);
    const rua = [e.logradouro, e.numero, e.complemento].filter(Boolean).join(', ');
    return [rua, e.bairro].filter(Boolean).join(' — ');
}
