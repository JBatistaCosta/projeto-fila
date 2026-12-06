// functions/posologiaIA.js
// Interpreta TRECHOS de posologia de bula com IA (Gemini) e devolve SAÍDA ESTRUTURADA (JSON com esquema fixo, `responseSchema`).
// A IA só preenche campos; quem monta a linha da barra de comando é o código do navegador (utils/posologiaEstruturada.js).
// Só texto público de bula sai daqui: nenhum dado de paciente. Só Super Admin. Tudo "a conferir". Ver docs/bulasmed-bulas.md.
const UNIDADES = ['mg', 'mcg', 'g', 'mL', 'gotas', 'comprimido', 'capsula', 'UI', 'sache', 'ampola', 'jato', 'aplicacao', 'supositorio', 'adesivo', 'colher_sopa', 'colher_cha', 'colher_sobremesa', 'xicara_cha', 'xicara_cafe', 'copo', 'cm_pomada'];
const VIAS = ['vo', 'sc', 'im', 'iv', 'sl', 'top', 'oft', 'oto', 'nasal', 'inal', 'vr', 'vag', 'transd', 'nao_informada'];
const FREQ = ['vezes_dia', 'intervalo_horas', 'vezes_semana', 'dose_unica', 'nao_informada'];
const DURACAO = ['dias', 'semanas', 'meses', 'continuo', 'nao_informada'];
const MOMENTOS = ['apos_refeicoes', 'antes_refeicoes', 'jejum', 'manha', 'noite', 'ao_deitar', 'nao_informado'];
const TIPOS = ['posologia', 'titulacao', 'limite', 'ajuste', 'excecao', 'outro'];
const TIPO_FAIXA = ['peso', 'idade', 'nenhuma'];
const UN_FAIXA = ['kg', 'meses', 'anos'];

const enumStr = (valores) => ({ type: 'STRING', format: 'enum', enum: valores });
const nulo = (o) => ({ ...o, nullable: true });

/** Esquema de saída do Gemini (`generationConfig.responseSchema`). */
const ESQUEMA = {
    type: 'OBJECT',
    properties: {
        itens: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    trecho_id: { type: 'STRING' },
                    medicamento: { type: 'STRING' },
                    tipo: enumStr(TIPOS),
                    rotulo: { type: 'STRING' },
                    publico: { type: 'STRING' },
                    faixa: {
                        type: 'OBJECT',
                        properties: {
                            tipo_faixa: enumStr(TIPO_FAIXA), unidade: enumStr(UN_FAIXA),
                            min: nulo({ type: 'NUMBER' }), max: nulo({ type: 'NUMBER' }), min_exclusivo: { type: 'BOOLEAN' }, max_exclusivo: { type: 'BOOLEAN' },
                        },
                        required: ['tipo_faixa'],
                    },
                    fases: {
                        type: 'ARRAY',
                        items: {
                            type: 'OBJECT',
                            properties: {
                                dose_qtd: nulo({ type: 'NUMBER' }), dose_qtd_max: nulo({ type: 'NUMBER' }), dose_unidade: enumStr(UNIDADES), por_kg: { type: 'BOOLEAN' }, por_m2: { type: 'BOOLEAN' },
                                via: enumStr(VIAS), frequencia_tipo: enumStr(FREQ), frequencia_valor: nulo({ type: 'NUMBER' }), se_necessario: { type: 'BOOLEAN' },
                                duracao_valor: nulo({ type: 'NUMBER' }), duracao_unidade: enumStr(DURACAO), momento: enumStr(MOMENTOS),
                                condicao: { type: 'STRING' }, observacao: { type: 'STRING' },
                            },
                            required: ['dose_unidade'],
                        },
                    },
                    observacao_geral: { type: 'STRING' },
                },
                required: ['trecho_id', 'tipo', 'rotulo', 'fases'],
            },
        },
    },
    required: ['itens'],
};

