// functions/aiEnrichment.js
// Enriquecimento clínico via IA (Gemini + Anthropic) para medication_profiles
// e substance_groups. Mantém auditoria em ai_usage_logs e respeita os caps em
// system_config/ai_settings (soft cap → alerta por e-mail).

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");

const anthropicKey = defineSecret("ANTHROPIC_API_KEY");
const resendKey    = defineSecret("RESEND_API_KEY");
const geminiKey    = defineSecret("GEMINI_API_KEY");

const getAnthropicKey = () => process.env.ANTHROPIC_API_KEY || anthropicKey.value();
const getResendKey    = () => process.env.RESEND_API_KEY    || resendKey.value();
const getGeminiKey    = () => process.env.GEMINI_API_KEY    || process.env.GOOGLE_AI_API_KEY || geminiKey.value();

const ALLOWED_CORS_ORIGINS = [
    'https://fila-atendimento-472912.firebaseapp.com',
    'https://fila-atendimento-472912.web.app',
    /https:\/\/fila-atendimento-472912--[^.]+\.web\.app/,
    'https://sistema.regexmed.com.br',
    'https://regexmed.com.br',
    'http://localhost:5000',
    'http://localhost:3000',
];

// ─────────────────────────────────────────────────────────────────────────────
// Defaults da config de IA — usados se system_config/ai_settings não existir
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_AI_SETTINGS = {
    providers: {
        gemini: {
            enabled:         true,
            model:           'gemini-3.1-flash-lite-preview',
            // BRL por 1.000 tokens (estimativa, ajustável pelo Super Admin)
            input_cost_per_1k_brl:  0.0004,
            output_cost_per_1k_brl: 0.00165,
            daily_cap_brl:   50,
            monthly_cap_brl: 500,
        },
        anthropic: {
            enabled:         false,             // habilita após adicionar a key
            model:           'claude-haiku-4-5-20251001',
            input_cost_per_1k_brl:  0.0055,    // ~$1/1M
            output_cost_per_1k_brl: 0.0275,    // ~$5/1M
            daily_cap_brl:   100,
            monthly_cap_brl: 1000,
        },
    },
    routing: {
        simple_tasks:  'gemini',
        complex_tasks: 'gemini',                // muda para 'anthropic' quando habilitado
    },
    alert_email: null,
    alert_at_percent: 80,
};

