// src/utils/clinicaEquipe.js
// Lógica da tela da equipe da clínica particular (etapa 1b). Ver docs/clinica-particular-plano.md.
// Constantes espelham functions/clinicaMembros.js (o teste clinicaEquipe.test.mjs confere a paridade).
// Registro profissional e quem pode registrar o quê: "a conferir".

export const PAPEIS = ['admin', 'medico', 'odonto', 'enfermeiro', 'tecnico_enf', 'atendente'];
export const CONSELHO_DO_PAPEL = { medico: 'CRM', odonto: 'CRO', enfermeiro: 'COREN', tecnico_enf: 'COREN' };
export const ROTULO_PAPEL = { admin: 'Administrador', medico: 'Médico', odonto: 'Dentista', enfermeiro: 'Enfermeiro(a)', tecnico_enf: 'Técnico(a) de enfermagem', atendente: 'Atendente' };
export const PAPEIS_COM_PROCEDIMENTO = ['enfermeiro', 'tecnico_enf', 'medico', 'odonto'];
export const PROCEDIMENTOS = [
    'ecg', 'coleta_sangue', 'aplicacao_medicacao_im', 'aplicacao_medicacao_ev', 'aplicacao_medicacao_sc',
    'curativo', 'sutura', 'retirada_pontos', 'nebulizacao', 'glicemia_capilar', 'sinais_vitais',
    'teste_rapido', 'inalacao', 'lavagem_otologica', 'infiltracao',
];
export const ROTULO_PROCEDIMENTO = {
    ecg: 'ECG', coleta_sangue: 'Coleta de sangue', aplicacao_medicacao_im: 'Medicação intramuscular', aplicacao_medicacao_ev: 'Medicação endovenosa',
    aplicacao_medicacao_sc: 'Medicação subcutânea', curativo: 'Curativo', sutura: 'Sutura', retirada_pontos: 'Retirada de pontos', nebulizacao: 'Nebulização',
    glicemia_capilar: 'Glicemia capilar', sinais_vitais: 'Sinais vitais', teste_rapido: 'Teste rápido', inalacao: 'Inalação',
    lavagem_otologica: 'Lavagem otológica', infiltracao: 'Infiltração',
};
export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

const so = (v) => String(v == null ? '' : v).trim();

/** Papel clínico (o único além de admin), ou '' se a pessoa é só administradora. */
export function papelPrincipal(papeis) {
    return (papeis || []).find((p) => p !== 'admin') || '';
}

export function rotuloPapeis(papeis) {
    const lista = (papeis || []).map((p) => ROTULO_PAPEL[p] || p);
    return lista.length ? lista.join(' + ') : '—';
}

export const ehAdmin = (m) => !!m && m.ativo !== false && (m.papeis || []).includes('admin');

/** Dados do formulário (valores crus) → pedido para a Function. `papel` = papel clínico escolhido ('' = só admin). */
export function montarPedido(f) {
    const papel = so(f.papel);
    const papeis = [...(f.admin || papel === 'admin' ? ['admin'] : []), ...(papel && papel !== 'admin' ? [papel] : [])];
    const conselho = CONSELHO_DO_PAPEL[papel];
    const registro = conselho ? { conselho, numero: so(f.numero).replace(/\D/g, ''), uf: so(f.uf).toUpperCase() } : null;
    const permiteProc = PAPEIS_COM_PROCEDIMENTO.includes(papel);
    return {
        papeis,
        registro,
        procedimentosHabilitados: permiteProc ? [...new Set((f.procedimentos || []).filter((p) => PROCEDIMENTOS.includes(p)))] : [],
        especialidade: so(f.especialidade).slice(0, 80),
    };
}

/** Erros do formulário, na ordem em que aparecem (lista vazia = pode enviar). */
export function validarPedido(p, { novo = false, email = '' } = {}) {
    const erros = [];
    if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(so(email))) erros.push('Informe um e-mail válido (a pessoa precisa já ter conta no sistema).');
    if (!p.papeis.length) erros.push('Escolha o papel da pessoa.');
    const papel = papelPrincipal(p.papeis);
    if (CONSELHO_DO_PAPEL[papel]) {
        if (!p.registro || !p.registro.numero) erros.push(`Informe o número do ${CONSELHO_DO_PAPEL[papel]}.`);
        if (!p.registro || !UFS.includes(p.registro.uf)) erros.push('Escolha a UF do registro.');
    }
    return erros;
}

/** Ativos primeiro, administradores antes, depois por nome/e-mail. */
export function ordenarEquipe(membros) {
    const chave = (m) => String(m.nome || m.email || m.uid || '').toLocaleLowerCase('pt-BR');
    return [...membros].sort((a, b) => (b.ativo !== false) - (a.ativo !== false)
        || (ehAdmin(b) ? 1 : 0) - (ehAdmin(a) ? 1 : 0)
        || chave(a).localeCompare(chave(b), 'pt-BR'));
}

/** Texto do registro: "CRM 12345/CE". */
export function textoRegistro(r) {
    return r && r.numero ? `${r.conselho} ${r.numero}/${r.uf}` : '';
}

export function textoProcedimentos(lista) {
    return (lista || []).map((p) => ROTULO_PROCEDIMENTO[p] || p).join(', ');
}
