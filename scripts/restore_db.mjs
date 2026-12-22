// Restore de prueba (I1). Uso: node scripts/restore_db.mjs <dump>
// Restaura a BD temporal lex_restore_test y verifica fidelidad vs lexdb
// (conteos iguales por tabla; vale para corpus vacío o crecido).
// NUNCA toca lexdb (solo SELECTs de comparación). Sale 1 si algo falla.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const dump = process.argv[2];
if (!dump || !existsSync(dump)) {
  console.error('FAIL indique dump existente: node scripts/restore_db.mjs backups/....dump');
  process.exit(1);
}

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

const db = dbContainer();
const psql = (database, sql) =>
  execSync(`docker exec ${db} psql -U lex -d ${database} -t -c "${sql}"`, { encoding: 'utf8' }).trim();
let fails = 0;
const check = (n, ok, x = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` ${x}`}`);
  if (!ok) fails++;
};

try {
  execSync(`docker cp ${dump} ${db}:/tmp/restore.dump`, { stdio: 'pipe' });
  execSync(`docker exec ${db} psql -U lex -d postgres -c "DROP DATABASE IF EXISTS lex_restore_test"`, { stdio: 'pipe' });
  execSync(`docker exec ${db} psql -U lex -d postgres -c "CREATE DATABASE lex_restore_test OWNER lex"`, { stdio: 'pipe' });
  execSync(`docker exec ${db} pg_restore -U lex -d lex_restore_test --no-owner --role=lex /tmp/restore.dump`, { stdio: 'pipe' });
  check('restore sin error', true);
  for (const t of ['documents', 'chunks', 'users', 'schema_migrations']) {
    const src = psql('lexdb', `SELECT count(*) FROM ${t}`);
    const dst = psql('lex_restore_test', `SELECT count(*) FROM ${t}`);
    check(`restore ${t} fiel (${dst})`, src === dst, `origen=${src} restaurado=${dst}`);
  }
  // Tablas volátiles (sesiones/uso/eventos) cambian entre dump y check: en vez
  // de conteos, se compara el SET de tablas (detecta restores incompletos).
  const q = `SELECT string_agg(tablename, ',' ORDER BY tablename) FROM pg_tables WHERE schemaname = 'public'`;
  const setSrc = psql('lexdb', q);
  const setDst = psql('lex_restore_test', q);
  check('restore set de tablas', setSrc !== '' && setSrc === setDst, `origen=[${setSrc}] restaurado=[${setDst}]`);
} catch (e) {
  check('restore sin error', false, String(e).slice(0, 200));
} finally {
  try {
    execSync(`docker exec ${db} psql -U lex -d postgres -c "DROP DATABASE IF EXISTS lex_restore_test"`, { stdio: 'pipe' });
    execSync(`docker exec ${db} rm -f /tmp/restore.dump`, { stdio: 'pipe' });
  } catch {
    // limpieza best-effort
  }
}
if (fails) {
  console.log(`${fails} restore roto(s)`);
  process.exit(1);
}
console.log('restore verde (BD temporal eliminada)');
