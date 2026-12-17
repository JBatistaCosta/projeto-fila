// Locais de atendimento do médico (módulo Prescrição, sem vínculo de unidade).
// O local só personaliza o cabeçalho e os dados obrigatórios da receita (nome, endereço, telefone);
// não dá acesso a catálogo, fila nem prontuário de nenhuma unidade.

import { normalizarEndereco, ruaDoLocal } from './enderecoMedico.js';
import { logoValido } from './logoVetor.js';

const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');

/** Campos gravados em cada local. */
export const CAMPOS_LOCAL = ['nome', 'mantenedora', 'secundaria', 'cnes', 'endereco', 'cidade', 'uf', 'contato1', 'contato2'];
/** Endereço em partes (além de `endereco`, `cidade` e `uf`). `endereco` continua sendo a linha "rua, número, complemento — bairro" que a receita lê. */
export const CAMPOS_ENDERECO_LOCAL = ['cep', 'logradouro', 'numero', 'complemento', 'bairro'];

/**
 * Imagens do cabeçalho: uma em cada canto, com DUAS fontes que podem existir juntas: `logoX` = link https do Storage (caminho em `logoXPath`)
 * e `logoXCodigo` = logo em código (`data:`, sem Storage; ver logoVetor.js). `logoXUsar` ('storage' | 'codigo') diz qual sai na receita.
 */
export const CAMPOS_IMAGEM = ['logoEsquerda', 'logoEsquerdaPath', 'logoEsquerdaCodigo', 'logoEsquerdaUsar', 'logoDireita', 'logoDireitaPath', 'logoDireitaCodigo', 'logoDireitaUsar'];
export const LADOS_IMAGEM = { esquerda: 'logoEsquerda', direita: 'logoDireita' };
const urlSegura = (u) => logoValido(u);
const caminhoSeguro = (c) => (/^medicos\/[\w-]+\/locais\/[\w-]+\/[\w.-]+$/.test(String(c ?? '').trim()) ? String(c).trim() : '');

/** Local limpo: só os campos conhecidos, sem espaços sobrando, UF em maiúsculas. */
export function normalizarLocal(raw = {}) {
    const out = {};
    for (const k of CAMPOS_LOCAL) out[k] = txt(raw[k]);
    out.uf = out.uf.toUpperCase();
    const det = normalizarEndereco({ ...raw, cidade: out.cidade, uf: out.uf });
    for (const k of CAMPOS_ENDERECO_LOCAL) out[k] = det[k];
    // Com a rua preenchida, a linha do endereço é montada das partes; local antigo (só `endereco`) segue como está
    if (det.logradouro) out.endereco = ruaDoLocal(det);
    if (/^[\d.\s-]*$/.test(out.cnes)) out.cnes = digitos(out.cnes);   // só números (tira pontos e traços)
    out.contato1Whats = !!raw.contato1Whats;
    out.contato2Whats = !!raw.contato2Whats;
    for (const L of ['Esquerda', 'Direita']) {
        const https = /^https:/.test(urlSegura(raw['logo' + L])) ? urlSegura(raw['logo' + L]) : '';
        const codigo = /^https:/.test(urlSegura(raw['logo' + L + 'Codigo'])) ? '' : urlSegura(raw['logo' + L + 'Codigo']);
        out['logo' + L] = https;
        out['logo' + L + 'Path'] = https ? caminhoSeguro(raw['logo' + L + 'Path']) : '';
        out['logo' + L + 'Codigo'] = codigo;
        // Só há escolha quando existem os dois; com um só, vale esse. Sem escolha gravada, o logo em código (mais novo e sem Storage) vence.
        out['logo' + L + 'Usar'] = https && codigo ? (raw['logo' + L + 'Usar'] === 'storage' ? 'storage' : 'codigo') : (codigo ? 'codigo' : 'storage');
    }
    return out;
}

/** Logo que sai no cabeçalho em um canto ('Esquerda' ou 'Direita'): o do Storage ou o em código, conforme `logoXUsar`. */
export function logoEfetivo(local = {}, canto = 'Esquerda') {
    const l = normalizarLocal(local);
    return (l['logo' + canto + 'Usar'] === 'codigo' ? l['logo' + canto + 'Codigo'] : l['logo' + canto]) || '';
}

/** Lista de problemas (vazia quando está tudo certo). A receita exige nome, endereço e telefone do local. */
export function validarLocal(raw = {}) {
    const l = normalizarLocal(raw);
    const problemas = [];
    if (!l.nome) problemas.push('Informe o nome do local de atendimento.');
    if (!l.endereco) problemas.push('Informe o endereço do local.');
    if (!l.contato1) problemas.push('Informe um telefone de contato do local.');
    if (l.uf && !/^[A-Z]{2}$/.test(l.uf)) problemas.push('A UF deve ter 2 letras (ex.: SP).');
    if (l.cep && l.cep.length !== 8) problemas.push('CEP deve ter 8 números.');
    if (l.cnes && !/^\d{7}$/.test(l.cnes)) problemas.push('O CNES tem 7 números (deixe em branco se não tiver).');
    return problemas;
}

/**
 * Local no formato `config` que a receita impressa já lê (PrescriptionView). `semPadroes` desliga os textos de
 * prefeitura/secretaria que a receita usa quando a unidade não os informa: médico autônomo não é "Prefeitura Municipal".
 */
export function localParaConfig(raw = {}) {
    const l = normalizarLocal(raw);
    return {
        semPadroes: true,
        nomeInstituicao: l.nome,
        nomeMantenedora: l.mantenedora,
        nomeSecundaria: l.secundaria,
        cnes: l.cnes,
        endereco: l.endereco,
        cidade: l.cidade,
        uf: l.uf,
        contato1: l.contato1,
        contato2: l.contato2,
        cep: l.cep,
        contato1Whats: l.contato1Whats,
        contato2Whats: l.contato2Whats,
        // A receita já lê estes dois nomes: logo2_url fica no canto esquerdo e logo1_url no direito
        logo2_url: logoEfetivo(l, 'Esquerda'),
        logo1_url: logoEfetivo(l, 'Direita'),
    };
}

/** Local a usar ao abrir a tela: o último escolhido, se ainda existir; senão o primeiro da lista. */
export function escolherLocal(locais = [], ultimoId = '') {
    return locais.find(l => l.id === ultimoId) || locais[0] || null;
}

/**
 * Dados do profissional exigidos para prescrever: nome, número do conselho e UF. E-mail e telefone_contato são só para o
 * sistema falar com o médico: ficam fora da receita (ver `dadosParaReceita`).
 */
export function validarProfissional(p = {}) {
    const problemas = [];
    if (!txt(p.name)) problemas.push('Informe o seu nome completo.');
    if (!txt(p.crm)) problemas.push('Informe o número do seu CRM.');
    if (!/^[A-Za-z]{2}$/.test(txt(p.uf))) problemas.push('Informe a UF do CRM (2 letras).');
    if (txt(p.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(p.email))) problemas.push('O e-mail parece incompleto.');
    return problemas;
}

/** Só o que pode aparecer na receita (emitente). Telefone pessoal e e-mail ficam de fora. */
export function dadosParaReceita(p = {}) {
    return { name: txt(p.name), crm: txt(p.crm), uf: txt(p.uf).toUpperCase(), cpf: txt(p.cpf), councilCustomAcronym: txt(p.councilCustomAcronym) };
}
