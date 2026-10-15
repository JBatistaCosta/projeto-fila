// functions/cmedDictionaries.js
//
// Dicionários para parsing estruturado de `cmed.presentation` ANVISA/CMED.
//
// ⚠️ MANTER EM SYNC com public/src/utils/cmedDictionaries.js (mesmo conteúdo,
//    sintaxe ESM no front vs CJS aqui). Drift é caçado pela telemetria de
//    cmed_unknown_tokens.
//
// Cada categoria mapeia TOKEN_UPPER → valor exibido (string ou estrutura).
// O parser (parsePresentation) consome estes dicionários em ordem específica.
//
// Calibrado pela Fase 0 — análise de 24.664 profiles em produção
// (ver docs/presentation_corpus_notes.md).

'use strict';

// ─── Forma galênica base (form_base) ──────────────────────────────────────────
const FORM_BASE = {
    // v4 — formas que faltavam (abreviações reais da CMED, ver presentationParser.test.mjs)
    PAS:      'Pastilha',
    COMP:     'Comprimido',
    COLUT:    'Colutório',
    SHAMP:    'Xampu',
    SHAMPOO:  'Xampu',
    XAMP:     'Xampu',
    XAMPU:    'Xampu',
    GOMA:     'Goma',
    SUP:      'Supositório',
    ANEL:     'Anel',
    CREME:    'Creme',
    CR:       'Creme',
    OVL:      'Óvulo',
    FIL:      'Filme',
    IMPLANTE: 'Implante',
    ESM:      'Esmalte',
    ESMALTE:  'Esmalte',
    SAB:      'Sabonete',
    DIU:      'Dispositivo intrauterino',
    EMPL:     'Emplastro',
    STT:      'Sistema transdérmico',
    EMUL:     'Emulsão',
    ELIXIR:   'Elixir',
    TINT:     'Tintura',
    'LOÇÃO':  'Loção',
    LOCAO:    'Loção',
    'LOÇ':    'Loção',
    ESPONJA:  'Esponja',
    CUR:      'Curativo',
    LIQ:      'Líquido',
    GELEIA:   'Geleia',
    GELE:     'Geleia',
    COM:     'Comprimido',
    CP:      'Comprimido',
    COMPR:   'Comprimido',
    CAP:     'Cápsula',
    SOL:     'Solução',
    SUS:     'Suspensão',
    SUSP:    'Suspensão',
    PO:      'Pó',
    'PÓ':    'Pó',
    CREM:    'Creme',
    POM:     'Pomada',
    GEL:     'Gel',
    EMU:     'Emulsão',
    XPE:     'Xarope',
    XAR:     'Xarope',
    GRAN:    'Granulado',
    AER:     'Aerossol',
    SPR:     'Spray',
    ADES:    'Adesivo',
    DRG:     'Drágea',
    PAST:    'Pastilha',
    SUPOS:   'Supositório',
    OVUL:    'Óvulo',
    CL:      'Colírio',
    PLOC:    'Pó Liofilizado',
    // v3 — formas adicionais
    LOC:     'Loção',
    ESP:     'Espuma',
    ELX:     'Elixir',
    GOM:     'Goma',       // goma de mascar medicamentosa
    IMPL:    'Implante',
    FILM:    'Filme',      // filme orodispersível / solúvel
};

// ─── Modificadores de forma simples (form_modifiers) ──────────────────────────
const FORM_MODIFIER = {
    REV:      'Revestido',
    LIOF:     'Liofilizado',
    DIL:      'Diluível',
    DURA:     'Dura',
    MOLE:     'Mole',
    EFEV:     'Efervescente',
    EFERV:    'Efervescente',
    MAST:     'Mastigável',
    DISP:     'Dispersível',
    ORODISP:  'Orodispersível',
    FRAC:     'Fracionável',
    PREENC:   'Pré-Preenchida',
    PREENCH:  'Pré-Preenchida',
    CONC:     'Concentrada',
    AGU:      'Aguda',          // Sol Aguda (rare)
};

// ─── Modificadores compostos (multi-token) ────────────────────────────────────
// Match GREEDY: token + token. Tem prioridade sobre tokens isolados.
const FORM_MODIFIER_COMPOUND = {
    'LIB PROL':    'Liberação Prolongada',
    'LIB RETARD':  'Liberação Retardada',
    'LIB LEN':     'Liberação Lenta',
    'LIB LENTA':   'Liberação Lenta',
    'LIB CONTR':   'Liberação Controlada',
    'LIB IMED':    'Liberação Imediata',
    'LIB MOD':     'Liberação Modificada',
    'INJ DIL':     '__route_modifier',  // inj com diluição
    'INJ/DIL':     '__route_modifier',
};

