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

export function rotuloPapeis(papeis) {
    const lista = (papeis || []).map((p) => ROTULO_PAPEL[p] || p);
    return lista.length ? lista.join(' + ') : '—';
}

export const ehAdmin = (m) => !!m && m.ativo !== false && (m.papeis || []).includes('admin');

/** Conselhos que os papéis escolhidos exigem, sem repetir (enfermeiro e técnico usam o mesmo COREN). */
export function conselhosExigidos(papeis) {
    return [...new Set((papeis || []).map((p) => CONSELHO_DO_PAPEL[p]).filter(Boolean))];
}

/** Algum dos papéis escolhidos registra procedimentos? */
export const permiteProcedimentos = (papeis) => (papeis || []).some((p) => PAPEIS_COM_PROCEDIMENTO.includes(p));

/** Registros de um membro como lista (aceita o formato antigo, com um `registro` só). */
export function registrosDoMembro(m) {
    if (Array.isArray(m?.registros) && m.registros.length) return m.registros;
    return m?.registro && m.registro.numero ? [m.registro] : [];
}

/** Texto "Reumatologia, Clínica médica" (ou lista) → lista sem repetição (ignora acento e maiúscula), até 60 letras cada. */
export function listaEspecialidades(entrada) {
    const bruto = Array.isArray(entrada) ? entrada : String(entrada == null ? '' : entrada).split(/[,;\n]/);
    const vistos = new Set(), lista = [];
    for (const e of bruto.map(so).filter(Boolean)) {
        const k = e.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
        if (!vistos.has(k)) { vistos.add(k); lista.push(e.slice(0, 60)); }
    }
    return lista;
}

/** Dados do formulário (valores crus) → pedido para a Function.
 *  `f.papeis` = papéis marcados; `f.registros` = { CRM: {numero, uf}, ... } só dos conselhos exigidos. */
export function montarPedido(f) {
    const marcados = new Set((f.papeis || []).map(so));
    const papeis = PAPEIS.filter((p) => marcados.has(p));
    const registros = conselhosExigidos(papeis).map((conselho) => {
        const r = (f.registros || {})[conselho] || {};
        return { conselho, numero: so(r.numero).replace(/\D/g, ''), uf: so(r.uf).toUpperCase() };
    });
    return {
        papeis,
        registros,
        procedimentosHabilitados: permiteProcedimentos(papeis) ? [...new Set((f.procedimentos || []).filter((p) => PROCEDIMENTOS.includes(p)))] : [],
        especialidades: listaEspecialidades(f.especialidades != null ? f.especialidades : f.especialidade),
        duracaoMin: so(f.duracaoMin) === '' ? null : Number(so(f.duracaoMin)),
        salasIds: [...new Set((f.salasIds || []).map(so).filter(Boolean))],
    };
}

/** Erros do formulário, na ordem em que aparecem (lista vazia = pode enviar). */
export function validarPedido(p, { novo = false, email = '' } = {}) {
    const erros = [];
    if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(so(email))) erros.push('Informe um e-mail válido (a pessoa precisa já ter conta no sistema).');
    if (!p.papeis.length) erros.push('Marque pelo menos um papel.');
    for (const c of conselhosExigidos(p.papeis)) {
        const r = (p.registros || []).find((x) => x.conselho === c);
        if (!r || !r.numero) erros.push(`Informe o número do ${c}.`);
        else if (!UFS.includes(r.uf)) erros.push(`Escolha a UF do ${c}.`);
    }
    if ((p.especialidades || []).length > 10) erros.push('No máximo 10 especialidades por pessoa.');
    if (p.duracaoMin != null && (!Number.isInteger(p.duracaoMin) || p.duracaoMin < 5 || p.duracaoMin > 480)) erros.push('A duração padrão deve ficar entre 5 e 480 minutos.');
    return erros;
}

/** Ativos primeiro, administradores antes, depois por nome/e-mail. */
export function ordenarEquipe(membros) {
    const chave = (m) => String(m.nome || m.email || m.uid || '').toLocaleLowerCase('pt-BR');
    return [...membros].sort((a, b) => (b.ativo !== false) - (a.ativo !== false)
        || (ehAdmin(b) ? 1 : 0) - (ehAdmin(a) ? 1 : 0)
        || chave(a).localeCompare(chave(b), 'pt-BR'));
}

/** Texto dos registros do membro: "CRM 12345/CE · CRO 777/SP". */
export function textoRegistro(m) {
    return registrosDoMembro(m).map((r) => `${r.conselho} ${r.numero}/${r.uf}`).join(' · ');
}

export function textoProcedimentos(lista) {
    return (lista || []).map((p) => ROTULO_PROCEDIMENTO[p] || p).join(', ');
}
