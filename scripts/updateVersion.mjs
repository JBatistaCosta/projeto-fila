/**
 * Gera public/version.json antes de cada deploy e atualiza o cache-buster
 * em public/index.html (?v=N no <script src="src/main.js">).
 * Chamado automaticamente pelo hook predeploy do firebase.json.
 *
 * Versão = timestamp Unix em ms + 7 chars do hash do commit atual (se disponível).
 * Exemplo: { "version": "1745078400000-a3f9c21", "ts": "2026-04-19T18:00:00.000Z" }
 */

import { writeFileSync, readFileSync } from 'fs';
import { execSync } from 'child_process';

const ts   = Date.now();
const iso  = new Date(ts).toISOString();

let commitHash = 'local';
try {
    commitHash = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
} catch (_) {
    // fora de repositório git — usa 'local'
}

const version = `${ts}-${commitHash}`;

writeFileSync(
    'public/version.json',
    JSON.stringify({ version, ts: iso }, null, 2),
    'utf8'
);

// Atualiza o parâmetro ?v= em index.html para forçar o browser a buscar o main.js novo
const indexPath = 'public/index.html';
const html = readFileSync(indexPath, 'utf8');
const updated = html.replace(
    /(src="src\/main\.js\?v=)[^"]+"/,
    `$1${ts}"`
);
writeFileSync(indexPath, updated, 'utf8');

console.log(`[updateVersion] version.json atualizado → ${version}`);
console.log(`[updateVersion] index.html cache-buster → ?v=${ts}`);