// ─── Forma+via compostas (precedência alta) ──────────────────────────────────
// Match GREEDY: `Sol Or` consome dois tokens, evita capturar `Sol` + `Or`
// como tokens isolados ambíguos.
const FORM_ROUTE_COMPOUND = {
    // v4
    'CREME DERM':  { form_base: 'Creme',     implicit_route: 'cutânea' },
    'CR DERM':     { form_base: 'Creme',     implicit_route: 'cutânea' },
    'CREME VAG':   { form_base: 'Creme',     implicit_route: 'vaginal' },
    'ESM DERM':    { form_base: 'Esmalte',   implicit_route: 'cutânea' },
    'LOÇÃO DERM':  { form_base: 'Loção',     implicit_route: 'cutânea' },
    'LOÇ DERM':    { form_base: 'Loção',     implicit_route: 'cutânea' },
    'SOL OR':      { form_base: 'Solução',   implicit_route: 'oral' },
    'SOL INJ':     { form_base: 'Solução',   implicit_route: 'injetável' },
    'SOL OFT':     { form_base: 'Solução',   implicit_route: 'oftálmica' },
    'SOL OTOL':    { form_base: 'Solução',   implicit_route: 'otológica' },
    'SOL NAS':     { form_base: 'Solução',   implicit_route: 'nasal' },
    'SOL VAG':     { form_base: 'Solução',   implicit_route: 'vaginal' },
    'SOL TOP':     { form_base: 'Solução',   implicit_route: 'tópica' },
    'SOL DERM':    { form_base: 'Solução',   implicit_route: 'cutânea' },
    'SOL INFUS':   { form_base: 'Solução',   implicit_route: 'injetável', subroute_hint: 'infusão' },
    'SOL RET':     { form_base: 'Solução',   implicit_route: 'retal' },
    'SOL NEB':     { form_base: 'Solução',   implicit_route: 'inalatória', subroute_hint: 'nebulização' },
    'SUS OR':      { form_base: 'Suspensão', implicit_route: 'oral' },
    'SUS INJ':     { form_base: 'Suspensão', implicit_route: 'injetável' },
    'SUS OFT':     { form_base: 'Suspensão', implicit_route: 'oftálmica' },
    'SUS NEB':     { form_base: 'Suspensão', implicit_route: 'inalatória', subroute_hint: 'nebulização' },
    'POM OFT':     { form_base: 'Pomada',    implicit_route: 'oftálmica' },
    'POM DERM':    { form_base: 'Pomada',    implicit_route: 'cutânea' },
    'CREM VAG':    { form_base: 'Creme',     implicit_route: 'vaginal' },
    'CREM DERM':   { form_base: 'Creme',     implicit_route: 'cutânea' },
    'EMU INJ':     { form_base: 'Emulsão',   implicit_route: 'injetável' },
    'EMU LIP INFUS': { form_base: 'Emulsão', form_modifiers: ['Lipídica'], implicit_route: 'injetável', subroute_hint: 'infusão' },
    'EMU LIP':     { form_base: 'Emulsão',   form_modifiers: ['Lipídica'] },
    'GEL DERM':    { form_base: 'Gel',       implicit_route: 'cutânea' },
    'GEL OFT':     { form_base: 'Gel',       implicit_route: 'oftálmica' },
    'GEL VAG':     { form_base: 'Gel',       implicit_route: 'vaginal' },
    'GEL NAS':     { form_base: 'Gel',       implicit_route: 'nasal' },
    'LOC DERM':    { form_base: 'Loção',     implicit_route: 'cutânea' },
    'ESP DERM':    { form_base: 'Espuma',    implicit_route: 'cutânea' },
    'PO INAL':     { form_base: 'Pó',        implicit_route: 'inalatória' },
    'PÓ INAL':     { form_base: 'Pó',        implicit_route: 'inalatória' },
};

