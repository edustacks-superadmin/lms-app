import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const chunksDir = path.resolve('.next/static/chunks');
const outDir = path.resolve('.next/static/chunks_protected');

if (!fs.existsSync(chunksDir)) {
    console.log('[BLA] .next/static/chunks not found; skipping.');
    process.exit(0);
}

fs.rmSync(outDir, { recursive: true, force: true });
execSync(`npx bla-agents protect "${chunksDir}" -o "${outDir}" --intensity stealth`, {
    stdio: 'inherit',
});

if (fs.existsSync(outDir)) {
    fs.rmSync(chunksDir, { recursive: true, force: true });
    fs.renameSync(outDir, chunksDir);
    console.log('[BLA] Hardened .next/static/chunks successfully.');
}