// ─────────────────────────────────────────────────────────────────────────────
// Schema dos campos enriquecíveis
// path → { description, type, example }
// O prompt da IA é construído dinamicamente apenas com os fields solicitados.
// ─────────────────────────────────────────────────────────────────────────────
const FIELD_SCHEMA = {
    'clinical.administration_route': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Vias de administração possíveis. Valores aceitos: oral, IV, IM, SC, topica, oftalmica, otologica, nasal, retal, vaginal, inalatoria, sublingual, transdermica.',
        example: ['oral', 'IV'],
    },
    'clinical.pregnancy_risk': {
        type: 'enum',
        complexity: 'simple',
        description: 'Categoria de risco na gravidez segundo FDA/ANVISA: "A", "B", "C", "D", "X" ou null se desconhecido.',
        example: 'C',
    },
    'clinical.lactation_risk': {
        type: 'enum',
        complexity: 'simple',
        description: 'Risco na lactação: "compatible", "caution", "avoid" ou null.',
        example: 'caution',
    },
    'clinical.interactions': {
        type: 'array<object>',
        complexity: 'complex',
        description: 'Interações medicamentosas estruturadas. Cada item: { with: nome, severity: "major"|"moderate"|"minor", mechanism: texto, recommendation: texto }. Liste apenas as 5-10 interações clinicamente mais relevantes.',
        example: [{ with: 'varfarina', severity: 'major', mechanism: 'Inibe metabolismo CYP2C9', recommendation: 'Monitorar INR' }],
    },
    'clinical.contraindications': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Contraindicações absolutas (frases curtas, máx 8 itens).',
        example: ['Hipersensibilidade ao princípio ativo', 'Insuficiência hepática grave'],
    },
    'clinical.food_interactions': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Interações com alimentos (frases curtas).',
        example: ['Tomar com estômago vazio', 'Evitar laticínios em até 2h'],
    },
    'clinical.onset_minutes': {
        type: 'number',
        complexity: 'simple',
        description: 'Tempo de início de ação em minutos (média).',
        example: 30,
    },
    'clinical.duration_hours': {
        type: 'number',
        complexity: 'simple',
        description: 'Duração de ação em horas (média).',
        example: 6,
    },
    'clinical.high_alert_reason': {
        type: 'string',
        complexity: 'simple',
        description: 'Motivo de ser high-alert (margem terapêutica estreita, confusão de nome, alta toxicidade etc.). null se não for high-alert.',
        example: 'Margem terapêutica estreita, sobredose pode causar arritmia fatal',
    },
    'clinical.boxed_warnings': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Avisos black-box (caixa preta) regulatórios.',
        example: ['Risco de hepatotoxicidade fatal'],
    },
    'clinical.monitoring': {
        type: 'object',
        complexity: 'complex',
        description: 'Monitoramento terapêutico necessário: { required: bool, parameter: texto, range: texto }.',
        example: { required: true, parameter: 'INR', range: '2.0-3.0' },
    },
    'clinical.nephrotoxic':   { type: 'boolean', complexity: 'simple', description: 'Tem potencial nefrotóxico.', example: false },
    'clinical.hepatotoxic':   { type: 'boolean', complexity: 'simple', description: 'Tem potencial hepatotóxico.', example: false },
    'clinical.ototoxic':      { type: 'boolean', complexity: 'simple', description: 'Tem potencial ototóxico.', example: false },
    'clinical.photosensitive': { type: 'boolean', complexity: 'simple', description: 'Causa fotossensibilidade.', example: false },
    'clinical.notes': {
        type: 'string',
        complexity: 'simple',
        description: 'Observações farmacológicas adicionais relevantes (1-3 frases).',
        example: '...',
    },
    // ── Campos extraídos principalmente da bula ──────────────────────────────
    'clinical.adverse_reactions': {
        type: 'array<object>',
        complexity: 'complex',
        description: 'Reações adversas por frequência, como descritas na bula. Cada item: { reaction: texto, frequency: "muito_comum"|"comum"|"incomum"|"rara"|"muito_rara"|"desconhecida", system: sistema/órgão (opcional) }. Máx 20 itens, priorize as mais frequentes e as graves.',
        example: [{ reaction: 'Náusea', frequency: 'comum', system: 'Gastrointestinal' }],
    },
    'clinical.overdose': {
        type: 'object',
        complexity: 'complex',
        description: 'Superdose: { signs: [sinais e sintomas], management: conduta, antidote: antídoto específico ou null }.',
        example: { signs: ['Sonolência', 'Depressão respiratória'], management: 'Suporte ventilatório e carvão ativado', antidote: 'Naloxona' },
    },
    'clinical.mechanism_of_action': {
        type: 'string',
        complexity: 'simple',
        description: 'Mecanismo de ação em 1-3 frases.',
        example: 'Inibe a enzima ciclo-oxigenase, reduzindo a síntese de prostaglandinas.',
    },
    'clinical.pharmacokinetics': {
        type: 'object',
        complexity: 'complex',
        description: 'Farmacocinética: { half_life_hours: número, protein_binding_pct: número, bioavailability_pct: número, metabolism: texto, excretion: texto }. Use null nos itens que a bula não informar.',
        example: { half_life_hours: 6, protein_binding_pct: 90, bioavailability_pct: 80, metabolism: 'Hepático (CYP2C9)', excretion: 'Renal (70%)' },
    },
    'clinical.special_populations': {
        type: 'object',
        complexity: 'complex',
        description: 'Cuidados por população: { elderly: texto (idosos), pediatric: texto (crianças/neonatos, com faixa etária e restrições), renal: texto, hepatic: texto }. null no que a bula não informar.',
        example: { elderly: 'Iniciar com a menor dose', pediatric: 'Não recomendado abaixo de 12 anos', renal: null, hepatic: null },
    },
    'clinical.iv_administration': {
        type: 'object',
        complexity: 'complex',
        description: 'Preparo e administração parenteral: { reconstitution: texto, dilution: texto, infusion: velocidade/tempo de infusão, stability: estabilidade após preparo, incompatibilities: [soluções/fármacos incompatíveis] }. null se não for injetável.',
        example: { reconstitution: '10 mL de água para injetáveis', dilution: 'SF 0,9% 100 mL', infusion: 'Em 30 minutos', stability: '24 h sob refrigeração', incompatibilities: ['Soluções com cálcio'] },
    },
    'clinical.lab_interference': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Interferência em exames laboratoriais ou alterações laboratoriais esperadas (frases curtas).',
        example: ['Pode elevar transaminases', 'Falso-positivo em teste de glicosúria'],
    },
    'clinical.lifestyle_restrictions': {
        type: 'object',
        complexity: 'simple',
        description: 'Restrições de uso: { alcohol: texto, driving: texto (direção/máquinas), other: texto }. null no que a bula não informar.',
        example: { alcohol: 'Evitar bebidas alcoólicas', driving: 'Pode causar sonolência', other: null },
    },
    'clinical.source_excerpts': {
        type: 'array<object>',
        complexity: 'complex',
        description: 'Trechos literais da bula que sustentam os dados extraídos, para a revisão humana. Cada item: { field: caminho do campo (ex.: "clinical.interactions"), excerpt: trecho copiado da bula, até 300 caracteres }. Inclua ao menos um trecho para cada campo importante preenchido (interações, doses, contraindicações, gravidez). Só texto que realmente está na bula.',
        example: [{ field: 'clinical.contraindications', excerpt: 'Este medicamento é contraindicado para pacientes com hipersensibilidade...' }],
    },
    'clinical.bula_info': {
        type: 'object',
        complexity: 'simple',
        description: 'Identificação da bula usada: { bula_date: data de atualização que consta no texto (AAAA-MM-DD ou texto) ou null, version: versão/código se houver, audience: "paciente"|"profissional"|null }.',
        example: { bula_date: '2025-11-07', version: 'VP_01', audience: 'profissional' },
    },
    'treatment_protocols': {
        type: 'array<object>',
        complexity: 'complex',
        description: 'Protocolos de tratamento por indicação + população. Cada item: { id, indication: { cid10_codes: [], display, notes }, population: { age_group, age_min_years, age_max_years, special: [] }, dosing: { route, regimen, regimen_structured: { dose_value, dose_unit, frequency_hours, formula_per_kg }, duration, max_daily_dose }, adjustments: { renal: [{crcl_min, crcl_max, recommendation}], hepatic: [{child_pugh, recommendation}], dialysis }, evidence_level: "A"|"B"|"C"|null, source_references: [], notes }. Gere os 1-5 protocolos mais relevantes.',
        example: [{ id: 'tp_1', indication: { cid10_codes: ['J18.9'], display: 'Pneumonia comunitária' }, population: { age_group: 'adult', age_min_years: 18 }, dosing: { route: 'oral', regimen: '500mg 8/8h', duration: '7 dias' } }],
    },
    // ── Campos produto-específicos (product_specific.*) ──────────────────────
    'product_specific.manufacturer_warnings': {
        type: 'array<string>',
        complexity: 'simple',
        description: 'Avisos específicos do fabricante para este produto (não do princípio ativo em geral). Ex.: alertas de recall, lotes específicos, advertências de embalagem. Frases curtas, máx 8 itens.',
        example: ['Não refrigerar após abertura', 'Agitar antes de usar'],
    },
    'product_specific.product_notes': {
        type: 'string',
        complexity: 'simple',
        description: 'Observações gerais específicas deste produto comercial (não do princípio ativo). Ex.: diferenças de formulação, informações de validade, características de embalagem relevantes clinicamente.',
        example: 'Formulação de liberação prolongada — não partir ou mastigar o comprimido.',
    },
    'product_specific.storage': {
        type: 'object',
        complexity: 'simple',
        description: 'Condições de armazenamento. Objeto: { temperature: "texto" (ex: "15–30°C"), light: "protect"|"normal", humidity: "dry"|"normal", notes: "texto livre" }.',
        example: { temperature: '15–30°C', light: 'protect', humidity: 'normal', notes: 'Manter na embalagem original.' },
    },
};