// ─── Forma+modificador composto (Cap Dura, Cap Mole, Com Rev) ────────────────
const FORM_MOD_COMPOUND = {
    // v4
    'PAS DURA':       { form_base: 'Pastilha',    form_modifiers: ['Dura'] },
    'COMP REV':       { form_base: 'Comprimido',  form_modifiers: ['Revestido'] },
    'COMP MAST':      { form_base: 'Comprimido',  form_modifiers: ['Mastigável'] },
    'FIL OR':         { form_base: 'Filme',       form_modifiers: ['Oral'] },
    'ANEL VAG':       { form_base: 'Anel',        implicit_route: 'vaginal' },
    'OVL VAG':        { form_base: 'Óvulo',       implicit_route: 'vaginal' },
    'SUP RET':        { form_base: 'Supositório', implicit_route: 'retal' },
    'LIQ INAL NAS':   { form_base: 'Líquido',     implicit_route: 'nasal' },
    'LIQ INAL':       { form_base: 'Líquido',     implicit_route: 'inalatória' },
    'GL TOP':         { form_base: 'Gel',         implicit_route: 'tópica' },
    'GELE VAG':       { form_base: 'Geleia',      implicit_route: 'vaginal' },
    'EMUL OCU':       { form_base: 'Emulsão',     implicit_route: 'oftálmica' },
    // Pó para suspensão (CMED: "Po SUS Or", "Po P/ Sus Or"): sem isto virava só "Pó"
    'PO SUS OR':      { form_base: 'Pó', form_modifiers: ['Para Suspensão Oral'], implicit_route: 'oral' },
    'PÓ SUS OR':      { form_base: 'Pó', form_modifiers: ['Para Suspensão Oral'], implicit_route: 'oral' },
    'PO P/ SUS OR':   { form_base: 'Pó', form_modifiers: ['Para Suspensão Oral'], implicit_route: 'oral' },
    'PÓ P/ SUS OR':   { form_base: 'Pó', form_modifiers: ['Para Suspensão Oral'], implicit_route: 'oral' },
    'PO SUS INJ':     { form_base: 'Pó', form_modifiers: ['Para Suspensão'], implicit_route: 'injetável' },
    'PÓ SUS INJ':     { form_base: 'Pó', form_modifiers: ['Para Suspensão'], implicit_route: 'injetável' },
    'PO P/ SUS INJ':  { form_base: 'Pó', form_modifiers: ['Para Suspensão'], implicit_route: 'injetável' },
    'PÓ P/ SUS INJ':  { form_base: 'Pó', form_modifiers: ['Para Suspensão'], implicit_route: 'injetável' },
    'PO SUS':         { form_base: 'Pó', form_modifiers: ['Para Suspensão'] },
    'PÓ SUS':         { form_base: 'Pó', form_modifiers: ['Para Suspensão'] },
    'PO P/ SUS':      { form_base: 'Pó', form_modifiers: ['Para Suspensão'] },
    'PÓ P/ SUS':      { form_base: 'Pó', form_modifiers: ['Para Suspensão'] },
    'CAP DURA':       { form_base: 'Cápsula',   form_modifiers: ['Dura'] },
    'CAP MOLE':       { form_base: 'Cápsula',   form_modifiers: ['Mole'] },
    'COM REV':        { form_base: 'Comprimido', form_modifiers: ['Revestido'] },
    'COM MAST':       { form_base: 'Comprimido', form_modifiers: ['Mastigável'] },
    'COM EFEV':       { form_base: 'Comprimido', form_modifiers: ['Efervescente'] },
    'COM EFERV':      { form_base: 'Comprimido', form_modifiers: ['Efervescente'] },
    'COM DISP':       { form_base: 'Comprimido', form_modifiers: ['Dispersível'] },
    'COM ORODISP':    { form_base: 'Comprimido', form_modifiers: ['Orodispersível'] },
    'COM SUBL':       { form_base: 'Comprimido', implicit_route: 'sublingual' },
    'COM FRAC':       { form_base: 'Comprimido', form_modifiers: ['Fracionável'] },
    // Orodispersível é fisicamente incompatível com aerossol/spray — alta prioridade
    'AER ORODISP':    { form_base: 'Comprimido', form_modifiers: ['Orodispersível'] },
    'SPR ORODISP':    { form_base: 'Comprimido', form_modifiers: ['Orodispersível'] },
    'FILM ORODISP':   { form_base: 'Filme',      form_modifiers: ['Orodispersível'] },
    // PAST DERM = Pasta dérmica (não Pastilha) — compound tem prioridade sobre token isolado
    'PAST DERM':      { form_base: 'Pasta',      implicit_route: 'cutânea' },
    'PO LIOF INJ':    { form_base: 'Pó',         implicit_route: 'injetável', form_modifiers: ['Liofilizado'] },
    'PÓ LIOF INJ':    { form_base: 'Pó',         implicit_route: 'injetável', form_modifiers: ['Liofilizado'] },
    'PO LIOF':        { form_base: 'Pó',         form_modifiers: ['Liofilizado'] },
    'PÓ LIOF':        { form_base: 'Pó',         form_modifiers: ['Liofilizado'] },
    'PO INJ':         { form_base: 'Pó',         implicit_route: 'injetável' },
    'PÓ INJ':         { form_base: 'Pó',         implicit_route: 'injetável' },
    'PO OR':          { form_base: 'Pó',         implicit_route: 'oral' },
    'PÓ OR':          { form_base: 'Pó',         implicit_route: 'oral' },
    'SER PREENC':     { form_base: 'Solução',   implicit_route: 'injetável', form_modifiers: ['Pré-Preenchida'] },
    'SER PREENCH':    { form_base: 'Solução',   implicit_route: 'injetável', form_modifiers: ['Pré-Preenchida'] },
};

