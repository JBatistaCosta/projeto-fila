const fs = require('fs');
const file = 'C:\\Users\\jbati\\AntiGravity\\projeto-fila\\.claude\\worktrees\\loving-franklin\\public\\src\\main.js';

const content = fs.readFileSync(file, 'utf-8');
const lines = content.split('\n');

// Validar linhas antes de modificar (0-based indexes)
// Line 224: window.showPortalCards = function () {
if (!lines[223].includes('window.showPortalCards = function')) {
    console.error("ERRO: Linha 224 não contém a declaração esperada!");
    console.log(`Linha 224 actual: "${lines[223]}"`);
    process.exit(1);
}

// Line 269: const PORTAL_CONFIG = {
if (!lines[268].includes('const PORTAL_CONFIG = {')) {
    console.error("ERRO: Linha 269 não contém PORTAL_CONFIG!");
    console.log(`Linha 269 actual: "${lines[268]}"`);
    process.exit(1);
}

// Line 369: window.showPortalCards = function () {
if (!lines[368].includes('window.showPortalCards = function')) {
    console.error("ERRO: Linha 369 não contém a declaração duplicada!");
    console.log(`Linha 369 actual: "${lines[368]}"`);
    process.exit(1);
}

console.log("Validação aprovada. Aplicando alterações...");

// 1. Atualizar showPortalCards (linhas 224-227, index 223-226)
const topShowPortalCards = `window.showPortalCards = function () {
    const ctxModal = document.getElementById('context-modal');
    if (ctxModal) {
        ctxModal.classList.add('hidden');
        ctxModal.classList.remove('flex');
    }
    document.getElementById('login-panel')?.classList.add('hidden');
    document.getElementById('invite-panel')?.classList.add('hidden');
    document.getElementById('portal-cards-grid')?.classList.remove('hidden');
    const err = document.getElementById('login-error');
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
};`;

// Substituir na linha 224 (index 223)
lines[223] = topShowPortalCards;

// Criar novo array filtrado
const resultLines = [];
for (let i = 0; i < lines.length; i++) {
    // Ignorar linhas 225-227 (index 224-226) da função de topo
    if (i >= 224 && i <= 226) continue;
    
    // Ignorar bloco duplicado (linhas 268-377, index 267 a 376)
    if (i >= 267 && i <= 376) continue;
    
    resultLines.push(lines[i]);
}

fs.writeFileSync(file, resultLines.join('\n'), 'utf-8');
console.log("Arquivo atualizado com sucesso!");
