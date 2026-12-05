// LME: Laudo de Solicitação, Avaliação e Autorização de Medicamento(s) do Componente Especializado da Assistência
// Farmacêutica (modelo nacional, versão de 6 meses). Só lógica (sem tela), como utils/apac.js.
// As posições dos campos vêm do PDF oficial (campos de formulário) e ficam em ui/LmeView.js.

export const RACAS_LME = ['', 'Branca', 'Preta', 'Parda', 'Amarela', 'Indígena', 'Sem informação'];
export const MAX_MEDICAMENTOS = 6;
export const MESES = 6;
export const PREENCHIDO_POR = ['', 'Paciente', 'Mãe do paciente', 'Responsável', 'Médico solicitante', 'Outro'];

export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const num = (v) => txt(v).replace(/[^\d.,]/g, '');

/** Aceita "2026-11-26" ou "26/11/2026"; devolve "26/11/2026" ou o texto como veio. */
export function dataBR(v) {
    const t = txt(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : t;
}

/**
 * Medicamentos do receituário que são do CEAF viram linhas do LME: { nome, qtdes: [6 textos] }.
 * `eLme(item)` diz se o item tem o selo LME (ver utils/altoCusto.js). Itens de observação são ignorados.
 */
export function linhasDeMedicamentos(itens = [], eLme = () => true, ativoDe = () => '') {
    return (itens || [])
        .filter((i) => i && !i.isObs && txt(i.name) && eLme(i))
        .slice(0, MAX_MEDICAMENTOS)
        .map((i) => ({ nome: txt(i.name), ativo: txt(ativoDe(i)), qtdes: Array(MESES).fill('') }));
}

/** Dados prontos para imprimir. Tudo é texto simples; o que não vier fica em branco (o médico completa na janela). */
export function montarLme({ estabelecimento = {}, paciente = {}, medicamentos = [], cid = '', diagnostico = '', anamnese = '',
    tratamentoPrevio = {}, incapaz = {}, medico = {}, preenchidoPor = {}, extras = {} } = {}) {
    const meds = (medicamentos || []).slice(0, MAX_MEDICAMENTOS).map((m) => ({
        nome: txt(m.nome),
        qtdes: Array.from({ length: MESES }, (_, i) => txt((m.qtdes || [])[i]).slice(0, 6)),
    })).filter((m) => m.nome);
    return {
        estabelecimento: { cnes: soDigitos(estabelecimento.cnes).slice(0, 7), nome: txt(estabelecimento.nome) },
        paciente: {
            nome: txt(paciente.nome), mae: txt(paciente.mae), peso: num(paciente.peso), altura: num(paciente.altura),
            raca: RACAS_LME.includes(extras.raca) ? extras.raca : '', etnia: txt(extras.etnia),
            telefone1: txt(extras.telefone1 ?? paciente.telefone), telefone2: txt(extras.telefone2),
            documento: extras.documentoTipo === 'CNS' ? 'CNS' : (extras.documentoTipo === 'CPF' ? 'CPF' : ''),
            documentoNumero: soDigitos(extras.documentoNumero ?? ''), email: txt(extras.email ?? paciente.email),
        },
        medicamentos: meds,
        cid: txt(cid), diagnostico: txt(diagnostico), anamnese: String(anamnese || '').trim(),
        tratamentoPrevio: { resposta: tratamentoPrevio.resposta === 'SIM' ? 'SIM' : tratamentoPrevio.resposta === 'NAO' ? 'NAO' : '', relato: txt(tratamentoPrevio.relato) },
        incapaz: { resposta: incapaz.resposta === 'SIM' ? 'SIM' : incapaz.resposta === 'NAO' ? 'NAO' : '', responsavel: txt(incapaz.responsavel) },
        medico: { nome: txt(medico.nome), cns: soDigitos(medico.cns).slice(0, 15), data: txt(medico.data) },
        preenchidoPor: { tipo: PREENCHIDO_POR.includes(preenchidoPor.tipo) ? preenchidoPor.tipo : '', nome: txt(preenchidoPor.nome), cpf: soDigitos(preenchidoPor.cpf).slice(0, 11) },
    };
}

/**
 * Campos de preenchimento obrigatório (os do formulário com asterisco que o sistema preenche) que ainda estão vazios.
 * Só avisa: o médico decide imprimir assim mesmo. 17 (assinatura) e 23 (assinatura do responsável) são à mão.
 */
export function faltandoObrigatorios(l) {
    const f = [];
    if (!l.estabelecimento.cnes) f.push('1 - CNES');
    if (!l.paciente.nome) f.push('3 - Nome do paciente');
    if (!l.paciente.mae) f.push('4 - Nome da mãe');
    if (!l.paciente.peso) f.push('5 - Peso');
    if (!l.paciente.altura) f.push('6 - Altura');
    if (!l.medicamentos.length) f.push('7 - Medicamento(s)');
    else if (l.medicamentos.some((m) => !m.qtdes[0])) f.push('8 - Quantidade solicitada (1º mês)');
    if (!l.cid) f.push('9 - CID-10');
    if (!l.anamnese) f.push('11 - Anamnese');
    if (!l.tratamentoPrevio.resposta) f.push('12 - Tratamento prévio (sim/não)');
    if (!l.incapaz.resposta) f.push('13 - Atestado de capacidade (sim/não)');
    else if (l.incapaz.resposta === 'SIM' && !l.incapaz.responsavel) f.push('13 - Nome do responsável');
    if (!l.medico.nome) f.push('14 - Nome do médico');
    if (!l.medico.cns) f.push('15 - CNS do médico');
    if (!l.medico.data) f.push('16 - Data da solicitação');
    if (!l.paciente.raca) f.push('19 - Raça/cor/etnia');
    if (!l.paciente.documentoNumero) f.push('21 - CPF ou CNS do paciente');
    return f;
}
