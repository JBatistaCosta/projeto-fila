// functions/medicationProfiles.js
// Camada de enriquecimento clínico sobre o catálogo CMED.
//
// Coleções:
//   - medication_profiles/{medId}    → espelho CMED + product_specific
//   - substance_groups/{groupId}     → clínico compartilhado (princípio + dose + forma)
//   - ai_usage_logs/{logId}          → auditoria de chamadas IA
//
// Estratégia de sync (espelho com override):
//   - Campos cmed.* SÃO sobrescritos pelo CMED (são a fonte de verdade regulatória)
//   - Campos product_specific.* e substance_groups.clinical/treatment_protocols
//     NUNCA são tocados pelo sync (preservados via merge:true em paths específicos)

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const logger = require("firebase-functions/logger");
const { stripBrandNoise, applyBrandWords } = require("./brandNames.js");
const { ativosDoNome } = require("./ativos.js");
const { calcularApresentacao } = require("./solucoes.js");
const { calcularSaisFarmaco } = require("./saisFarmacos.js");
const { coletarFichas, semearCatalogo } = require("./catalogoAtivos.js");

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de normalização
// ─────────────────────────────────────────────────────────────────────────────

/** Remove acentos, lowercase, mantém só [a-z0-9]. */
function normalizeKey(s) {
    if (!s) return '';
    return String(s)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

/**
 * Gera o groupId determinístico a partir dos campos do CMED.
 * Para associações fixas (>1 substância), concatena nomes ordenados.
 *
 * Ex.: { name: "Paracetamol", concentration: "500mg", form: "comprimido" }
 *      → "paracetamol__500mg__comprimido"
 *      { name: "Sulfametoxazol + Trimetoprima", concentration: "400+80mg", form: "comprimido" }
 *      → "sulfametoxazol_trimetoprima__400_80mg__comprimido"
 */
function buildGroupId(cmedDoc) {
    // substância: prioriza substances_detailed[].name; fallback para name (DCB)
    let substancePart = '';
    const subs = Array.isArray(cmedDoc.substances_detailed) ? cmedDoc.substances_detailed : null;
    if (subs && subs.length > 0) {
        substancePart = subs
            .map(s => normalizeKey(s.name || s.dcb || ''))
            .filter(Boolean)
            .sort()
            .join('_');
    } else {
        substancePart = normalizeKey(cmedDoc.name || '');
    }

    // Concentração: remove espaços antes de normalizar para que "500 mg" == "500mg"
    const concRaw = String(cmedDoc.concentration || '').replace(/\s+/g, '');
    const concPart = normalizeKey(concRaw);
    const formPart = normalizeKey(cmedDoc.form || '');

    if (!substancePart || !formPart) return null; // sem dado mínimo, sem grupo
    return `${substancePart}__${concPart || 'sem_concentracao'}__${formPart}`;
}

/** Converte "0.5mg/mL" → "0,5mg/mL" (decimal PT-BR). */
function toPtBrDecimal(s) {
    if (s == null) return s;
    return String(s).replace(/(\d)\.(\d)/g, '$1,$2');
}

function buildGroupDisplayName(cmedDoc) {
    const subs = Array.isArray(cmedDoc.substances_detailed) ? cmedDoc.substances_detailed : null;
    let subStr = '';
    if (subs && subs.length > 0) {
        subStr = subs.map(s => s.name || s.dcb || '').filter(Boolean).join(' + ');
    } else {
        subStr = cmedDoc.name || '';
    }
    const conc = toPtBrDecimal(cmedDoc.concentration || '');
    const form = cmedDoc.form || '';
    return [subStr, conc, form].filter(Boolean).join(' ');
}

/**
 * Constrói o sub-documento `cmed` que será espelhado no medication_profile.
 * Campos selecionados — apenas o que é regulatório/farmacêutico imutável pela edição clínica.
 */
function buildCmedMirror(cmedDoc, sourceVersionId, sourceVersionNumber) {
    return {
        name:               cmedDoc.name ?? null,
        trade_name:         cmedDoc.trade_name ?? null,
        manufacturer:       cmedDoc.default_manufacturer ?? cmedDoc.manufacturer ?? null,
        registro_anvisa:    cmedDoc.registro_anvisa ?? null,
        ean_list:           Array.isArray(cmedDoc.ean_list) ? cmedDoc.ean_list : [],
        form:               cmedDoc.form ?? null,
        concentration:      cmedDoc.concentration ?? null,
        presentation:       cmedDoc.presentation ?? null,
        atc_code:           cmedDoc.atc_code ?? null,
        therapeutic_class:  cmedDoc.therapeutic_class ?? null,
        control_type:       cmedDoc.control_type ?? null,
        is_high_alert:      cmedDoc.is_high_alert === true,
        hospital_only:      cmedDoc.hospital_only === true,
        product_type:          cmedDoc.product_type ?? null,
        base_cost:          cmedDoc.base_cost ?? null,
        govt_max_price:     cmedDoc.govt_max_price ?? null,
        substances_detailed: cmedDoc.substances_detailed ?? null,
        parsed:                cmedDoc.parsed ?? null,
        packaging_acronyms:    cmedDoc.packaging_acronyms ?? null,
        packaging_expanded:    cmedDoc.packaging_expanded ?? null,
        // Espelhados para suportar busca por tokens no Catálogo Enriquecido (array-contains)
        name_lower:            cmedDoc.name_lower ?? (cmedDoc.name || '').toLowerCase(),
        trade_name_lower:      cmedDoc.trade_name_lower ?? (cmedDoc.trade_name || '').toLowerCase(),
        search_terms:          Array.isArray(cmedDoc.search_terms) ? cmedDoc.search_terms : [],
        source_version_id:     sourceVersionId,
        source_version_number: sourceVersionNumber ?? null,
        last_synced_at:        FieldValue.serverTimestamp(),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Catálogo RegexMed (medication_profiles) dependente do CMED
//
// O CMED (catalog_versions) é a fonte oficial e fica como veio da planilha. O perfil é o catálogo do
// sistema: cada perfil aponta para um código CMED (med_id = registro CMED), mas tem identidade própria
// em `regexmed`:
//   regexmed.name / trade_name  → o nome que o sistema usa. Gravado na criação e NUNCA sobrescrito pelo sync;
//   regexmed.status             → 'active' | 'inactive' (inativo = saiu da planilha mais nova; nunca é apagado);
//   regexmed.name_review        → nome novo que a CMED passou a usar, para revisão humana;
//   regexmed.name_review_dismissed → nome da CMED que a pessoa já decidiu ignorar (mantendo o do sistema);
//   regexmed.first_seen_version → primeira versão CMED em que o item apareceu;
//   regexmed.ativos             → lista de ativos por componente (nome, sal, eletrólito...), derivada do nome do sistema por
//                                 functions/ativos.js. Só grava quando a regra tem confiança em ATIVOS_CONFIANCA_GRAVADA;
//                                 `ativos_origem: 'manual'` nunca é sobrescrito pelo sync.
// Os campos `cmed.*` seguem sendo sobrescritos pelo CMED (fonte regulatória).
// ─────────────────────────────────────────────────────────────────────────────

/** Campos do espelho `cmed` que a CMED atualiza e que contam como "alterado" quando mudam. */
const MIRROR_CHANGE_KEYS = [
    'form', 'concentration', 'presentation', 'control_type', 'product_type',
    'base_cost', 'govt_max_price', 'manufacturer', 'ean_list', 'therapeutic_class',
];

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Palavras que aparecem sem acento nos nomes (acento correto = grafia da DCB/dicionário). Só vale para a palavra inteira.
// Fora desta lista: nomes de planta e lugar (Cassia, Lábrea, Índia, Zoster...) e "hidroxiureia", que não levam acento.
const ACENTOS = {
    sodio: 'sódio', sodico: 'sódico', sodica: 'sódica', dissodico: 'dissódico', dissodica: 'dissódica',
    acido: 'ácido', calcio: 'cálcio', calcico: 'cálcico', calcica: 'cálcica',
    potassio: 'potássio', potassico: 'potássico', potassica: 'potássica',
    magnesio: 'magnésio', magnesico: 'magnésico', magnesica: 'magnésica',
    polissacarideo: 'polissacarídeo', cafeina: 'cafeína', agua: 'água', meropenem: 'meropeném', imipenem: 'imipeném',
    solucao: 'solução', 'solucão': 'solução', codeina: 'codeína', hidroxido: 'hidróxido', lidocaina: 'lidocaína',
    virus: 'vírus', acetilcisteina: 'acetilcisteína', acetilsalicilico: 'acetilsalicílico', zincica: 'zíncica',
    oxido: 'óxido', toxoide: 'toxóide', dietilamonio: 'dietilamônio', carbocisteina: 'carbocisteína',
    zoledronico: 'zoledrônico', citrico: 'cítrico', ferrica: 'férrica', ipratropio: 'ipratrópio',
    tretinoina: 'tretinoína', salicilico: 'salicílico', fenitoina: 'fenitoína', peroxido: 'peróxido',
    fisiologica: 'fisiológica', benzoila: 'benzoíla', rocuronio: 'rocurônio', mefenamico: 'mefenâmico',
    procaina: 'procaína', rubeola: 'rubéola', nitrofurantoina: 'nitrofurantoína', tetano: 'tétano',
    sevelamer: 'sevelâmer', antibotulinico: 'antibotulínico', pilulas: 'pílulas', sintetica: 'sintética',
};

/** Devolve a palavra com acento, mantendo a maiúscula do original (SODIO → SÓDIO, Sodio → Sódio). */
function fixAccents(text) {
    return text.replace(/\p{L}+/gu, (w) => {
        const fixed = ACENTOS[w.toLowerCase()];
        if (!fixed) return w;
        if (w === w.toUpperCase() && w.length > 1) return fixed.toUpperCase();
        return w[0] === w[0].toUpperCase() ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
    });
}

/**
 * Nome do sistema a partir do nome da CMED ou de um nome já gravado:
 *  - fórmula "A;b;C" vira "A – B – C" (substâncias separadas por " – ");
 *  - cada substância começa com maiúscula (antes: "Losartana Potássica – hidroclorotiazida");
 *  - palavras da lista ACENTOS recebem o acento ("Cloreto de Sodio" → "Cloreto de Sódio").
 * Idempotente: rodar de novo sobre o resultado não muda nada.
 */
function presentableName(name) {
    if (typeof name !== 'string') return name ?? null;
    const parts = name.split(/\s*;\s*|\s+–\s+/).map(p => p.trim()).filter(Boolean);
    if (!parts.length) return name;
    return parts
        .map(p => fixAccents(p))
        .map(p => p[0].toUpperCase() + p.slice(1))
        .join(' – ');
}

/**
 * Marca do sistema (regexmed.trade_name). Além do que presentableName faz:
 *  - tira ® ™ e o texto de portaria entre parênteses ("Latuda®" → "Latuda");
 *  - marca que é associação com "+" colado ("Losartana+hidroclorotiazida") vira "Losartana + Hidroclorotiazida";
 *  - siglas e grafias de marca das tabelas de brandNames.js ("Alenthus Xr" → "Alenthus XR", "Novorapid" → "NovoRapid").
 * Idempotente.
 */
function presentableTradeName(name) {
    if (typeof name !== 'string') return name ?? null;
    let t = stripBrandNoise(name);
    if (!t) return name;
    const combo = t.split(/\s*\+\s*/).map(p => p.trim());
    if (combo.length >= 2 && combo.every(p => p.length >= 3)) {
        t = combo.map(p => fixAccents(p)).map(p => p[0].toUpperCase() + p.slice(1)).join(' + ');
    }
    return applyBrandWords(presentableName(t));
}

/** Chave para comparar nomes: ignora maiúscula, acento, separador (; + –) e a ordem das substâncias. */
function nameKey(name) {
    return stripBrandNoise(String(name ?? ''))
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .split(/\s*;\s*|\s+[–-]\s+|\s*\+\s*/)
        .map(p => p.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .sort()
        .join('|');
}

/** Confianças da regra de ativos que o Sync grava sozinho; as demais esperam revisão. */
const ATIVOS_CONFIANCA_GRAVADA = ['alta', 'media'];

/** Lista de ativos a gravar (sem campos undefined, que o Firestore recusa) ou null se a regra não tem certeza. */
function planAtivos(systemName) {
    const r = ativosDoNome(systemName);
    if (!ATIVOS_CONFIANCA_GRAVADA.includes(r.confianca) || !r.ativos.length) return null;
    const ativos = r.ativos.map(a => {
        const o = { nome: a.nome, sal: a.sal ?? null, forma_salina: a.forma_salina, hidratacao: a.hidratacao ?? null, tipo: a.tipo };
        if (a.ion !== undefined) { o.ion = a.ion; o.valencia = a.valencia; o.massa_molar = a.massa_molar ?? null; }
        if (a.ions) o.ions = a.ions;
        return o;
    });
    return { ativos, confianca: r.confianca };
}

/** Preenche em `regexmed` o que mudou nos ativos; decisões manuais ficam intactas. */
function applyAtivosPlan(regexmed, had, systemName) {
    if (had.ativos_origem === 'manual') return;
    const plan = planAtivos(systemName);
    if (plan) {
        if (JSON.stringify(plan.ativos) !== JSON.stringify(had.ativos) || had.ativos_origem !== 'regra') {
            regexmed.ativos = plan.ativos;
            regexmed.ativos_confianca = plan.confianca;
            regexmed.ativos_origem = 'regra';
        }
    } else if (had.ativos !== undefined) {
        // o nome mudou e a regra deixou de ter certeza: tira o que a própria regra tinha gravado
        regexmed.ativos = FieldValue.delete();
        regexmed.ativos_confianca = FieldValue.delete();
        regexmed.ativos_origem = FieldValue.delete();
    }
}

/** Calorias, osmolaridade e mEq por litro (regexmed.calculo): só quando os dados da CMED são seguros (ver solucoes.js). */
function applyCalculoPlan(regexmed, had, cmedDoc) {
    const calc = calcularApresentacao(cmedDoc);
    if (calc) {
        if (JSON.stringify(calc) !== JSON.stringify(had.calculo)) regexmed.calculo = calc;
    } else if (had.calculo !== undefined) {
        regexmed.calculo = FieldValue.delete();
    }
}

/** Na⁺/K⁺ do sal de fármacos injetáveis (regexmed.sais_ions): só quando a dose da apresentação é segura (ver saisFarmacos.js). */
function applySaisPlan(regexmed, had, cmedDoc) {
    const sais = calcularSaisFarmaco(cmedDoc);
    if (sais) {
        if (JSON.stringify(sais) !== JSON.stringify(had.sais_ions)) regexmed.sais_ions = sais;
    } else if (had.sais_ions !== undefined) {
        regexmed.sais_ions = FieldValue.delete();
    }
}

/**
 * Decide o que gravar no perfil de um item do CMED. Pura (não lê nem grava nada).
 *
 * @param {object} cmedDoc   documento do item na versão CMED
 * @param {object|null} existing  perfil já existente (data()) ou null
 * @param {string} versionId
 * @returns {{kind:'added'|'changed'|'unchanged'|'reactivated', regexmed:object, nameReview:boolean}}
 */
function planProfileRegexmed(cmedDoc, existing, versionId) {
    const regexmed = { status: 'active', inactivated_at: null, inactivated_in_version: null };

    if (!existing) {
        regexmed.name = presentableName(cmedDoc.name);
        regexmed.trade_name = presentableTradeName(cmedDoc.trade_name);
        regexmed.first_seen_version = versionId;
        applyAtivosPlan(regexmed, {}, regexmed.name);
        applyCalculoPlan(regexmed, {}, cmedDoc);
        applySaisPlan(regexmed, {}, cmedDoc);
        return { kind: 'added', regexmed, nameReview: false };
    }

    const had = existing.regexmed || {};
    const old = existing.cmed || {};

    // Perfis anteriores a esta regra: o nome que o sistema já mostrava (espelho atual) vira o nome do sistema.
    // Se o nome gravado ainda tem ";", só o separador muda para " – " (as substâncias e a ordem ficam).
    const systemName = had.name === undefined ? presentableName(old.name ?? cmedDoc.name) : presentableName(had.name);
    const systemTrade = had.trade_name === undefined ? presentableTradeName(old.trade_name ?? cmedDoc.trade_name) : presentableTradeName(had.trade_name);
    if (had.name === undefined || systemName !== had.name) regexmed.name = systemName;
    if (had.trade_name === undefined || systemTrade !== had.trade_name) regexmed.trade_name = systemTrade;
    if (had.first_seen_version === undefined) regexmed.first_seen_version = old.source_version_id ?? versionId;
    applyAtivosPlan(regexmed, had, regexmed.name ?? systemName);
    applyCalculoPlan(regexmed, had, cmedDoc);
    applySaisPlan(regexmed, had, cmedDoc);

    // A CMED passou a usar outro nome? Fica para revisão; o nome do sistema não muda.
    // Só mudança de maiúscula, acento, separador ou ordem das substâncias não conta.
    // Se a pessoa já decidiu manter o nome do sistema para este nome da CMED (name_review_dismissed), não volta a marcar.
    const dismissed = had.name_review_dismissed || null;
    const alreadyDismissed = !!dismissed
        && nameKey(dismissed.cmed_name) === nameKey(cmedDoc.name)
        && nameKey(dismissed.cmed_trade_name) === nameKey(cmedDoc.trade_name);
    const nameReview = !alreadyDismissed
        && (nameKey(cmedDoc.name) !== nameKey(systemName) || nameKey(cmedDoc.trade_name) !== nameKey(systemTrade));
    if (nameReview) {
        regexmed.name_review = { cmed_name: cmedDoc.name ?? null, cmed_trade_name: cmedDoc.trade_name ?? null, seen_in_version: versionId };
    } else if (had.name_review !== undefined) {
        regexmed.name_review = FieldValue.delete();
    }

    const incoming = buildCmedMirror(cmedDoc, versionId, null);
    const changed = MIRROR_CHANGE_KEYS.some(k => !sameValue(old[k], incoming[k]));
    const kind = had.status === 'inactive' ? 'reactivated' : changed ? 'changed' : 'unchanged';
    return { kind, regexmed, nameReview };
}

/** Planilha com menos que esta fração do que já existe não inativa ninguém (planilha cortada ou errada). */
const INACTIVATE_MAX_FRACTION = 0.2;

/**
 * Marca como inativos os perfis cujo espelho veio de outra versão (o item saiu da planilha mais nova).
 * Só roda se `versionId` for a versão CMED mais nova, para um sync manual de versão antiga não inativar nada.
 */
async function inactivateStaleProfiles(db, versionId, processed) {
    const top = await db.collection('catalog_versions').orderBy('version', 'desc').limit(1).get();
    if (top.empty || top.docs[0].id !== versionId) return { inactivated: 0, skipped: 'versão não é a mais nova' };

    const stale = [];
    let last = null;
    for (;;) {
        let q = db.collection('medication_profiles')
            .where('cmed.source_version_id', '!=', versionId)
            .orderBy('cmed.source_version_id')
            .select('regexmed.status')
            .limit(2000);
        if (last) q = q.startAfter(last);
        const snap = await q.get();
        if (snap.empty) break;
        for (const d of snap.docs) if (d.get('regexmed.status') !== 'inactive') stale.push(d.ref);
        last = snap.docs[snap.docs.length - 1];
        if (snap.size < 2000) break;
    }
    if (stale.length === 0) return { inactivated: 0, skipped: null };
    if (stale.length > INACTIVATE_MAX_FRACTION * (processed + stale.length)) {
        return { inactivated: 0, skipped: `a planilha cobre só ${processed} itens e ${stale.length} sairiam; ninguém foi inativado` };
    }
    for (let i = 0; i < stale.length; i += 400) {
        const batch = db.batch();
        for (const ref of stale.slice(i, i + 400)) {
            batch.update(ref, {
                'regexmed.status': 'inactive',
                'regexmed.inactivated_at': FieldValue.serverTimestamp(),
                'regexmed.inactivated_in_version': versionId,
            });
        }
        await batch.commit();
    }
    return { inactivated: stale.length, skipped: null };
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolução da versão ativa
// ─────────────────────────────────────────────────────────────────────────────

async function resolveActiveVersion(db) {
    const cfgSnap = await db.collection('system_config').doc('active_catalog_version').get();
    if (!cfgSnap.exists) {
        throw new HttpsError('failed-precondition', 'system_config/active_catalog_version não encontrado.');
    }
    const cfg = cfgSnap.data();
    const versionId = cfg.version_id;
    if (!versionId) {
        throw new HttpsError('failed-precondition', 'active_catalog_version sem version_id.');
    }
    return { versionId, versionNumber: cfg.version_number ?? null };
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync principal — invocável por callable OU pela trigger onCmedFileUpload
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sincroniza catalog_versions/{versionId}/medications → medication_profiles + substance_groups.
 *
 * Idempotente: re-rodar não duplica grupos nem perde campos enriquecidos.
 *
 * @param {object} opts
 * @param {string} [opts.versionId]   se omitido, usa active_catalog_version
 * @param {string} [opts.runId]       id do etl_runs; gerado se omitido
 * @param {string} [opts.triggeredBy] uid ou 'auto:onCmedFileUpload'
 * @returns {Promise<{runId, versionId, processed, groups, errors}>}
 */
async function runSync({ versionId, runId, triggeredBy } = {}) {
    const db = getFirestore();
    let resolvedVersionNumber = null;

    if (!versionId) {
        const v = await resolveActiveVersion(db);
        versionId = v.versionId;
        resolvedVersionNumber = v.versionNumber;
    } else {
        // tenta ler version_number da própria versão para registrar no profile
        // Verifica se a versão é do tipo 'gov' — se for, pula o sync completamente
        const vSnap = await db.collection('catalog_versions').doc(versionId).get();
        if (vSnap.exists) {
            const vData = vSnap.data();
            resolvedVersionNumber = vData.version_number ?? vData.version ?? null;
            if (vData.catalog_type === 'gov') {
                logger.info(`[ProfilesSync] Versão ${versionId} é do tipo 'gov' — sync de profiles DESABILITADO.`);
                runId = runId || `profsync_skip_gov_${Date.now()}`;
                await db.collection('etl_runs').doc(runId).set({
                    type:         'profiles_sync',
                    version_id:   versionId,
                    catalog_type: 'gov',
                    status:       'skipped',
                    skipped_reason: 'gov_catalog_isolated',
                    triggered_by: triggeredBy || null,
                    processed:    0,
                    started_at:   FieldValue.serverTimestamp(),
                    completed_at: FieldValue.serverTimestamp(),
                }, { merge: true });
                return { runId, versionId, skipped: 'gov_catalog', processed: 0, groups: 0, errors: 0 };
            }
        }
    }

    runId = runId || `profsync_${Date.now()}`;
    const runRef = db.collection('etl_runs').doc(runId);
    await runRef.set({
        type:         'profiles_sync',
        version_id:   versionId,
        status:       'running',
        triggered_by: triggeredBy || null,
        processed:    0,
        groups_created: 0,
        groups_seen:    0,
        errors:       0,
        started_at:   FieldValue.serverTimestamp(),
    }, { merge: true });

    const medsCol = db.collection('catalog_versions').doc(versionId).collection('medications');

    // Stream paginado para suportar 24k+ docs sem estourar memória
    const PAGE = 500;
    let lastDoc = null;
    let processed = 0;
    let errors = 0;
    const summary = { added: 0, changed: 0, unchanged: 0, reactivated: 0, inactivated: 0, name_review: 0, removal_skipped: null };
    const fichasAtivos = new Map();      // catálogo interno de ativos/associações (só cria o que falta)
    const seenGroups = new Set();        // groupIds tocados nesta corrida
    const groupCounters = new Map();     // groupId → quantos profiles desta corrida apontam pra ele

    while (true) {
        let q = medsCol.orderBy('__name__').limit(PAGE);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;

        // Verifica cancel
        const runState = await runRef.get();
        if (runState.exists && runState.data().cancel_requested === true) {
            await runRef.update({ status: 'cancelled', completed_at: FieldValue.serverTimestamp() });
            logger.info(`[ProfilesSync] Cancelado em ${processed} processados.`);
            return { runId, versionId, processed, groups: seenGroups.size, errors, cancelled: true };
        }

        const batch = db.batch();
        const groupBatch = db.batch();
        let batchOps = 0;
        let groupOps = 0;

        // Perfis que já existem para esta página (uma leitura só): servem para decidir novo/alterado/nome estável.
        const profileRefs = snap.docs.map(d => db.collection('medication_profiles').doc(d.id));
        const existingSnaps = await db.getAll(...profileRefs);
        const existingById = new Map(existingSnaps.map(x => [x.id, x.exists ? x.data() : null]));

        for (const docSnap of snap.docs) {
            try {
                const cmed = docSnap.data();
                const medId = docSnap.id;
                const groupId = buildGroupId(cmed);

                // Profile (sempre escrito; merge preserva enriquecidos)
                const profileRef = db.collection('medication_profiles').doc(medId);
                const existing = existingById.get(medId) || null;
                const plan = planProfileRegexmed(cmed, existing, versionId);
                summary[plan.kind]++;
                {
                    const manual = existing?.regexmed?.ativos_origem === 'manual';
                    const nomeSistema = plan.regexmed.name ?? existing?.regexmed?.name;
                    coletarFichas(manual ? existing.regexmed.ativos : planAtivos(nomeSistema)?.ativos, fichasAtivos);
                }
                if (plan.nameReview) summary.name_review++;
                const profilePatch = {
                    med_id: medId,
                    cmed: buildCmedMirror(cmed, versionId, resolvedVersionNumber),
                    regexmed: plan.regexmed,
                    substance_group_id: groupId,
                    updated_at: FieldValue.serverTimestamp(),
                };
                // created_at_first_seen só quando o perfil é novo (antes era regravado a cada sync)
                if (!existing || existing.created_at_first_seen === undefined) profilePatch.created_at_first_seen = FieldValue.serverTimestamp();
                batch.set(profileRef, profilePatch, { merge: true });
                batchOps++;

                if (groupId) {
                    if (!seenGroups.has(groupId)) {
                        seenGroups.add(groupId);
                        // Upsert "metadata" do grupo (sem mexer em clinical/treatment_protocols)
                        const groupRef = db.collection('substance_groups').doc(groupId);
                        const subs = Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed : [];
                        const isAssociation = subs.length > 1;
                        // substance: para associações, junta todas com " + ". Para única, usa name.
                        const substanceField = isAssociation
                            ? subs.map(s => s.name).filter(Boolean).join(' + ')
                            : (subs[0]?.name ?? cmed.name ?? null);
                        groupBatch.set(groupRef, {
                            // group_id removido: é redundante com o doc id
                            display_name: buildGroupDisplayName(cmed),
                            substance: substanceField,
                            is_association: isAssociation,
                            associated_substances: isAssociation ? subs.map(s => s.name).filter(Boolean) : [],
                            concentration: toPtBrDecimal(cmed.concentration ?? null),
                            form: cmed.form ?? null,
                            updated_at: FieldValue.serverTimestamp(),
                            // member_count será recalculado no fim
                            // enrichment_status: setado em runRecountGroups/runCleanGroups (não aqui
                            //   pra não sobrescrever 'complete'/'partial' definido pelo usuário)
                        }, { merge: true });
                        groupOps++;
                    }
                    groupCounters.set(groupId, (groupCounters.get(groupId) || 0) + 1);
                }

                processed++;
            } catch (err) {
                errors++;
                logger.warn(`[ProfilesSync] Erro em ${docSnap.id}:`, err.message);
            }
        }

        if (batchOps > 0) await batch.commit();
        if (groupOps > 0) await groupBatch.commit();

        lastDoc = snap.docs[snap.docs.length - 1];

        await runRef.update({
            processed,
            groups_seen: seenGroups.size,
            errors,
        });

        if (snap.size < PAGE) break;
    }

    // Atualiza member_count exato (acumulado nesta corrida)
    // Em chunks de 400 para respeitar batch limit
    const groupEntries = Array.from(groupCounters.entries());
    let groupsCommitted = 0;
    for (let i = 0; i < groupEntries.length; i += 400) {
        const slice = groupEntries.slice(i, i + 400);
        const batch = db.batch();
        for (const [groupId, count] of slice) {
            batch.update(
                db.collection('substance_groups').doc(groupId),
                { member_count: count }
            );
        }
        await batch.commit();
        groupsCommitted += slice.length;
    }

    // Itens que saíram da planilha mais nova ficam inativos (só se esta for a versão CMED mais nova e sem erros)
    if (errors === 0) {
        try {
            const r = await inactivateStaleProfiles(db, versionId, processed);
            summary.inactivated = r.inactivated;
            summary.removal_skipped = r.skipped;
        } catch (err) {
            summary.removal_skipped = `falhou: ${err.message}`;
            logger.warn('[ProfilesSync] Não inativei itens que saíram da planilha:', err.message);
        }
    } else {
        summary.removal_skipped = 'houve erros no sync; nada foi inativado';
    }

    // Catálogo interno de ativos: cria só as fichas que faltam; as existentes nunca são alteradas.
    if (errors === 0) {
        try {
            summary.catalogo_ativos_criados = await semearCatalogo(db, FieldValue, fichasAtivos);
        } catch (err) {
            summary.catalogo_ativos_criados = `falhou: ${err.message}`;
            logger.warn('[ProfilesSync] Catálogo de ativos não gravado:', err.message);
        }
    }

    await runRef.update({
        status:        'completed',
        processed,
        groups_seen:   seenGroups.size,
        groups_created: groupsCommitted,
        errors,
        diff_summary:  summary,
        completed_at:  FieldValue.serverTimestamp(),
    });
    // Resumo também na versão CMED, para aparecer junto dela.
    try {
        await db.collection('catalog_versions').doc(versionId).update({ diff_summary: summary });
    } catch (_) { /* versão gov ou removida: sem resumo */ }

    logger.info(`[ProfilesSync] Concluído — ${processed} profiles, ${seenGroups.size} grupos, ${errors} erros.`);
    return { runId, versionId, processed, groups: seenGroups.size, errors, diff_summary: summary };
}

// ─────────────────────────────────────────────────────────────────────────────
// Callable HTTP — invocada do Super Admin
// ─────────────────────────────────────────────────────────────────────────────

const ALLOWED_CORS_ORIGINS = [
    'https://fila-atendimento-472912.firebaseapp.com',
    'https://fila-atendimento-472912.web.app',
    /https:\/\/fila-atendimento-472912--[^.]+\.web\.app/,
    'https://sistema.regexmed.com.br',
    'https://regexmed.com.br',
    'http://localhost:5000',
    'http://localhost:3000',
];

const syncMedicationProfiles = onCall(
    {
        region:        'southamerica-east1',
        cors:          ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 540,    // até 9 min
        memory:        '1GiB',
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem sincronizar perfis.');
        }

        const { versionId, runId } = request.data || {};
        try {
            const result = await runSync({
                versionId: versionId || null,
                runId:     runId || null,
                triggeredBy: `user:${request.auth.uid}`,
            });
            return result;
        } catch (err) {
            logger.error('[syncMedicationProfiles] Falha:', err);
            if (err instanceof HttpsError) throw err;
            throw new HttpsError('internal', err.message || 'Erro desconhecido na sync.');
        }
    }
);

module.exports = {
    syncMedicationProfiles,
    runSync,           // exportado para uso interno (auto-sync após onCmedFileUpload)
    buildGroupId,
    buildCmedMirror,
    planProfileRegexmed,
    planAtivos,
    applyCalculoPlan,
    applySaisPlan,
    presentableName,
    presentableTradeName,
    nameKey,
    normalizeKey,
};
