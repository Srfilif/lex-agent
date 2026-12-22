import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AppConfig, CONFIG } from './shared/config';
import { HttpExceptionFilter } from './shared/presentation/http-exception.filter';
import { JsonLogger } from './shared/logging/json-logger';

async function bootstrap(): Promise<void> {
  // rawBody para verificar firmas de webhooks sobre el cuerpo crudo (Fase F).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const cfg = app.get<AppConfig>(CONFIG);
  if (cfg.nodeEnv === 'production') app.useLogger(new JsonLogger());
  // Confianza de proxy explícita: 0 = req.ip es el par socket (XFF se ignora);
  // N>0 = Express deriva req.ip de XFF (solo con N proxies propios delante).
  if (cfg.trustProxyHops > 0) app.set('trust proxy', cfg.trustProxyHops);
  // I2: CORS explícito. Dev: lista o abierto (compat local). Prod: solo lista.
  if (cfg.nodeEnv === 'production') {
    app.enableCors({ origin: cfg.corsOrigins.length ? cfg.corsOrigins : false, credentials: true });
  } else if (cfg.corsOrigins.length) {
    app.enableCors({ origin: cfg.corsOrigins, credentials: true });
  } else {
    // Dev sin CORS_ORIGINS: loopback explícito + credenciales (cookies httpOnly).
    app.enableCors({
      origin: [
        'http://localhost:5173',
        'http://localhost:4173',
        'http://localhost:3001',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:4173',
        'http://127.0.0.1:3001',
      ],
      credentials: true,
    });
  }
  // Cabeceras de seguridad base (sin helmet: superficie mínima; la API no sirve HTML).
  app.use(
    (
      _req: { url?: string },
      res: { setHeader(name: string, value: string): void },
      next: () => void,
    ): void => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
      if (cfg.nodeEnv === 'production') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      next();
    },
  );
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.listen(cfg.port);
  // eslint-disable-next-line no-console
  console.log(`lex-api escuchando en :${cfg.port} (${cfg.nodeEnv})`);
}

void bootstrap();
