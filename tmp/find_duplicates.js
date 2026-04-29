const fs = require('fs');
const path = require('path');

const filePath = process.argv[2];
if (!filePath) {
    console.error("Please provide a file path.");
    process.exit(1);
}

const content = fs.readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

const declarations = {}; // { name: [lines] }

// Regex to match: const NAME = ... or let NAME = ...
const constRegex = /^\s*(const|let|var)\s+([a-zA-Z0-9_]+)\s*=/;
const funcRegex = /^\s*function\s+([a-zA-Z0-9_]+)\s*\(/;

lines.forEach((line, index) => {
    let match = line.match(constRegex);
    if (match) {
        const name = match[2];
        if (!declarations[name]) declarations[name] = [];
        declarations[name].push(index + 1);
    }
    
    match = line.match(funcRegex);
    if (match) {
        const name = match[1];
        if (!declarations[name]) declarations[name] = [];
        declarations[name].push(index + 1);
    }
});

console.log("=== DUPLICATES ===");
for (const [name, linesFound] of Object.entries(declarations)) {
    if (linesFound.length > 1) {
        // Ignore known common local variables if needed, but let's list all first
        console.log(`${name}: lines ${linesFound.join(', ')}`);
    }
}
