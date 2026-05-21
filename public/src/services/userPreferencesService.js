// src/services/userPreferencesService.js
// Gestão das preferências do usuário (P1.5).
// Persiste em Firestore `user_preferences/{uid}` + cache localStorage.

import { db, auth } from '../config/firebase.js';
import {
    doc, getDoc, setDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ─── Defaults ────────────────────────────────────────────────────────────────
export const DEFAULT_PREFERENCES = Object.freeze({
    print_prefs: {
        body_font_size:    'medium',        // small | medium | large | xlarge
        line_spacing:      'normal',        // compact | normal | spacious
        show_manufacturer: true,
        show_anvisa_reg:   false,
        show_logo:         true,
        show_stamp:        true,
        margin:            'medium',        // small | medium | large
    },
    prescription_prefs: {
        default_mode:           'brand',         // brand | substance
        default_validity:       30,              // dias
        summary_before_save:    'high_risk_only',// always | high_risk_only | never
        autosave_draft:         true,
        substance_click_action: 'direct',        // direct | expand
    },
});

// ─── Cache em memória + localStorage ─────────────────────────────────────────
const LS_KEY = (uid) => `user_prefs_${uid}`;
let _cache = null;   // { uid, prefs, loadedAt }

/**
 * Merge profundo entre defaults e prefs salvas, garantindo que campos novos
 * adicionados em futuras versões pereçam aos defaults sem perder o que já existe.
 */
function _mergeWithDefaults(prefs) {
    const result = JSON.parse(JSON.stringify(DEFAULT_PREFERENCES));
    if (!prefs || typeof prefs !== 'object') return result;

    for (const section of Object.keys(DEFAULT_PREFERENCES)) {
        if (prefs[section] && typeof prefs[section] === 'object') {
            result[section] = { ...result[section], ...prefs[section] };
        }
    }
    return result;
}

/**
 * Carrega prefs do localStorage instantaneamente (síncrono).
 * Retorna defaults se não há cache.
 */
export function loadPreferencesSync(uid) {
    if (!uid) return _mergeWithDefaults(null);
    try {
        const raw = localStorage.getItem(LS_KEY(uid));
        if (!raw) return _mergeWithDefaults(null);
        return _mergeWithDefaults(JSON.parse(raw));
    } catch (_) {
        return _mergeWithDefaults(null);
    }
}

/**
 * Carrega prefs do Firestore (autoritativo) e atualiza cache + localStorage.
 * Chamar no login ou ao abrir o painel de prefs (para garantir consistência).
 */
export async function fetchPreferences(uid = null) {
    const userUid = uid || auth.currentUser?.uid;
    if (!userUid) return _mergeWithDefaults(null);

    try {
        const snap = await getDoc(doc(db, 'user_preferences', userUid));
        const data = snap.exists() ? snap.data() : null;
        const merged = _mergeWithDefaults(data);

        _cache = { uid: userUid, prefs: merged, loadedAt: Date.now() };
        try { localStorage.setItem(LS_KEY(userUid), JSON.stringify(merged)); } catch (_) {}
        return merged;
    } catch (err) {
        console.warn('[userPreferences] Falha ao buscar do Firestore:', err.message);
        return loadPreferencesSync(userUid);
    }
}

/**
 * Retorna o cache atual em memória se houver, senão tenta localStorage.
 * Use para acesso síncrono rápido em render.
 */
export function getCachedPreferences() {
    const uid = auth.currentUser?.uid;
    if (!uid) return _mergeWithDefaults(null);
    if (_cache && _cache.uid === uid) return _cache.prefs;
    return loadPreferencesSync(uid);
}

/**
 * Salva prefs no Firestore + cache + localStorage.
 * Aceita objeto parcial — faz merge com as prefs atuais.
 * @param {{ print_prefs?: object, prescription_prefs?: object }} partial
 */
export async function savePreferences(partial) {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Não autenticado.');

    const current = getCachedPreferences();
    const next = _mergeWithDefaults({
        print_prefs:        { ...current.print_prefs,        ...(partial.print_prefs        || {}) },
        prescription_prefs: { ...current.prescription_prefs, ...(partial.prescription_prefs || {}) },
    });

    await setDoc(doc(db, 'user_preferences', uid), {
        ...next,
        updated_at: serverTimestamp(),
    }, { merge: true });

    _cache = { uid, prefs: next, loadedAt: Date.now() };
    try { localStorage.setItem(LS_KEY(uid), JSON.stringify(next)); } catch (_) {}

    // Avisa o resto da app que as prefs mudaram (UI pode reagir)
    document.dispatchEvent(new CustomEvent('user-preferences-changed', { detail: next }));

    return next;
}

/**
 * Atalho para alterar apenas uma chave aninhada.
 * Ex: setPreference('prescription_prefs', 'default_mode', 'substance')
 */
export async function setPreference(section, key, value) {
    return savePreferences({ [section]: { [key]: value } });
}

/**
 * Limpa cache (chamar no logout).
 */
export function clearPreferencesCache() {
    const uid = _cache?.uid;
    _cache = null;
    if (uid) {
        try { localStorage.removeItem(LS_KEY(uid)); } catch (_) {}
    }
}
