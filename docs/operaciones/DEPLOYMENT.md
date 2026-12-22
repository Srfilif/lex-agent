# Despliegue self-hosted de Kelsyx

Topología de referencia con `docker-compose.yml` (+ `docker-compose.staging.yml`
para staging). Sin esto, no hay despliegue soportado: no existe manifiesto
Kubernetes ni Terraform (fuera de alcance a propósito).

## Topología

| Servicio   | Imagen / build      | Puerto host | Notas                                  |
|------------|---------------------|-------------|----------------------------------------|
| db         | pgvector/pg16       | 127.0.0.1:5433 | Solo loopback; volumen `pgdata`.     |
| redis      | redis:7-alpine      | —           | Sin puertos publicados; LRU 200 MB.    |
| ollama     | ollama/ollama       | 127.0.0.1:11434 | Modelos en volumen `ollama`.        |
| ollama-init| (misma, one-shot)  | —           | `ollama pull $OLLAMA_MODEL` y termina. |
| api        | apps/api (node, sin root) | :3000  | Healthcheck sobre `/ready`.            |
| web        | apps/web (nginx, sin root) | :4173→8080 | SPA + `/env.js` desde `API_URL`.   |
| landing    | (fuera de compose)  | :3001 en dev | Next.js aparte; ver su README.        |

Mínimo sugerido: 8 GB RAM (Ollama embeddings) y 20 GB disco (modelos + pg).
Los límites `deploy.resources` del compose son puntos de partida, no SLOs.

## Arranque

```powershell
Copy-Item .env.example .env   # y completa secretos
docker compose up -d --build
docker compose ps ollama-init # espera Exit 0 (modelo descargado)
cd apps/api
npm run migrate               # 005→021 (+ baseline de init.sql)
npm run ingest -- ../../data/raw/<manifiesto>.json
npm run sync:secop -- 3000
```

La API expone `/health` (200 ok / 503 degraded) y `/ready` (200 con el set
completo de migraciones / 503 si falta algo). Si `/ready` da 503 tras
desplegar, casi siempre falta `npm run migrate`.

Staging (`NODE_ENV=production` + secretos obligatorios):

```powershell
$env:DB_PASSWORD = '...'
$env:AUTH_JWT_SECRET = '...'
$env:TOTP_ENCRYPTION_KEY = '...'
$env:BILLING_WEBHOOK_SECRET = '...'
$env:SMTP_URL = '...'
docker compose -f docker-compose.yml -f docker-compose.staging.yml up --build -d
```

Sin `DB_PASSWORD` staging falla rápido (no usa el default `lexdev` de dev).

## TLS y proxy inverso

El compose no termina TLS. Delante, un reverse proxy (ejemplo Caddy):

```caddy
kelsyx.midominio.co {
  reverse_proxy localhost:4173
}

api.midominio.co {
  reverse_proxy localhost:3000
}
```

Entonces: `API_URL=https://api.midominio.co`,
`CORS_ORIGINS=https://kelsyx.midominio.co`, `APP_BASE_URL` acorde,
`AUTH_SECURE_COOKIES=true` (producción lo exige), SMTP real y
`TRUST_PROXY_HOPS=1` (un proxy delante: la API deriva la IP cliente de
`X-Forwarded-For`; sin proxy debe ser 0 o los límites por IP se eluden).
La API ya envía HSTS en producción y cabeceras duras siempre.

## Backups

`node scripts/backup_db.mjs [salida]` → dump custom de `lexdb` en `backups/`.
El contenedor se resuelve vía compose; falla claro si el stack está abajo.

- **Cron sugerido** (diario, genera ~MB): `0 3 * * * cd /srv/kelsyx && node
  scripts/backup_db.mjs` (Linux) o Tarea Programada equivalente (Windows).
- **Cifrado**: los dumps contienen datos de usuario; cifrar en reposo es
  tarea del operador (p. ej. `openssl enc -aes-256-gcm` o restic con repo
  cifrado). No hay cifrado automático: pendiente documentada, no implementada.
- **Archivos de proyecto**: `data/project-files/` NO va en el dump; incluir
  ese directorio en la copia (misma ventana que el dump).
- **Drill**: `node scripts/restore_db.mjs backups/....dump` restaura a una BD
  temporal y compara conteos con `lexdb`; nunca toca producción.

RPO = último backup; RTO = reinstalación + restore (sin SLA medido).

## Purga y retención

`npm run purge` (cron semanal sugerido) borra sesiones muertas >90d,
eventos >1año, tokens de un uso consumidos/vencidos >90d, webhooks >1año y
códigos de acceso revocados/vencidos >90d. No toca datos de usuario ni
facturación (requieren política documentada; pendiente explícita).

## Notas operativas

- El API corre como usuario `node` (uid 1000): en Linux, el bind
  `data/project-files` debe ser escribible por ese uid.
- `VITE_API_URL` es fallback de build; en contenedor manda `API_URL`.
- Cambiar `EMBED_PROVIDER`/modelo exige re-ingerir el corpus completo (la
  columna vectorial es de dimensión única; la ingesta lo valida y aborta).
- Landing: despliegue Next.js estándar aparte (no está en compose).