// Bulas completas passam fácil de 12k caracteres; o Gemini aceita contexto bem maior.
const BULA_TEXT_LIMIT = 60000;

// ─────────────────────────────────────────────────────────────────────────────
// Settings + auditoria de gastos
// ─────────────────────────────────────────────────────────────────────────────

async function getAiSettings(db) {
    const ref = db.collection('system_config').doc('ai_settings');
    const snap = await ref.get();
    if (!snap.exists) {
        // semeia com defaults na primeira leitura
        await ref.set(DEFAULT_AI_SETTINGS, { merge: true });
        return DEFAULT_AI_SETTINGS;
    }
    return { ...DEFAULT_AI_SETTINGS, ...snap.data() };
}

/** Soma cost_brl_estimated dos logs do dia/mês para um provider. */
async function computeSpend(db, provider) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const dailySnap = await db.collection('ai_usage_logs')
        .where('provider', '==', provider)
        .where('at', '>=', Timestamp.fromDate(startOfDay))
        .get();
    const monthlySnap = await db.collection('ai_usage_logs')
        .where('provider', '==', provider)
        .where('at', '>=', Timestamp.fromDate(startOfMonth))
        .get();

    const sumBrl = (snap) => {
        let total = 0;
        snap.forEach(d => { total += Number(d.data().cost_brl_estimated || 0); });
        return total;
    };
    return {
        daily:   sumBrl(dailySnap),
        monthly: sumBrl(monthlySnap),
    };
}

async function logUsage(db, entry) {
    await db.collection('ai_usage_logs').add({
        ...entry,
        at: FieldValue.serverTimestamp(),
    });
}

function calcCost(providerCfg, tokensIn, tokensOut) {
    const inCost  = (tokensIn  / 1000) * (providerCfg.input_cost_per_1k_brl  || 0);
    const outCost = (tokensOut / 1000) * (providerCfg.output_cost_per_1k_brl || 0);
    return Number((inCost + outCost).toFixed(6));
}

// ─────────────────────────────────────────────────────────────────────────────
// Alerta de soft cap via Resend — dispara se >80% do limite diário ou mensal.
// Tem cooldown de 4h para não spam-ar. Falhas são silenciosas (não bloqueiam).
// ─────────────────────────────────────────────────────────────────────────────

