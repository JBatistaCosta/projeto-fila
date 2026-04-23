// src/utils/qrUtils.js
// QR Code data generation + AES-256 encryption for offline-first patient identification.
//
// â”€â”€â”€ MODELO DE SEGURANÃ‡A â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// A criptografia AES aqui implementada protege os dados pessoais do paciente
// contra LEITURA CASUAL por qualquer scanner genÃ©rico. Isso garante:
//   â€¢ Conformidade mÃ­nima com LGPD: dados sensÃ­veis nÃ£o sÃ£o texto puro no QR.
//   â€¢ ObstruÃ§Ã£o: scanners externos veem apenas ciphertext base64, nÃ£o PHI.
//
// LIMITAÃ‡ÃƒO: Como a chave vive no lado cliente (mesmo que buscada via Cloud Function),
// um atacante com acesso ao app consegue descriptografar. Use isto como camada de
// minimizaÃ§Ã£o de exposiÃ§Ã£o, nÃ£o como controle criptogrÃ¡fico forense.
//
// â”€â”€â”€ GERENCIAMENTO DE CHAVE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// A chave Ã© fornecida exclusivamente pela Cloud Function `getUnitSecret`, que a lÃª
// da coleÃ§Ã£o privada `unit_secrets/{unitId}` via Admin SDK.
// O Client SDK nÃ£o tem acesso Ã  coleÃ§Ã£o (regra: allow read, write: if false).
//
// Fluxo: Login â†’ _ctxFinalize â†’ getUnitSecret() â†’ _unitEncryptionKey (closure JS)
// A chave Ã© limpa do closure no logout (handleUserLogout).
//
// NUNCA forneÃ§a um fallback/default para secretKey neste mÃ³dulo.
// Se a chave nÃ£o estiver disponÃ­vel, as funÃ§Ãµes de criptografia lanÃ§am erro explÃ­cito.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Criptografa uma string JSON com AES-256 (CryptoJS).
 * Retorna Base64 ciphertext para ser encodado no QR.
 *
 * @param {string} jsonStr   - payload JSON minificado
 * @param {string} secretKey - chave AES fornecida pelo Cloud Function getUnitSecret (obrigatÃ³ria)
 * @returns {string} ciphertext base64
 * @throws {Error} se secretKey nÃ£o for fornecida ou CryptoJS nÃ£o estiver carregado
 */
export function encryptQRPayload(jsonStr, secretKey) {
    if (!secretKey) throw new Error('SessÃ£o de SeguranÃ§a Expirada: chave de criptografia nÃ£o disponÃ­vel. FaÃ§a logout e login novamente.');
    const CJ = (typeof window !== 'undefined' ? window.CryptoJS : null)
             || (typeof globalThis !== 'undefined' ? globalThis.CryptoJS : null);
    if (!CJ) throw new Error('CryptoJS nÃ£o carregado. Adicione o CDN antes de usar encryptQRPayload.');
    return CJ.AES.encrypt(jsonStr, secretKey).toString();
}

/**
 * Descriptografa a string lida do QR Code.
 * Retorna o JSON original ou lanÃ§a erro se chave incorreta / dado corrompido.
 *
 * @param {string} encryptedStr - ciphertext base64 lido do QR
 * @param {string} secretKey    - chave AES fornecida pelo Cloud Function getUnitSecret (obrigatÃ³ria)
 * @returns {string} JSON string original
 * @throws {Error} se secretKey nÃ£o for fornecida, chave incorreta ou dado corrompido
 */
export function decryptQRPayload(encryptedStr, secretKey) {
    if (!secretKey) throw new Error('SessÃ£o de SeguranÃ§a Expirada: chave de criptografia nÃ£o disponÃ­vel. FaÃ§a logout e login novamente.');
    const CJ = (typeof window !== 'undefined' ? window.CryptoJS : null)
             || (typeof globalThis !== 'undefined' ? globalThis.CryptoJS : null);
    if (!CJ) throw new Error('CryptoJS nÃ£o carregado.');
    const bytes = CJ.AES.decrypt(encryptedStr, secretKey);
    const plain = bytes.toString(CJ.enc.Utf8);
    if (!plain) throw new Error('Falha na descriptografia: chave incorreta ou dados corrompidos.');
    return plain;
}

