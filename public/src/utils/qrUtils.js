// src/utils/qrUtils.js
// QR Code data generation + AES-256 encryption for offline-first patient identification.
//
// ─── MODELO DE SEGURANÇA ────────────────────────────────────────────────────────
// A criptografia AES aqui implementada protege os dados pessoais do paciente
// contra LEITURA CASUAL por qualquer scanner genérico. Isso garante:
//   • Conformidade mínima com LGPD: dados sensíveis não são texto puro no QR.
//   • Obstrução: scanners externos veem apenas ciphertext base64, não PHI.
//
// LIMITAÇÃO: Como a chave vive no lado cliente (mesmo que buscada via Cloud Function),
// um atacante com acesso ao app consegue descriptografar. Use isto como camada de
// minimização de exposição, não como controle criptográfico forense.
//
// ─── GERENCIAMENTO DE CHAVE ─────────────────────────────────────────────────────
// A chave é fornecida exclusivamente pela Cloud Function `getUnitSecret`, que a lê
// da coleção privada `unit_secrets/{unitId}` via Admin SDK.
// O Client SDK não tem acesso à coleção (regra: allow read, write: if false).
//
// Fluxo: Login → _ctxFinalize → getUnitSecret() → _unitEncryptionKey (closure JS)
// A chave é limpa do closure no logout (handleUserLogout).
//
// NUNCA forneça um fallback/default para secretKey neste módulo.
// Se a chave não estiver disponível, as funções de criptografia lançam erro explícito.
// ────────────────────────────────────────────────────────────────────────────────

/**
 * Criptografa uma string JSON com AES-256 (CryptoJS).
 * Retorna Base64 ciphertext para ser encodado no QR.
 *
 * @param {string} jsonStr   - payload JSON minificado
 * @param {string} secretKey - chave AES fornecida pelo Cloud Function getUnitSecret (obrigatória)
 * @returns {string} ciphertext base64
 * @throws {Error} se secretKey não for fornecida ou CryptoJS não estiver carregado
 */
export function encryptQRPayload(jsonStr, secretKey) {
    if (!secretKey) throw new Error('Sessão de Segurança Expirada: chave de criptografia não disponível. Faça logout e login novamente.');
    const CJ = (typeof window !== 'undefined' ? window.CryptoJS : null)
             || (typeof globalThis !== 'undefined' ? globalThis.CryptoJS : null);
    if (!CJ) throw new Error('CryptoJS não carregado. Adicione o CDN antes de usar encryptQRPayload.');
    return CJ.AES.encrypt(jsonStr, secretKey).toString();
}

/**
 * Descriptografa a string lida do QR Code.
 * Retorna o JSON original ou lança erro se chave incorreta / dado corrompido.
 *
 * @param {string} encryptedStr - ciphertext base64 lido do QR
 * @param {string} secretKey    - chave AES fornecida pelo Cloud Function getUnitSecret (obrigatória)
 * @returns {string} JSON string original
 * @throws {Error} se secretKey não for fornecida, chave incorreta ou dado corrompido
 */
export function decryptQRPayload(encryptedStr, secretKey) {
    if (!secretKey) throw new Error('Sessão de Segurança Expirada: chave de criptografia não disponível. Faça logout e login novamente.');
    const CJ = (typeof window !== 'undefined' ? window.CryptoJS : null)
             || (typeof globalThis !== 'undefined' ? globalThis.CryptoJS : null);
    if (!CJ) throw new Error('CryptoJS não carregado.');
    const bytes = CJ.AES.decrypt(encryptedStr, secretKey);
    const plain = bytes.toString(CJ.enc.Utf8);
    if (!plain) throw new Error('Falha na descriptografia: chave incorreta ou dados corrompidos.');
    return plain;
}

