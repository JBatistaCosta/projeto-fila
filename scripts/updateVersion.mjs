/**
 * Gera public/version.json antes de cada deploy.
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

console.log(`[updateVersion] version.json atualizado → ${version}`);
