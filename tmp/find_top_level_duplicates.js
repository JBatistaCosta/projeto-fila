const fs = require('fs');

const filePath = process.argv[2];
if (!filePath) {
    console.error("Please provide a file path.");
    process.exit(1);
}

const content = fs.readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

const declarations = {};

// Regex para declarações no início da linha (sem espaços no início)
const regex = /^(const|let|var|function)\s+([a-zA-Z0-9_]+)\b/;

lines.forEach((line, index) => {
    const match = line.match(regex);
    if (match) {
        const name = match[2];
        if (!declarations[name]) declarations[name] = [];
        declarations[name].push({ line: index + 1, text: line.trim() });
    }
});

console.log("=== TOP-LEVEL DUPLICATES ===");
for (const [name, items] of Object.entries(declarations)) {
    if (items.length > 1) {
        console.log(`\n${name}:`);
        items.forEach(item => {
            console.log(`  Line ${item.line}: ${item.text}`);
        });
    }
}
