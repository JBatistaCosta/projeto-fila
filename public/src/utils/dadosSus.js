// Dados do cadastro do paciente que o LME e o laudo APAC exigem (CPF/CNS, nome da mãe, endereço, telefones).
// Um só lugar para ler o cadastro (inclusive o endereço em campos, `enderecoDet`) e para conferir o que falta antes de imprimir.
import { normalizarEndereco, ruaDoLocal } from './enderecoMedico.js';

const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');

/**
 * @param {object} c cadastro do paciente (ou parte dele): cpf, cns, nomeMae, telefone, address, enderecoDet, contatoNome, contatoParentesco, contatoTelefone
 * `endereco` = "rua, número, complemento — bairro" (campo 13 da APAC); sem endereço em campos, usa a linha antiga (`address`).
 * Município, código IBGE, UF e CEP só vêm do endereço em campos: nunca se chuta pelo local de atendimento do médico.
 */
export function dadosPacienteSus(c = {}) {
    const det = normalizarEndereco(c.enderecoDet || {});
    return {
        cpf: digitos(c.cpf), cns: digitos(c.cns), mae: txt(c.nomeMae ?? c.mae),
        telefone: txt(c.telefone), responsavel: txt(c.contatoNome), parentesco: txt(c.contatoParentesco), telefoneResp: txt(c.contatoTelefone),
        endereco: ruaDoLocal(det) || txt(c.address),
        municipio: det.cidade, uf: det.uf, cep: det.cep, ibge: det.ibge,
    };
}

/** Documento que o LME pede (campo 21): o CPF; sem CPF, o CNS. */
export function documentoPadraoLme({ cpf = '', cns = '' } = {}) {
    return digitos(cpf) ? 'CPF' : digitos(cns) ? 'CNS' : 'CPF';
}

/** Campos do laudo APAC (já montado por `montarApac`) que o formulário exige do paciente e ainda estão vazios. Só avisa. */
export function faltandoPacienteApac(apac = {}) {
    const p = apac.paciente || {};
    const f = [];
    if (!p.nome) f.push('3 - Nome do paciente');
    if (p.cns.length !== 15) f.push('6 - CNS do paciente (15 números)');
    if (!p.mae) f.push('9 - Nome da mãe');
    if (!p.endereco) f.push('13 - Endereço');
    if (!p.municipio) f.push('14 - Município de residência');
    if (p.ibge.length !== 7) f.push('15 - Código IBGE do município (7 números)');
    if (!p.uf) f.push('16 - UF');
    if (p.cep.length !== 8) f.push('17 - CEP');
    return f;
}
