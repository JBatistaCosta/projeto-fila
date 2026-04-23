const fs = require('fs');
const file = 'C:\\Users\\jbati\\AntiGravity\\projeto-fila\\.claude\\worktrees\\loving-franklin\\public\\src\\main.js';

const content = fs.readFileSync(file, 'utf-8');
const lines = content.split('\n');

for (let i = 220; i <= 230; i++) {
    console.log(`Index ${i} (Line ${i + 1}): "${lines[i].replace('\r', '\\r')}"`);
}

// Also check around 269
for (let i = 265; i <= 275; i++) {
    console.log(`Index ${i} (Line ${i + 1}): "${lines[i].replace('\r', '\\r')}"`);
}
