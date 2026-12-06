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

const INSTRUCAO = `Você extrai posologias de trechos de bulas de medicamentos brasileiras para um sistema de apoio à prescrição. Responda SOMENTE com o JSON do esquema.
Regras:
- Use apenas o que está ESCRITO no trecho. Nunca complete doses, frequências, vias ou durações por conhecimento próprio. Se algo não está escrito, use "nao_informada"/"nao_informado" ou null.
- Cada faixa de peso, idade ou público distinto é um item separado, com "rotulo" curto (ex.: "adultos", "6 a 12 anos", "10 a 20 kg", "dose inicial").
- Esquemas em etapas (ex.: 40 mg por 2 dias e depois 20 mg por 5 dias; 1ª semana, 2ª semana...) são UM item com várias "fases", na ordem.
- "tipo": "posologia" para uma dose de uso; "limite" para dose máxima; "ajuste" para insuficiência renal/hepática; "excecao" para "exceto/salvo"; "titulacao" para aumentos sem prazo claro; "outro" se não for dose.
- Faixa de dose ("150 a 200 gotas"): dose_qtd = menor valor e dose_qtd_max = maior.
- Dose por peso: dose_qtd em mg (ou unidade) com por_kg=true; por superfície corporal: por_m2=true.
- "se necessário"/"em caso de dor": se_necessario=true e/ou "condicao" com o texto curto da condição.
- "observacao": só orientações curtas copiadas do trecho (ex.: "engolir inteiro"). Não invente.
- Sem dose numérica no trecho, devolva itens vazios.`;

/** Prompt do usuário: os trechos numerados. */
function montarPrompt(trechos, nome = '') {
    const cab = nome ? `Medicamento: ${String(nome).slice(0, 120)}\n` : '';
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
    return { trechos: limpos, nome: txt(data?.nome, 120) };
}

/** `chamar({sysPrompt, userPrompt, model, schema})` → { json, tokens_in, tokens_out }. Injetável para teste. */
async function interpretarTrechos({ trechos, nome, model, chamar }) {
    const r = await chamar({ sysPrompt: INSTRUCAO, userPrompt: montarPrompt(trechos, nome), model, schema: ESQUEMA });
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