/**
 * Valida e parseia o payload descriptografado de um QR de atendimento.
 * Verifica: JSON válido, campo tp='A', campos obrigatórios presentes.
 *
 * @param {string} decryptedJson
 * @returns {{ tp, idPac, idAtd, nm, dn, ma }} objeto validado
 * @throws {Error} se inválido
 */
export function parseAttendanceQRPayload(decryptedJson) {
    let obj;
    try { obj = JSON.parse(decryptedJson); }
    catch { throw new Error('QR inválido: JSON malformado após descriptografia.'); }

    if (obj.tp !== 'A') throw new Error(`QR inválido: tipo esperado "A", recebido "${obj.tp}".`);
    if (!obj.idPac)     throw new Error('QR inválido: campo idPac ausente.');
    if (!obj.idAtd)     throw new Error('QR inválido: campo idAtd ausente.');
    return obj;
}

// ─── Checksum (mantido para compatibilidade com QR simples) ────────────────────

/**
 * Checksum djb2 de 4 chars hex para QR codes não-criptografados.
 */
export function checksum4(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
        h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(16).slice(-4).padStart(4, '0');
}

// ─── Geração de payload (mantida para etiqueta e pulseira) ────────────────────

/** Payload QR da Carteirinha — LGPD Data Minimization: apenas ID do paciente. */
export function generateCarteirinhaQRData(patient) {
    const payload = {
        t: 'C',
        id: patient.id || ''
    };
    const raw = JSON.stringify(payload);
    payload.v = checksum4(raw);
    return JSON.stringify(payload);
}

/** Payload QR do Paciente (etiqueta prontuário — não criptografado). */
export function generatePatientQRData(patient) {
    const payload = {
        t: 'P',
        id: patient.id || '',
        n: patient.nomeCompleto || patient.name || '',
        d: patient.dataNascimento || patient.birthdate || '',
        m: patient.nomeMae || ''
    };
    const raw = JSON.stringify(payload);
    payload.v = checksum4(raw);
    return JSON.stringify(payload);
}

/**
 * Payload QR do Atendimento (ficha + pulseira — não criptografado).
 * Formato: { t:"A", id, at, v }
 *
 * @param {object} patient
 * @param {string} attendId - prontuário ou ID do atendimento
 * @returns {string} JSON minificado com checksum
 */
export function generateAttendanceQRData(patient, attendId) {
    const payload = {
        t: 'A',
        id: patient.id || '',
        at: attendId || ''
    };
    const raw = JSON.stringify(payload);
    payload.v = checksum4(raw);
    return JSON.stringify(payload);
}

/**
 * Converte priority (1-6) para nome de cor Manchester.
 * @param {number} priority
 * @returns {string} ex: 'vermelho', 'amarelo', '' se desconhecido
 */
function _priorityToColorName(priority) {
    return ({ 1:'vermelho', 2:'laranja', 3:'amarelo', 4:'verde', 5:'azul', 6:'branco' })[priority] || '';
}

/**
 * Payload QR do Atendimento SEGURO (FICHA-ATEND-PRO — criptografado).
 * Formato: { tp:"A", idPac, idAtd, nm, dn, ma, cdd, uf, cep, rc }
 *
 * Campos adicionais (vs versão anterior):
 *  - cdd: cidade do paciente
 *  - uf:  unidade federativa
 *  - cep: CEP formatado
 *  - rc:  risk color (ex: "amarelo") — permite ao médico ver a classificação ao escanear
 *
 * @param {object} patient
 * @param {string} attendId   - prontuário ou ID do atendimento
 * @param {string} [secretKey]
 * @returns {string} ciphertext base64 pronto para QR
 */
export function generateSecureAttendanceQR(patient, attendId, secretKey) {
    const payload = {
        tp:    'A',
        idPac: patient.id                              || '',
        idAtd: attendId                                || '',
        nm:    patient.nomeCompleto || patient.name    || '',
        dn:    patient.dataNascimento || patient.birthdate || '',
        ma:    patient.nomeMae                         || '',
        // Endereço estruturado (cidade/UF/CEP para identificação clínica)
        cdd:   patient.cidade                          || '',
        uf:    patient.uf                              || '',
        cep:   patient.cep                             || '',
        // Classificação de risco Manchester
        rc:    _priorityToColorName(patient.priority)
    };
    return encryptQRPayload(JSON.stringify(payload), secretKey);
}

