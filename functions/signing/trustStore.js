'use strict';
// Raízes confiáveis ICP-Brasil: arquivos .crt/.pem (PEM ou DER) em signing/icp-roots/.
// Sem raízes, NENHUMA assinatura é considerada verificada (falha segura).
const fs = require('node:fs');
const path = require('node:path');
const { certFromDer, pemToDer } = require('./verify');

const DEFAULT_DIR = path.join(__dirname, 'icp-roots');

function loadRoots(dir = DEFAULT_DIR) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.(crt|cer|pem)$/i.test(f)); } catch (e) { return []; }
    const roots = [];
    for (const f of files) {
        try {
            const raw = fs.readFileSync(path.join(dir, f));
            const txt = raw.toString('latin1');
            const der = txt.includes('-----BEGIN') ? pemToDer(txt) : raw;
            roots.push(certFromDer(der));
        } catch (e) { /* arquivo inválido: ignora */ }
    }
    return roots;
}

module.exports = { loadRoots, DEFAULT_DIR };