async function sendAiCapAlert(db, settings, provider, spend, providerCfg) {
    const alertEmail = settings.alert_email;
    if (!alertEmail) return;

    // Cooldown: só envia se nunca enviou ou se faz mais de 4h desde o último
    const lastSentAt = settings.last_alert_sent_at?.toDate?.() || null;
    if (lastSentAt && (Date.now() - lastSentAt.getTime()) < 4 * 60 * 60 * 1000) return;

    const apiKey = getResendKey();
    if (!apiKey) return;

    const dailyPct   = providerCfg.daily_cap_brl   ? Math.round((spend.daily   / providerCfg.daily_cap_brl)   * 100) : 0;
    const monthlyPct = providerCfg.monthly_cap_brl ? Math.round((spend.monthly / providerCfg.monthly_cap_brl) * 100) : 0;
    const threshold  = settings.alert_at_percent || 80;

    const html = `
        <div style="font-family:sans-serif;background:#0f172a;color:#e2e8f0;padding:32px;border-radius:12px;max-width:500px;">
            <h2 style="color:#fbbf24;margin:0 0 8px;">⚠️ Alerta de gasto IA — RegexMed</h2>
            <p style="color:#94a3b8;margin:0 0 20px;">O limite configurado foi atingido para o provedor <strong style="color:#e2e8f0">${provider}</strong>.</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
                <tr>
                    <td style="padding:8px;border:1px solid #334155;color:#94a3b8;">Gasto hoje</td>
                    <td style="padding:8px;border:1px solid #334155;color:#fbbf24;font-weight:bold;">R$ ${spend.daily.toFixed(4)} (${dailyPct}% do limite diário)</td>
                </tr>
                <tr>
                    <td style="padding:8px;border:1px solid #334155;color:#94a3b8;">Gasto no mês</td>
                    <td style="padding:8px;border:1px solid #334155;color:#fbbf24;font-weight:bold;">R$ ${spend.monthly.toFixed(4)} (${monthlyPct}% do limite mensal)</td>
                </tr>
                <tr>
                    <td style="padding:8px;border:1px solid #334155;color:#94a3b8;">Limite diário</td>
                    <td style="padding:8px;border:1px solid #334155;">R$ ${providerCfg.daily_cap_brl}</td>
                </tr>
                <tr>
                    <td style="padding:8px;border:1px solid #334155;color:#94a3b8;">Limite mensal</td>
                    <td style="padding:8px;border:1px solid #334155;">R$ ${providerCfg.monthly_cap_brl}</td>
                </tr>
            </table>
            <p style="color:#64748b;font-size:12px;margin-top:20px;">
                Alerta configurado em ${threshold}% do limite. Acesse Configurações IA para ajustar os caps.
            </p>
        </div>`;

    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                from: 'RegexMed <noreply@mail.regexmed.com.br>',
                to: [alertEmail],
                subject: `[RegexMed] Alerta: gasto IA ${provider} ≥ ${threshold}% do limite`,
                html,
            }),
        });
        if (res.ok) {
            // Registra envio para cooldown
            await db.collection('system_config').doc('ai_settings').update({
                last_alert_sent_at: require('firebase-admin/firestore').FieldValue.serverTimestamp(),
            });
        } else {
            logger.warn('[sendAiCapAlert] Resend retornou', res.status);
        }
    } catch (err) {
        logger.warn('[sendAiCapAlert] falha ao enviar:', err.message);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Roteamento auto: campos complexos → complex_tasks; demais → simple_tasks
// ─────────────────────────────────────────────────────────────────────────────
function resolveProvider(requestedProvider, fields, settings) {
    if (requestedProvider && requestedProvider !== 'auto') return requestedProvider;
    const hasComplex = fields.some(f => FIELD_SCHEMA[f]?.complexity === 'complex');
    return hasComplex
        ? (settings.routing?.complex_tasks || 'gemini')
        : (settings.routing?.simple_tasks  || 'gemini');
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolução do alvo + valores atuais (para evitar sobrescrita pela IA)
// ─────────────────────────────────────────────────────────────────────────────
async function loadTargetContext(db, target, id) {
    if (target === 'group') {
        const snap = await db.collection('substance_groups').doc(id).get();
        if (!snap.exists) throw new HttpsError('not-found', `Grupo ${id} não encontrado.`);
        return { kind: 'group', data: snap.data() };
    }
    if (target === 'profile') {
        const profSnap = await db.collection('medication_profiles').doc(id).get();
        if (!profSnap.exists) throw new HttpsError('not-found', `Profile ${id} não encontrado.`);
        const prof = profSnap.data();
        let group = null;
        if (prof.substance_group_id) {
            const gSnap = await db.collection('substance_groups').doc(prof.substance_group_id).get();
            if (gSnap.exists) group = gSnap.data();
        }
        return { kind: 'profile', data: prof, group };
    }
    throw new HttpsError('invalid-argument', `target inválido: ${target}`);
}

function pickByPath(obj, path) {
    if (!obj) return undefined;
    const parts = path.split('.');
    let cur = obj;
    for (const p of parts) {
        if (cur == null) return undefined;
        cur = cur[p];
    }
    return cur;
}

// ─────────────────────────────────────────────────────────────────────────────
// Construção do prompt (campos solicitados + contexto)
// ─────────────────────────────────────────────────────────────────────────────
function buildPrompt({ target, ctx, fields, bulaText }) {
    const cmed = ctx.kind === 'group'
        ? null
        : ctx.data.cmed || null;

    const groupClinical = ctx.kind === 'group'
        ? (ctx.data.clinical || {})
        : (ctx.group?.clinical || {});

    const productSpecific = ctx.kind === 'profile' ? (ctx.data.product_specific || {}) : null;

    const displayName = ctx.kind === 'group'
        ? ctx.data.display_name
        : (cmed?.trade_name || cmed?.name || ctx.data.med_id);

    const substance = ctx.kind === 'group'
        ? ctx.data.substance
        : (cmed?.name || (cmed?.substances_detailed || [])[0]?.name || null);

    const concentration = ctx.kind === 'group' ? ctx.data.concentration : cmed?.concentration;
    const form          = ctx.kind === 'group' ? ctx.data.form          : cmed?.form;

    // Schema solicitado — só os fields pedidos
    const schemaLines = fields.map(f => {
        const s = FIELD_SCHEMA[f];
        if (!s) return `- ${f}: campo livre`;
        return `- "${f}" (${s.type}): ${s.description}`;
    }).join('\n');

    // Valores atuais (para a IA evitar sobrescrita gratuita)
    const currentValues = {};
    for (const f of fields) {
        const v = pickByPath(ctx.kind === 'group' ? ctx.data : { clinical: groupClinical, product_specific: productSpecific, treatment_protocols: ctx.group?.treatment_protocols }, f);
        if (v !== undefined) currentValues[f] = v;
    }

    const sysPrompt = `Você é um farmacêutico clínico brasileiro. Sua tarefa é preencher campos de um catálogo de medicamentos com base em conhecimento farmacológico atual e (quando fornecido) o texto da bula.

REGRAS:
- Use português do Brasil.
- Seja preciso: NÃO invente interações, contraindicações ou ajustes que não tenha alta confiança.
- Se não souber um campo com confiança razoável, retorne null para ele.
- Respeite o tipo declarado no schema.
- Para protocolos de tratamento, use CIDs válidos (formato Letra+Número).
- NÃO sobrescreva valores existentes a menos que sejam claramente incorretos.
- Quando houver TEXTO DA BULA, priorize o que está escrito nele e não complete com conhecimento externo; o que a bula não diz fica null.
- Em "clinical.source_excerpts", copie trechos literais da bula (nunca parafraseie nem invente).
- Responda APENAS um JSON válido com a chave "suggestions" (mapa fieldPath → valor) e "suggested_references" (array de { citation, source, url, year, fields_covered }).`;

    const userPrompt = `MEDICAMENTO: ${displayName}
PRINCÍPIO ATIVO: ${substance || '?'}
CONCENTRAÇÃO: ${concentration || '?'}
FORMA: ${form || '?'}

CAMPOS A PREENCHER:
${schemaLines}

VALORES ATUAIS (não sobrescrever sem motivo):
${JSON.stringify(currentValues, null, 2)}
${bulaText ? `\nTEXTO DA BULA (até ${BULA_TEXT_LIMIT / 1000}k chars):\n${String(bulaText).slice(0, BULA_TEXT_LIMIT)}` : ''}

Responda em JSON:
{
  "suggestions": { "<fieldPath>": <valor>, ... },
  "suggested_references": [{ "citation": "...", "source": "...", "url": null, "year": 2024, "fields_covered": ["<fieldPath>"] }]
}`;

    return { sysPrompt, userPrompt };
}

// ─────────────────────────────────────────────────────────────────────────────
// Chamada Gemini
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// Chamada Anthropic (Claude)
// ─────────────────────────────────────────────────────────────────────────────
async function callAnthropic({ sysPrompt, userPrompt, model }) {
    let Anthropic;
    try {
        Anthropic = require('@anthropic-ai/sdk');
    } catch (err) {
        throw new Error('@anthropic-ai/sdk não instalado. Rode `npm install` em functions/.');
    }
    const apiKey = getAnthropicKey();
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY não configurada (defina em Firebase Console → Functions → Environment variables).');

    const client = new Anthropic({ apiKey });
    const result = await client.messages.create({
        model: model || 'claude-haiku-4-5-20251001',
        max_tokens: 16384,   // bula completa gera muitos campos
        temperature: 0.2,
        system: sysPrompt,
        messages: [{ role: 'user', content: userPrompt }],
    });

    const text = (result.content?.[0]?.text || '').trim();
    // Remove fences se vier ```json
    const cleaned = text.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch (err) {
        throw new Error(`Resposta Anthropic não-JSON: ${text.slice(0, 200)}`);
    }

    return {
        suggestions:           parsed.suggestions || {},
        suggested_references:  Array.isArray(parsed.suggested_references) ? parsed.suggested_references : [],
        tokens_in:             result.usage?.input_tokens  || 0,
        tokens_out:            result.usage?.output_tokens || 0,
    };
}

async function callGemini({ sysPrompt, userPrompt, model }) {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(getGeminiKey());
    const m = genAI.getGenerativeModel(
        {
            model: model || 'gemini-3.1-flash-lite-preview',
            systemInstruction: sysPrompt,
            generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 16384,   // bula completa gera muitos campos
                responseMimeType: 'application/json',
            },
        },
        { timeout: 90000 }   // 90s — evita hang caso o modelo demore
    );

    const result = await m.generateContent(userPrompt);
    const response = result.response;
    const text = response.text();
    const usage = response.usageMetadata || {};

    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch (err) {
        throw new Error(`Resposta IA não-JSON: ${text.slice(0, 200)}`);
    }

    return {
        suggestions:           parsed.suggestions || {},
        suggested_references:  Array.isArray(parsed.suggested_references) ? parsed.suggested_references : [],
        tokens_in:             usage.promptTokenCount || 0,
        tokens_out:            usage.candidatesTokenCount || 0,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Callable principal
// ─────────────────────────────────────────────────────────────────────────────
const enrichMedicationProfile = onCall(
    {
        region:         'southamerica-east1',
        cors:           ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 300,
        memory:         '512MiB',
        secrets:        [anthropicKey, resendKey, geminiKey],
    },
    async (request) => {
        if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem invocar enriquecimento IA.');
        }

        const { target, id, fields, provider, bulaText } = request.data || {};
        if (!target || !id || !Array.isArray(fields) || fields.length === 0) {
            throw new HttpsError('invalid-argument', 'target, id e fields[] são obrigatórios.');
        }
        // Valida fields contra o schema (rejeita desconhecidos)
        const unknownFields = fields.filter(f => !FIELD_SCHEMA[f]);
        if (unknownFields.length > 0) {
            throw new HttpsError('invalid-argument', `Campos desconhecidos: ${unknownFields.join(', ')}`);
        }

        const settings = await getAiSettings(db);
        const resolvedProvider = resolveProvider(provider, fields, settings);
        const providerCfg = settings.providers?.[resolvedProvider];
        if (!providerCfg || providerCfg.enabled === false) {
            throw new HttpsError('failed-precondition', `Provedor ${resolvedProvider} não habilitado.`);
        }

        // ── Soft cap: avisa se ultrapassar threshold (não bloqueia) ─────
        const spend = await computeSpend(db, resolvedProvider);
        const dailyPct   = providerCfg.daily_cap_brl   ? (spend.daily   / providerCfg.daily_cap_brl)   * 100 : 0;
        const monthlyPct = providerCfg.monthly_cap_brl ? (spend.monthly / providerCfg.monthly_cap_brl) * 100 : 0;
        const exceedsAlertThreshold =
            dailyPct   >= (settings.alert_at_percent || 80) ||
            monthlyPct >= (settings.alert_at_percent || 80);
        if (exceedsAlertThreshold) {
            // fire-and-forget — não bloqueia a resposta da IA
            sendAiCapAlert(db, settings, resolvedProvider, spend, providerCfg).catch(() => {});
        }

        // ── Carrega contexto do alvo ────────────────────────────────────
        const ctx = await loadTargetContext(db, target, id);

        // ── Constrói prompt e chama provedor ───────────────────────────
        const { sysPrompt, userPrompt } = buildPrompt({ target, ctx, fields, bulaText });

        let aiResult;
        try {
            if (resolvedProvider === 'gemini') {
                aiResult = await callGemini({ sysPrompt, userPrompt, model: providerCfg.model });
            } else if (resolvedProvider === 'anthropic') {
                aiResult = await callAnthropic({ sysPrompt, userPrompt, model: providerCfg.model });
            } else {
                throw new HttpsError('unimplemented', `Provedor ${resolvedProvider} desconhecido.`);
            }
        } catch (err) {
            await logUsage(db, {
                med_id:      target === 'profile' ? id : null,
                group_id:    target === 'group'   ? id : null,
                provider:    resolvedProvider,
                model:       providerCfg.model,
                user_uid:    request.auth.uid,
                tokens_in:   0,
                tokens_out:  0,
                cost_brl_estimated: 0,
                task_type:   'enrich_field',
                fields_count: fields.length,
                status:      'error',
                error_message: err.message?.slice(0, 500) || 'erro desconhecido',
            });
            if (err instanceof HttpsError) throw err;
            throw new HttpsError('internal', err.message || 'Erro na IA.');
        }

        const cost = calcCost(providerCfg, aiResult.tokens_in, aiResult.tokens_out);

        await logUsage(db, {
            med_id:      target === 'profile' ? id : null,
            group_id:    target === 'group'   ? id : null,
            provider:    resolvedProvider,
            model:       providerCfg.model,
            user_uid:    request.auth.uid,
            tokens_in:   aiResult.tokens_in,
            tokens_out:  aiResult.tokens_out,
            cost_brl_estimated: cost,
            task_type:   'enrich_field',
            fields_count: fields.length,
            status:      'success',
        });

        return {
            suggestions:           aiResult.suggestions,
            suggested_references:  aiResult.suggested_references,
            cost_brl:              cost,
            tokens_in:             aiResult.tokens_in,
            tokens_out:            aiResult.tokens_out,
            provider_used:         resolvedProvider,
            model_used:            providerCfg.model,
            spend_today_brl:       spend.daily + cost,
            spend_month_brl:       spend.monthly + cost,
            alert_triggered:       exceedsAlertThreshold,
        };
    }
);

// ─────────────────────────────────────────────────────────────────────────────
// enrichBatch — lote escalonado (callable assíncrona)
// ─────────────────────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function processOneTarget(db, t, provider, settings) {
    const providerCfg = settings.providers?.[provider];
    const ctx = await loadTargetContext(db, t.target, t.id);
    const { sysPrompt, userPrompt } = buildPrompt({ target: t.target, ctx, fields: t.fields });
    const aiResult = provider === 'anthropic'
        ? await callAnthropic({ sysPrompt, userPrompt, model: providerCfg.model })
        : await callGemini({ sysPrompt, userPrompt, model: providerCfg.model });
    const cost = calcCost(providerCfg, aiResult.tokens_in, aiResult.tokens_out);

    // Grava em pending_ai_review.{fieldPath} para revisão posterior
    const collName = t.target === 'group' ? 'substance_groups' : 'medication_profiles';
    const docRef = db.collection(collName).doc(t.id);
    const pending = {};
    for (const [fieldPath, value] of Object.entries(aiResult.suggestions || {})) {
        pending[fieldPath] = {
            value,
            suggested_at: FieldValue.serverTimestamp(),
            provider,
            model: providerCfg.model,
            cost_brl: cost,
        };
    }
    // Atualiza pending + count em uma transação (evita drift quando o
    // mesmo path é re-sugerido em runs subsequentes).
    await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const existing = (snap.exists && snap.data().pending_ai_review) || {};
        const merged = { ...existing, ...pending };
        tx.set(docRef, {
            pending_ai_review: merged,
            pending_ai_review_count: Object.keys(merged).length,
            updated_at: FieldValue.serverTimestamp(),
        }, { merge: true });
    });

    await logUsage(db, {
        med_id:       t.target === 'profile' ? t.id : null,
        group_id:     t.target === 'group'   ? t.id : null,
        provider,
        model:        providerCfg.model,
        tokens_in:    aiResult.tokens_in,
        tokens_out:   aiResult.tokens_out,
        cost_brl_estimated: cost,
        task_type:    'enrich_batch',
        fields_count: t.fields.length,
        status:       'success',
    });
    return { cost, fields: t.fields.length };
}