// ─── Via de administração coarse (implicit_route) ─────────────────────────────
const ROUTE_COARSE = {
    OCU:    'oftálmica',
    INJ:    'injetável',
    OR:     'oral',
    OFT:    'oftálmica',
    OTOL:   'otológica',
    NAS:    'nasal',
    INAL:   'inalatória',
    NEB:    'inalatória',        // nebulização → inalatória
    TOP:    'tópica',
    DERM:   'cutânea',
    SUBL:   'sublingual',
    BUCAL:  'bucal',
    VAG:    'vaginal',
    RET:    'retal',
    INFUS:  'injetável',         // infusão é subtipo de injetável
};

// ─── Via de administração específica (specific_routes — array granular) ──────
// Quando explícita na presentation. Alimenta sugestão para
// clinical.administration_route do substance_group.
const ROUTE_SPECIFIC = {
    IV:    ['IV'],
    EV:    ['IV'],               // EV = Endovenosa = IV
    IM:    ['IM'],
    SC:    ['SC'],
    IO:    ['IO'],
    IT:    ['IT'],
    ID:    ['ID'],
    IA:    ['IA'],               // Intra-articular (corticoides, hialuronato)
    IVIT:  ['IVit'],             // Intravítrea (anti-VEGF)
    'IV/IM':   ['IV', 'IM'],
    'IM/IV':   ['IV', 'IM'],
    'IM/SC':   ['IM', 'SC'],
    'SC/IM':   ['IM', 'SC'],
    'IV/SC':   ['IV', 'SC'],
    'SC/IV':   ['IV', 'SC'],
    'IM/IV/SC': ['IV', 'IM', 'SC'],
};

// ─── Embalagem externa (packaging.outer) ──────────────────────────────────────
const PACKAGING_OUTER = {
    CT:   'Cartucho',
    CX:   'Caixa',
    BL:   'Blister',
    STR:  'Strip',
    EMB:  'Embalagem',
    ENV:  'Envelope',
    SACHE:   'Sachê',
    'SACHÊ': 'Sachê',
};

// ─── Recipiente primário (packaging.primary) ──────────────────────────────────
const PACKAGING_PRIMARY = {
    FR:   'Frasco',
    FA:   'Frasco-Ampola',
    AMP:  'Ampola',
    BG:   'Bisnaga',
    TB:   'Tubo',
    SER:  'Seringa',
    BOLS: 'Bolsa',
    CAR:  'Carpule',
    COP:  'Copo',
    FLAC: 'Flaconete',
    POTE: 'Pote',
    INAL_DEV: 'Inalador',
};

// ─── Material do recipiente (packaging.material) ──────────────────────────────
const MATERIAL = {
    AL:    'Alumínio',
    VD:    'Vidro',
    PLAS:  'Plástico',
    PVC:   'PVC',
    PVDC:  'PVDC',
    PE:    'PE',
    PEAD:  'PEAD',
    PEBD:  'PEBD',
    PP:    'Polipropileno',
    PET:   'PET',
    PCTFE: 'PCTFE',
};

// ─── Materiais compostos (preservar string, ordem normalizada) ───────────────
// Match prioritário antes de tokens isolados.
const MATERIAL_COMPOUND = {
    'PVC/PVDC':               'PVC/PVDC',
    'PVDC/PVC':               'PVC/PVDC',          // normaliza para PVC/PVDC
    'PVC/PE/PVDC':            'PVC/PE/PVDC',
    'PVC/PCTFE':              'PVC/PCTFE',
    'PVC/PEBD':               'PVC/PEBD',
    'PVDC/PEBD':              'PVDC/PEBD',
    'PEAD/PEBD':              'PEAD/PEBD',
    // Multicamadas complexas (blister de alta barreira)
    'PVC/PEBD/PVDC/PEBD/PVC': 'PVC/PEBD/PVDC/PEBD/PVC',
    'AL/AL':                  'Alumínio/Alumínio',
    'AL/PLAS':                'Alumínio/Plástico',
    'AL/PVC':                 'Alumínio/PVC',
};

