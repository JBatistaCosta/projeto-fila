const fs = require('fs');
const file = 'C:\\Users\\jbati\\AntiGravity\\projeto-fila\\.claude\\worktrees\\loving-franklin\\public\\src\\main.js';

const content = fs.readFileSync(file, 'utf-8');
const lines = content.split('\n');

let startIndex = -1;
for (let i = 0; i < lines.length - 2; i++) {
    if (lines[i].includes("document.getElementById('portal-cards-grid')?.classList.remove('hidden');") &&
        lines[i+1].includes("document.getElementById('context-modal')?.classList.add('hidden');") &&
        lines[i+2].trim() === '};') {
        
        startIndex = i;
        break;
    }
}

if (startIndex === -1) {
    console.error("ERRO: Não encontrou o bloco de remanescentes!");
    process.exit(1);
}

console.log(`Removendo remanescentes no index ${startIndex} até ${startIndex+2}`);

const resultLines = [];
for (let i = 0; i < lines.length; i++) {
    if (i >= startIndex && i <= startIndex + 2) continue;
    resultLines.push(lines[i]);
}

fs.writeFileSync(file, resultLines.join('\n'), 'utf-8');
console.log("Remanescentes removidos com sucesso!");
