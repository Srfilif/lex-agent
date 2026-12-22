import { Controller, Get, Logger, Res, ServiceUnavailableException } from '@nestjs/common';
import { Db } from '../../db';
import { ModelGateway } from '../llm/model-gateway';

/** Migraciones 005+ que este código espera (el test ready-parity lo exige). Al añadir una, súbelo. */
export const MIGRACIONES_ESPERADAS = 17;

interface StatusWriter {
  status(code: number): unknown;
}

@Controller()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly db: Db,
    private readonly gateway: ModelGateway,
  ) {}

  @Get('health')
  async health(@Res({ passthrough: true }) res: StatusWriter): Promise<Record<string, unknown>> {
    let db: string;
    try {
      db = await this.db.ping();
    } catch (e) {
      // 503 para que sirva de sonda; el detalle queda en el log, no en el cuerpo.
      this.logger.warn(`health degraded: ${(e as Error).message}`);
      res.status(503);
      return { status: 'degraded', db: 'down', time: new Date().toISOString() };
    }
    return {
      status: 'ok',
      db: `up (${db})`,
      modelGateway: this.gateway.status(),
      time: new Date().toISOString(),
    };
  }

  /** I1: readiness para orquestadores (200 listo / 503 no listo). */
  @Get('ready')
  async ready(): Promise<Record<string, unknown>> {
    try {
      const when = await this.db.ping();
      const r = await this.db.raw.query('SELECT name FROM schema_migrations');
      const names = (r.rows as Array<{ name: string }>).map((x) => x.name);
      // sqlite migra de una vez ('sqlite_schema'); pg exige el set 005+.
      const listo = names.includes('sqlite_schema') || names.length >= MIGRACIONES_ESPERADAS;
      if (!listo) {
        throw new Error(`migraciones incompletas (${names.length}/${MIGRACIONES_ESPERADAS})`);
      }
      return {
        status: 'ready',
        db: `up (${when})`,
        migrations: names.length,
        time: new Date().toISOString(),
      };
    } catch (e) {
      this.logger.warn(`ready no: ${(e as Error).message}`);
      throw new ServiceUnavailableException({ status: 'not_ready', reason: 'no listo' });
    }
  }
}