const INSTRUCAO = `Você extrai posologias de trechos de documentos de saúde brasileiros (bulas e protocolos clínicos como os PCDT do Ministério da Saúde) para um sistema de apoio à prescrição. Responda SOMENTE com o JSON do esquema, em português do Brasil. O resultado é só uma SUGESTÃO que um revisor humano vai conferir: na dúvida, deixe o campo como "não informado" em vez de adivinhar.
Regras:
- Use apenas o que está ESCRITO no trecho. Nunca complete doses, frequências, vias ou durações por conhecimento próprio, nem "corrija" o documento. Se algo não está escrito, use "nao_informada"/"nao_informado" ou null.
- "medicamento": o nome do medicamento exatamente como aparece no trecho (ex.: "Ácido fólico"). Se o trecho não nomeia o medicamento, use o nome informado no cabeçalho "Medicamento:"; se não houver nenhum, deixe vazio.
- Só devolva item para frase que prescreve DOSE de um medicamento. Ignore descrição de estudos, percentuais de resposta, valores de exame ou de diagnóstico, critérios de inclusão, orientações sem dose e nomes de grupos de pacientes de ensaios clínicos. Se nada no trecho prescreve dose, devolva itens vazios.
- Cada faixa de peso, idade ou público distinto é um item separado, com "rotulo" curto (ex.: "adultos", "6 a 12 anos", "10 a 20 kg", "dose inicial", "doença leve").
- Esquemas em etapas (ex.: 40 mg por 2 dias e depois 20 mg por 5 dias; 1ª semana, 2ª semana...) são UM item com várias "fases", na ordem.
- "tipo": "posologia" para uma dose de uso; "limite" para dose máxima; "ajuste" para insuficiência renal/hepática; "excecao" para "exceto/salvo"; "titulacao" para aumentos sem prazo claro; "outro" se não for dose.
- Faixa de dose ("150 a 200 gotas", "5 a 10 mg/dia"): dose_qtd = menor valor e dose_qtd_max = maior. Nunca escolha um valor só.
- Dose por peso: dose_qtd na unidade do medicamento com por_kg=true; por superfície corporal: por_m2=true. Dose total "por dia" dividida em vezes ("100 mg/dia em 2 doses"): não divida a conta; escreva a dose total em "observacao" e use frequencia_tipo "vezes_dia" com o número de doses.
- "se necessário"/"em caso de dor": se_necessario=true e/ou "condicao" com o texto curto da condição.
- Um protocolo costuma listar várias alternativas ("ou") ou etapas por condição: gere um item por alternativa, com a condição no rótulo.
- "observacao": só orientações curtas copiadas do trecho (ex.: "engolir inteiro", "com alimentos"). Não invente.
Exemplos:
Trecho: "Ácido Fólico: 5 a 10 mg/dia, por via oral, 1 vez ao dia." → medicamento "Ácido Fólico", tipo posologia, rotulo "dose usual", fases: dose_qtd 5, dose_qtd_max 10, mg, vo, vezes_dia 1.
Trecho: "Em 15% dos pacientes do grupo 40 mg houve resposta bioquímica." → itens vazios (descreve estudo, não prescreve).
Trecho: "Crianças de 6 a 12 anos: 5 mL a cada 8 horas por 7 dias." → rotulo "6 a 12 anos", faixa idade 6 a 12 anos, 5 mL, intervalo_horas 8, 7 dias.`;

/** Prompt do usuário: os trechos numerados. */
function montarPrompt(trechos, nome = '', fonte = 'bula') {
    const cab = `${fonte === 'protocolo' ? 'Fonte: protocolo clínico/consenso (vários medicamentos no mesmo documento).\n' : 'Fonte: bula de medicamento.\n'}${nome && fonte !== 'protocolo' ? `Medicamento: ${String(nome).slice(0, 120)}\n` : nome ? `Documento: ${String(nome).slice(0, 120)}\n` : ''}`;
    return `${cab}Trechos (cada um com seu id):\n${trechos.map((t) => `[${t.id}]\n${t.texto}`).join('\n\n')}\n\nDevolva, para cada trecho, os itens estruturados. A resposta é um único JSON: junte os itens de todos os trechos em "itens" e preencha "trecho_id" de cada item com o id do trecho de onde ele veio, exatamente como está entre colchetes.`;
}

