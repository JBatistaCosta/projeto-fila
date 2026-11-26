// src/services/configClinicaService.js
// Configuração clínica (clinical_settings/calculadoras), lida pelo módulo do médico e gravada só pelo Super Admin.
import { db, auth } from '../config/firebase.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { CONFIG_PADRAO, normalizarConfig, paraDocumentoConfig } from '../utils/configClinica.js';

/** Lê a configuração. Qualquer erro devolve o padrão (recomendações desligadas, avisos ligados). */
export async function carregarConfigClinica() {
    try {
        const snap = await getDoc(doc(db, 'clinical_settings', 'calculadoras'));
        return snap.exists() ? normalizarConfig(snap.data()) : normalizarConfig(null);
    } catch (e) {
        console.warn('Configuração clínica: usando o padrão (', e?.code || e?.message, ')');
        return { ...CONFIG_PADRAO };
    }
}

export async function salvarConfigClinica(cfg) {
    await setDoc(doc(db, 'clinical_settings', 'calculadoras'), paraDocumentoConfig(cfg, auth.currentUser?.uid || null));
}
