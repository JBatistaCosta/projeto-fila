const fs = require('fs');
const file = 'C:\\Users\\jbati\\AntiGravity\\projeto-fila\\.claude\\worktrees\\loving-franklin\\public\\src\\main.js';

const content = fs.readFileSync(file, 'utf-8');
const lines = content.split('\n');

let showPortalCardsIndex = -1;
let portalConfig1Index = -1;
let portalConfig2Index = -1;
let showPortalCards2Index = -1;

let countShowPortalCards = 0;
let countPortalConfig = 0;

for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.includes('window.showPortalCards = function')) {
        countShowPortalCards++;
        if (countShowPortalCards === 1) showPortalCardsIndex = i;
        if (countShowPortalCards === 2) showPortalCards2Index = i;
    }
    if (l.includes('const PORTAL_CONFIG = {')) {
        countPortalConfig++;
        if (countPortalConfig === 1) portalConfig1Index = i;
        if (countPortalConfig === 2) portalConfig2Index = i;
    }
}

console.log(`showPortalCardsIndex 1: ${showPortalCardsIndex}`);
console.log(`showPortalCards2Index 2: ${showPortalCards2Index}`);
console.log(`portalConfig1Index 1: ${portalConfig1Index}`);
console.log(`portalConfig2Index 2: ${portalConfig2Index}`);

if (showPortalCardsIndex === -1 || portalConfig1Index === -1 || portalConfig2Index === -1 || showPortalCards2Index === -1) {
    console.error("ERRO: Não encontrou todos os marcadores!");
    process.exit(1);
}

// 1. Atualizar showPortalCards (primeira definição)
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

lines[showPortalCardsIndex] = topShowPortalCards;

// Encontrar o final da primeira função para limpar as linhas internas antigas
let endIndex1 = -1;
for (let i = showPortalCardsIndex; i < lines.length; i++) {
    if (lines[i].includes('};')) {
        endIndex1 = i;
        break;
    }
}

if (endIndex1 === -1) {
    console.error("ERRO: Não encontrou o final da primeira função showPortalCards!");
    process.exit(1);
}

console.log(`Limpando linhas internas da primeira função: de ${showPortalCardsIndex + 1} até ${endIndex1}`);
for (let i = showPortalCardsIndex + 1; i <= endIndex1; i++) {
    lines[i] = ''; // Limpar para remover posteriormente
}

// 2. Encontrar o final da segunda função showPortalCards (que deve ser removida)
let endIndex2 = -1;
for (let i = showPortalCards2Index; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l === '};' || l.includes('ctxCancelAndLogout')) { // Se encontrar uma função diferente, algo está errado
        if (l === '};') {
            endIndex2 = i;
            break;
        }
    }
}

if (endIndex2 === -1) {
    console.error("ERRO: Não encontrou o final da segunda função showPortalCards!");
    process.exit(1);
}

// O bloco a remover começa no comentário acima de PORTAL_CONFIG (se houver)
// lines[portalConfig2Index - 1] é "// ─── PORTAL_CONFIG" ou similar
const skipStart = portalConfig2Index - 1;
const skipEnd = endIndex2;

console.log(`Removendo bloco duplicado: de index ${skipStart} até ${skipEnd}`);

// Construir resultado filtrado
const resultLines = [];
for (let i = 0; i < lines.length; i++) {
    // Ignorar linhas limpas da primeira função
    if (i >= showPortalCardsIndex + 1 && i <= endIndex1) continue;
    
    // Ignorar bloco duplicado
    if (i >= skipStart && i <= skipEnd) continue;
    
    resultLines.push(lines[i]);
}

fs.writeFileSync(file, resultLines.join('\n'), 'utf-8');
console.log("Arquivo atualizado com sucesso via script dinâmico!");