/**
 * Valida e parseia o payload descriptografado de um QR de atendimento.
 * Verifica: JSON vÃ¡lido, campo tp='A', campos obrigatÃ³rios presentes.
 *
 * @param {string} decryptedJson
 * @returns {{ tp, idPac, idAtd, nm, dn, ma }} objeto validado
 * @throws {Error} se invÃ¡lido
 */
export function parseAttendanceQRPayload(decryptedJson) {
    let obj;
    try { obj = JSON.parse(decryptedJson); }
    catch { throw new Error('QR invÃ¡lido: JSON malformado apÃ³s descriptografia.'); }

    if (obj.tp !== 'A') throw new Error(`QR invÃ¡lido: tipo esperado "A", recebido "${obj.tp}".`);
    if (!obj.idPac)     throw new Error('QR invÃ¡lido: campo idPac ausente.');
    if (!obj.idAtd)     throw new Error('QR invÃ¡lido: campo idAtd ausente.');
    return obj;
}

// â”€â”€â”€ Checksum (mantido para compatibilidade com QR simples) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Checksum djb2 de 4 chars hex para QR codes nÃ£o-criptografados.
 */
export function checksum4(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
        h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(16).slice(-4).padStart(4, '0');
}

// â”€â”€â”€ GeraÃ§Ã£o de payload (mantida para etiqueta e pulseira) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/** Payload QR da Carteirinha â€” LGPD Data Minimization: apenas ID do paciente. */
export function generateCarteirinhaQRData(patient) {
    const payload = {
        t: 'C',
        id: patient.id || ''
    };
    const raw = JSON.stringify(payload);
    payload.v = checksum4(raw);
    return JSON.stringify(payload);
}

/** Payload QR do Paciente (etiqueta prontuÃ¡rio â€” nÃ£o criptografado). */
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
 * Payload QR do Atendimento (ficha + pulseira â€” nÃ£o criptografado).
 * Formato: { t:"A", id, at, v }
 *
 * @param {object} patient
 * @param {string} attendId - prontuÃ¡rio ou ID do atendimento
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
 * Payload QR do Atendimento SEGURO (FICHA-ATEND-PRO â€” criptografado).
 * Formato: { tp:"A", idPac, idAtd, nm, dn, ma, cdd, uf, cep, rc }
 *
 * Campos adicionais (vs versÃ£o anterior):
 *  - cdd: cidade do paciente
 *  - uf:  unidade federativa
 *  - cep: CEP formatado
 *  - rc:  risk color (ex: "amarelo") â€” permite ao mÃ©dico ver a classificaÃ§Ã£o ao escanear
 *
 * @param {object} patient
 * @param {string} attendId   - prontuÃ¡rio ou ID do atendimento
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
        // EndereÃ§o estruturado (cidade/UF/CEP para identificaÃ§Ã£o clÃ­nica)
        cdd:   patient.cidade                          || '',
        uf:    patient.uf                              || '',
        cep:   patient.cep                             || '',
        // ClassificaÃ§Ã£o de risco Manchester
        rc:    _priorityToColorName(patient.priority)
    };
    return encryptQRPayload(JSON.stringify(payload), secretKey);
}

// â”€â”€â”€ RenderizaÃ§Ã£o â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Renderiza QR Code num canvas de uma janela de impressÃ£o.
 * Renderiza em alta resoluÃ§Ã£o para garantir nitidez na impressÃ£o;
 * o tamanho visual final Ã© controlado via CSS (width/height no canvas).
 *
 * @param {Document} targetDoc
 * @param {string}   canvasId
 * @param {string}   data               - payload a codificar
 * @param {number}   [widthPx=200]      - resoluÃ§Ã£o de render em pixels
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
        result.error = 'Texto vazio ou inválido.';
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
        // Falha silenciosa para capturar erro genérico abaixo
    }

    result.error = 'Formato de QR Code não reconhecido pelo sistema.';
    return result;
}