// ─── Cor / transparência (container_color) ────────────────────────────────────
const CONTAINER_COLOR = {
    TRANS:  'Transparente',
    AMB:    'Âmbar',
    INC:    'Incolor',
    OPC:    'Opaco',
    TRANSL: 'Translúcido',
    BRAN:   'Branco',
};

// ─── Acessórios (accessories — array) ─────────────────────────────────────────
const ACCESSORIES = {
    GOT:        'Conta-Gotas',
    APLIC:      'Aplicador',
    DOS:        'Dosador',
    PREENC:     'Pré-Preenchida',
    PREENCH:    'Pré-Preenchida',
    AGU:        'Agulha',
    CAN:        'Caneta',
    MED:        'Medidor',
    DISP:       'Dispositivo',
    'SEGURANÇA': 'Dispositivo de Segurança',
    BOC:        'Bocal',
    SABOR:      'Com Sabor',
};

const ACCESSORIES_COMPOUND = {
    'CAM EXP':   'Câmara Expansora',
    'SIST FECH': 'Sistema Fechado',
    'COP MED':   'Copo Medidor',
};

// ─── Tokens a IGNORAR (não classificados, mas não desconhecidos) ─────────────
// Separadores, unidades, etc. — não vão para telemetria.
const IGNORE_TOKENS = new Set([
    'X', '+', '/', '-',
    'MG', 'ML', 'G', 'L', 'KG', 'MCG', 'MEQ', 'UI', 'U', 'MMOL',
    'MG/ML', 'MG/G', 'MG/MCG', 'MCG/ML', 'MCG/G', 'UI/ML', 'UI/G',
    'MG/L', 'MMOL/ML', 'MEQ/ML',
    // Anotações de canal de distribuição
    'HOSP',
    // Nomes de sabores (complemento de SABOR — acessório)
    'MENTA', 'BAUNILHA', 'MORANGO', 'LARANJA', 'FRAMBOESA', 'TUTTI',
    'FRUTTI', 'CEREJA', 'LIMAO', 'LIMÃO', 'ABACAXI', 'UVA',
]);

// ─── Defaults de via por forma ───────────────────────────────────────────────
const ROUTE_DEFAULTS_BY_FORM = {
    'Xampu':        'cutânea',
    'Sabonete':     'cutânea',
    'Esmalte':      'cutânea',
    'Emplastro':    'cutânea',
    'Colutório':    'bucal',
    'Comprimido':   'oral',
    'Cápsula':      'oral',
    'Drágea':       'oral',
    'Pastilha':     'oral',
    'Xarope':       'oral',
    'Granulado':    'oral',
    'Elixir':       'oral',
    'Goma':         'oral',
    'Filme':        'oral',
    'Pomada':       'cutânea',
    'Creme':        'cutânea',
    'Gel':          'cutânea',
    'Loção':        'cutânea',
    'Espuma':       'cutânea',
    'Pasta':        'cutânea',
    'Colírio':      'oftálmica',
    'Supositório':  'retal',
    'Óvulo':        'vaginal',
    'Adesivo':      'cutânea',
    'Implante':     'subcutânea',   // mais comum; pode ser intradérmico ou intra-articular
};

// ─── Flags inferidas ──────────────────────────────────────────────────────────
// Map de container_color → photosensitive
const PHOTOSENSITIVE_COLORS = new Set(['Âmbar']);
// Map de form_modifier → requires_preparation
const PREPARATION_MODIFIERS = new Set([
    'Liofilizado', 'Concentrada', 'Diluível',
]);

const DICT_VERSION = 'v4';

module.exports = {
    DICT_VERSION,
    FORM_BASE,
    FORM_MODIFIER,
    FORM_MODIFIER_COMPOUND,
    FORM_ROUTE_COMPOUND,
    FORM_MOD_COMPOUND,
    ROUTE_COARSE,
    ROUTE_SPECIFIC,
    PACKAGING_OUTER,
    PACKAGING_PRIMARY,
    MATERIAL,
    MATERIAL_COMPOUND,
    CONTAINER_COLOR,
    ACCESSORIES,
    ACCESSORIES_COMPOUND,
    IGNORE_TOKENS,
    ROUTE_DEFAULTS_BY_FORM,
    PHOTOSENSITIVE_COLORS,
    PREPARATION_MODIFIERS,
};