const numOuNulo = (x, max = 100000) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) || Number(x) < 0 || Number(x) > max ? null : Number(x));
const em = (x, lista, padrao) => (lista.includes(x) ? x : padrao);
const txt = (x, n = 300) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Garante o formato mesmo se o modelo desobedecer: enums fora da lista viram "não informado", números absurdos viram null. */
function sanearItem(it) {
    if (!it || typeof it !== 'object') return null;
    const fx = it.faixa || {};
    const tipoFaixa = em(fx.tipo_faixa, TIPO_FAIXA, 'nenhuma');
    return {
        trecho_id: txt(it.trecho_id, 80),
        tipo: em(it.tipo, TIPOS, 'outro'),
        medicamento: txt(it.medicamento, 80),
        rotulo: txt(it.rotulo, 120),
        publico: txt(it.publico, 120),
        faixa: tipoFaixa === 'nenhuma' ? { tipo_faixa: 'nenhuma' } : {
            tipo_faixa: tipoFaixa, unidade: em(fx.unidade, UN_FAIXA, tipoFaixa === 'peso' ? 'kg' : 'anos'),
            min: numOuNulo(fx.min), max: numOuNulo(fx.max), min_exclusivo: fx.min_exclusivo === true, max_exclusivo: fx.max_exclusivo === true,
        },
        fases: (Array.isArray(it.fases) ? it.fases : []).slice(0, 12).map((f) => ({
            dose_qtd: numOuNulo(f?.dose_qtd, 100000), dose_qtd_max: numOuNulo(f?.dose_qtd_max, 100000),
            dose_unidade: em(f?.dose_unidade, UNIDADES, null), por_kg: f?.por_kg === true, por_m2: f?.por_m2 === true,
            via: em(f?.via, VIAS.filter((v) => v !== 'nao_informada'), null),
            frequencia_tipo: em(f?.frequencia_tipo, FREQ, 'nao_informada'), frequencia_valor: numOuNulo(f?.frequencia_valor, 168), se_necessario: f?.se_necessario === true,
            duracao_valor: numOuNulo(f?.duracao_valor, 3650), duracao_unidade: em(f?.duracao_unidade, DURACAO, 'nao_informada'),
            momento: em(f?.momento, MOMENTOS, 'nao_informado'), condicao: txt(f?.condicao, 120), observacao: txt(f?.observacao, 200),
        })),
        observacao_geral: txt(it.observacao_geral, 250),
    };
}

function sanearResposta(obj) {
    const lista = Array.isArray(obj?.itens) ? obj.itens : [];
    return lista.slice(0, 40).map(sanearItem).filter(Boolean);
}

const LIMITE_TRECHOS = 8;
const LIMITE_CARACTERES = 1500;

/** Valida e limpa o pedido do navegador. */
function validarPedido(data) {
    const trechos = Array.isArray(data?.trechos) ? data.trechos : [];
    if (!trechos.length || trechos.length > LIMITE_TRECHOS) return { erro: `Envie de 1 a ${LIMITE_TRECHOS} trechos por vez.` };
    const limpos = trechos.map((t, i) => ({ id: txt(t?.id, 80) || String(i), texto: String(t?.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITE_CARACTERES) })).filter((t) => t.texto);
    if (!limpos.length) return { erro: 'Os trechos estão vazios.' };
    return { trechos: limpos, nome: txt(data?.nome, 120), fonte: data?.fonte === 'protocolo' ? 'protocolo' : 'bula' };
}

/** `chamar({sysPrompt, userPrompt, model, schema})` → { json, tokens_in, tokens_out }. Injetável para teste. */
async function interpretarTrechos({ trechos, nome, fonte = 'bula', model, chamar }) {
    const r = await chamar({ sysPrompt: INSTRUCAO, userPrompt: montarPrompt(trechos, nome, fonte), model, schema: ESQUEMA });
    return { itens: sanearResposta(r.json), tokens_in: r.tokens_in || 0, tokens_out: r.tokens_out || 0 };
}

async function chamarGemini({ sysPrompt, userPrompt, model, schema, chave }) {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(chave);
    const m = genAI.getGenerativeModel({
        model: model || 'gemini-3.1-flash-lite-preview', systemInstruction: sysPrompt,
        generationConfig: { temperature: 0, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: schema },
    }, { timeout: 60000 });
    const result = await m.generateContent(userPrompt);
    const text = result.response.text();
    const usage = result.response.usageMetadata || {};
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`Resposta da IA não é JSON: ${text.slice(0, 120)}`); }
    return { json, tokens_in: usage.promptTokenCount || 0, tokens_out: usage.candidatesTokenCount || 0 };
}

module.exports = { ESQUEMA, INSTRUCAO, montarPrompt, sanearItem, sanearResposta, validarPedido, interpretarTrechos, chamarGemini, LIMITE_TRECHOS, LIMITE_CARACTERES };