const enrichBatch = onCall(
    {
        region:         'southamerica-east1',
        cors:           ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 540,
        memory:         '1GiB',
        secrets:        [anthropicKey, geminiKey],
    },
    async (request) => {
        if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins.');
        }

        const { targets = [], stages = {}, provider = 'auto', runId: clientRunId } = request.data || {};
        if (!Array.isArray(targets) || targets.length === 0) {
            throw new HttpsError('invalid-argument', 'targets[] obrigatório.');
        }
        const batchSize  = Math.max(1, Math.min(50, Number(stages.batch_size)  || 5));
        const delayMs    = Math.max(0, Math.min(120000, (Number(stages.delay_seconds) || 30) * 1000));
        const maxPara    = Math.max(1, Math.min(10, Number(stages.max_parallel) || 3));

        const settings = await getAiSettings(db);
        const allFields = [...new Set(targets.flatMap(t => t.fields || []))];
        const resolvedProvider = resolveProvider(provider, allFields, settings);
        const providerCfg = settings.providers?.[resolvedProvider];
        if (!providerCfg || providerCfg.enabled === false) {
            throw new HttpsError('failed-precondition', `Provedor ${resolvedProvider} não habilitado.`);
        }

        const runId = clientRunId || `enrich_batch_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);
        await runRef.set({
            type:         'enrich_batch',
            status:       'running',
            total:        targets.length,
            processed:    0,
            errors:       0,
            provider:     resolvedProvider,
            stages:       { batch_size: batchSize, delay_seconds: delayMs / 1000, max_parallel: maxPara },
            started_at:   FieldValue.serverTimestamp(),
        }, { merge: true });

        let processed = 0;
        let errors = 0;
        let totalCost = 0;

        for (let i = 0; i < targets.length; i += batchSize) {
            // checa cancel
            const runState = await runRef.get();
            if (runState.exists && runState.data().cancel_requested === true) {
                await runRef.update({ status: 'cancelled', completed_at: FieldValue.serverTimestamp() });
                return { runId, processed, errors, total: targets.length, cancelled: true };
            }

            const stage = targets.slice(i, i + batchSize);
            // Processa em paralelo dentro da etapa, respeitando maxPara
            for (let j = 0; j < stage.length; j += maxPara) {
                const slice = stage.slice(j, j + maxPara);
                const results = await Promise.allSettled(
                    slice.map(t => processOneTarget(db, t, resolvedProvider, settings))
                );
                for (const r of results) {
                    if (r.status === 'fulfilled') {
                        processed++;
                        totalCost += r.value.cost;
                    } else {
                        errors++;
                        logger.warn('[enrichBatch] erro item:', r.reason?.message);
                    }
                }
                await runRef.update({ processed, errors, total_cost_brl: Number(totalCost.toFixed(4)) });
            }

            // delay entre etapas (não no último loop)
            if (i + batchSize < targets.length && delayMs > 0) {
                await sleep(delayMs);
            }
        }

        await runRef.update({
            status:     'completed',
            processed,
            errors,
            total_cost_brl: Number(totalCost.toFixed(4)),
            completed_at: FieldValue.serverTimestamp(),
        });
        return { runId, processed, errors, total: targets.length, total_cost_brl: Number(totalCost.toFixed(4)) };
    }
);

// ─────────────────────────────────────────────────────────────────────────────
// saveAiSuggestions — promove sugestões aprovadas para campos definitivos
// ─────────────────────────────────────────────────────────────────────────────
const saveAiSuggestions = onCall(
    {
        region:         'southamerica-east1',
        cors:           ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 60,
    },
    async (request) => {
        if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins.');
        }

        const { target, id, suggestions = {}, reject_paths = [], references_to_add = [], source = 'manual_ai' } = request.data || {};
        if (!target || !id) throw new HttpsError('invalid-argument', 'target e id obrigatórios.');
        const collName = target === 'group' ? 'substance_groups' : 'medication_profiles';
        const docRef = db.collection(collName).doc(id);

        // Constrói patch dot-path → valor
        const patch = {};
        const fieldsChanged = [];
        // Aceitas: persiste valor + limpa pending
        for (const [path, value] of Object.entries(suggestions)) {
            patch[path] = value;
            fieldsChanged.push(path);
            patch[`pending_ai_review.${path}`] = FieldValue.delete();
        }
        // Rejeitadas: só apaga pending, sem tocar no campo
        for (const path of (Array.isArray(reject_paths) ? reject_paths : [])) {
            patch[`pending_ai_review.${path}`] = FieldValue.delete();
        }
        if (Array.isArray(references_to_add) && references_to_add.length > 0) {
            patch.references = FieldValue.arrayUnion(...references_to_add.map(r => ({
                id: r.id || `ref_${Date.now()}`,
                citation: r.citation || '',
                source:   r.source || 'Outro',
                url:      r.url || null,
                year:     r.year || null,
                fields_covered: Array.isArray(r.fields_covered) ? r.fields_covered : [],
                created_at: new Date(),
            })));
        }
        patch.updated_at = FieldValue.serverTimestamp();
        if (fieldsChanged.length > 0) {
            patch.edit_history = FieldValue.arrayUnion({
                user_uid: request.auth.uid,
                user_name: request.auth.token?.email || 'super_admin',
                at: new Date(),
                fields: fieldsChanged,
                note: `[${source}]`,
            });
        }

        // Atualiza pending_ai_review_count em transação para refletir o
        // estado pós-operação (paths aceitos + rejeitados deixam de pendentes)
        await db.runTransaction(async (tx) => {
            const snap = await tx.get(docRef);
            const existing = (snap.exists && snap.data().pending_ai_review) || {};
            const clearedPaths = new Set([...fieldsChanged, ...(Array.isArray(reject_paths) ? reject_paths : [])]);
            const remaining = Object.keys(existing).filter(k => !clearedPaths.has(k)).length;
            tx.update(docRef, { ...patch, pending_ai_review_count: remaining });
        });
        return { success: true, target, id, fieldsChanged, rejected: reject_paths || [] };
    }
);

module.exports = {
    enrichMedicationProfile,
    enrichBatch,
    saveAiSuggestions,
    FIELD_SCHEMA,
    geminiKey,
    anthropicKey,
    ALLOWED_CORS_ORIGINS,
    DEFAULT_AI_SETTINGS,
    // utilitários reutilizados em enrichBatch:
    getAiSettings,
    computeSpend,
    logUsage,
    calcCost,
    resolveProvider,
    loadTargetContext,
    buildPrompt,
    callGemini,
    callAnthropic,
    sendAiCapAlert,
};
