// Backup Postgres (I1). Uso: node scripts/backup_db.mjs [salida]
// pg_dump formato custom vía docker. Sale 1 si falla. Solo stdlib.
// El contenedor se resuelve vía compose (no hay nombre fijo).
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';

function dbContainer() {
  try {
    const id = execSync('docker compose ps -q db', { encoding: 'utf8' }).trim().split('\n')[0]?.trim();
    if (id) return id;
  } catch {
    // sigue al fallback por nombre
  }
  for (const name of ['kelsyx-db-1', 'lexagent-db-1']) {
    try {
      execSync(`docker inspect ${name}`, { stdio: 'pipe' });
      return name;
    } catch {
      // siguiente
    }
  }
  console.error('FAIL no se encontró el contenedor db (¿docker compose up -d db desde la raíz?)');
  process.exit(1);
}

const out = process.argv[2] ?? `backups/lexdb-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.dump`;
mkdirSync('backups', { recursive: true });
if (existsSync(out)) {
  console.error(`FAIL ya existe ${out} (no se sobrescribe)`);
  process.exit(1);
}
const db = dbContainer();
try {
  execSync(`docker exec ${db} pg_dump -U lex -d lexdb -Fc -f /tmp/bak.dump`, { stdio: 'pipe' });
  execFileSync('docker', ['cp', `${db}:/tmp/bak.dump`, out], { stdio: 'pipe' });
  execSync(`docker exec ${db} rm -f /tmp/bak.dump`, { stdio: 'pipe' });
  const { size } = statSync(out);
  console.log(`backup ok: ${out} (${(size / 1024 / 1024).toFixed(1)} MB)`);
} catch (e) {
  console.error(`FAIL backup: ${(e).message}`);
  process.exit(1);
}