// ─── Renderização ──────────────────────────────────────────────────────────────

/**
 * Renderiza QR Code num canvas de uma janela de impressão.
 * Renderiza em alta resolução para garantir nitidez na impressão;
 * o tamanho visual final é controlado via CSS (width/height no canvas).
 *
 * @param {Document} targetDoc
 * @param {string}   canvasId
 * @param {string}   data               - payload a codificar
 * @param {number}   [widthPx=200]      - resolução de render em pixels
 * @param {string}   [errorLevel='M']   - 'L'|'M'|'Q'|'H'  (H para dados longos)
 * @returns {Promise<void>}
 */
export function renderQRToCanvas(targetDoc, canvasId, data, widthPx = 200, errorLevel = 'Q') {
    return new Promise((resolve) => {
        const el      = targetDoc.getElementById(canvasId);
        const QRCode  = (typeof window !== 'undefined' ? window.QRCode : null) 
                     || (typeof globalThis !== 'undefined' ? globalThis.QRCode : null)
                     || targetDoc.defaultView?.QRCode;
                     
        if (!el || !QRCode) { resolve(); return; }

        const options = {
            width: widthPx,
            margin: 1,
            errorCorrectionLevel: errorLevel,
            color: { dark: '#000000', light: '#ffffff' }
        };

        if (el.nodeName.toLowerCase() === 'img') {
            QRCode.toDataURL(data, options)
                .then(url => { el.src = url; resolve(); })
                .catch(() => resolve());
        } else {
            QRCode.toCanvas(el, data, options)
                .then(resolve)
                .catch(() => resolve());
        }
    });
}
 
 
/**
 * Analisador Universal de QR Codes (Lida com JSON puro ou Base64 Encriptado)
 * @param {string} scannedText 
 * @param {string} secretKey 
 * @returns {object} { isValid, type, idPac, idAtd, data, isEncrypted, error }
 */
export function parseUniversalQRCode(scannedText, secretKey) {
    const result = {
        isValid: false,
        type: null,
        idPac: null,
        idAtd: null,
        data: null,
        isEncrypted: false,
        error: null
    };

    if (!scannedText || typeof scannedText !== 'string' || scannedText.trim() === '') {
        result.error = 'Texto vazio ou inv�lido.';
        return result;
    }

    scannedText = scannedText.trim();

    // 1. Tenta como JSON direto (Carteirinha ou Etiqueta)
    try {
        const parsed = JSON.parse(scannedText);
        if (parsed && typeof parsed === 'object' && ['C', 'P', 'A'].includes(parsed.t)) {
            result.isValid = true;
            result.type = parsed.t;
            result.data = parsed;
            result.idPac = parsed.id || null;
            result.idAtd = parsed.at || null;
            return result;
        }
    } catch (e) {
        // Ignora, prossegue para tentar decriptar
    }

    // 2. Tenta decriptar assumindo formato Seguro (AES-256)
    try {
        const decryptedStr = decryptQRPayload(scannedText, secretKey);
        const parsed = JSON.parse(decryptedStr);
        if (parsed && typeof parsed === 'object' && parsed.tp === 'A') {
            result.isValid = true;
            result.type = parsed.tp;
            result.data = parsed;
            result.isEncrypted = true;
            result.idPac = parsed.idPac || null;
            result.idAtd = parsed.idAtd || null;
            return result;
        }
    } catch (e) {
        // Falha silenciosa para capturar erro gen�rico abaixo
    }

    result.error = 'Formato de QR Code n�o reconhecido pelo sistema.';
    return result;
}

