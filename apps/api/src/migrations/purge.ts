// Purga de retención (I1.7). Uso: npm run purge (cron semanal sugerido).
// Borra: sesiones muertas >90d, security_events >1año, tokens de un uso
// consumidos/vencidos >90d, webhooks procesados >1año y códigos de acceso
// revocados/vencidos >90d. Imprime conteos. Solo DELETEs acotados por fecha;
// sale 1 si falla. Funciona en ambos motores.
// NO toca usage_events/investigaciones/messages/shares (datos del usuario y
// facturación: requieren política de retención documentada, pendiente).
import { loadAppConfig } from '../shared/config';
import { cutoffDays, cutoffYears } from '../shared/db/dialect';
import { createDriver } from '../shared/db/provider';

async function main(): Promise<void> {
  const cfg = loadAppConfig(__dirname);
  const db = createDriver(cfg);
  await db.init();
  try {
    const d90 = cutoffDays(90);
    const ses = await db.query(
      `DELETE FROM auth_sessions
       WHERE (revoked_at IS NOT NULL OR expires_at < $1) AND last_seen_at < $1`,
      [d90],
    );
    const y1 = cutoffYears(1);
    const evt = await db.query(`DELETE FROM security_events WHERE created_at < $1`, [y1]);
    const tok = await db.query(
      `DELETE FROM one_time_tokens
       WHERE consumed_at IS NOT NULL AND consumed_at < $1`,
      [d90],
    );
    const tokExp = await db.query(
      `DELETE FROM one_time_tokens
       WHERE consumed_at IS NULL AND expires_at < $1`,
      [d90],
    );
    const wh = await db.query(
      `DELETE FROM webhook_events WHERE received_at < $1 AND status IN ('processed', 'ignored', 'failed')`,
      [y1],
    );
    const cod = await db.query(
      `DELETE FROM access_codes
       WHERE (revoked_at IS NOT NULL AND revoked_at < $1)
          OR (expires_at IS NOT NULL AND expires_at < $1)`,
      [d90],
    );
    console.log(
      `purga ok: sesiones=${ses.rowCount} eventos=${evt.rowCount} ` +
        `tokens=${(tok.rowCount ?? 0) + (tokExp.rowCount ?? 0)} ` +
        `webhooks=${wh.rowCount} codigos=${cod.rowCount}`,
    );
  } finally {
    await db.end();
  }
}

main().catch((e: Error) => {
  console.error(`FAIL purga: ${e.message}`);
  process.exit(1);
});
