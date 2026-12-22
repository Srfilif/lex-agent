# Changelog — Kelsyx

Formato [Keep a Changelog](https://keepachangelog.com/). Fechas reales de
los hitos documentados en el repo; sin versiones publicadas todavía (0.1.0).

## [Sin publicar] — 2026-12-06: auditoría y endurecimiento

### Seguridad
- Web: refresh en cookie httpOnly + access solo en memoria (fuera tokens de
  `localStorage`); restauración silenciosa al arrancar; CORS dev explícito
  con credenciales (`main.ts`, `apps/web/src/auth.ts`, `App.tsx`).
- Rate-limit: `X-Forwarded-For` ignorado (IP = par socket) con `metaOf`
  centralizado; fail-closed en rutas sensibles; throttle por cuenta en login;
  memoria con LRU + barrido de vencidas.
- Sesiones: actividad con toque best-effort (1 vez/5 min); rotación de
  refresh atómica con detección de carreras; rol/estado releídos de DB.
- Simulador sandbox: solo dueño autenticado y nunca en producción.
- Cabeceras duras en API y nginx; contenedores sin root; lectura de
  investigaciones/informes con dueño, límites y caché de verificación.

### Corrección (RAG y datos)
- Búsqueda estructurada anclada (`Art. 2` ≠ `20/24/240`), con `ORDER BY`
  determinista y `numero` escapado (`80` → `80/%`).
- Chat: numeración global de citas estable entre llamadas, alineación
  cita↔texto y filtro de refs SECOP nulas.
- Ingesta ruidosa: aborta sin embeddings (salvo `--sin-vectores` explícito)
  y valida dimensiones contra la columna; `ollama-init` descarga el modelo.
- Billing: webhook pago→suscripción atómico + auto-sanado en reintentos;
  failed/refunded también atómicos (mora y auditoría en la misma transacción);
  cambio de plan solo entre planes de pago (free→pago va por checkout).
- `fecha_consulta` SECOP honesta (`null` sin sincronizar, antes inventaba
  "ahora"); manifiestos fijan vigencia/jurisdicción/fecha.
- `/search` avisa `degradado: true` cuando la pata vectorial cae (la web lo
  muestra); `ESCAPE` explícito en todos los LIKE con patrones escapados
  (filtros con `_` funcionaban en pg pero no en sqlite).
- Informes: ficha de corpus viva desde la BD (antes literal fosilizado).
- Web Investigar: autenticados investigan atribuidos (cuotas); invitados,
  anónimo legacy.

### Operación y DX
- `transact()` serializado en sqlite; pool pg con timeouts; `/health` 503
  degradado; `/ready` exige el set completo de migraciones.
- Migración 021 (índices hot) + regresión 018–020; `purge` extendida.
- CI: +arquitectura, +sqlite, +landing, +migraciones en pgvector, +build
  docker, +métricas eval, cancelación de corridas redundantes.
- Web en producción con nginx (SPA + `/env.js` en runtime); compose con
  restart, healthchecks, límites y staging con secretos obligatorios.
- `TRUST_PROXY_HOPS` (default 0 = par socket; N>0 tras proxy propio);
  restore de prueba compara además el set de tablas.
- Docs: `DEPLOYMENT.md`, eval v2 (ranking sin LLM), correcciones de
  contratos/documentos desactualizados, CONTRIBUTING/CHANGELOG/plantillas.

## [2026-11-18] — Relicencia y marca

- Licencia MIT → PolyForm Noncommercial 1.0.0 (ver `LICENSE_CHANGE.md`).
- Renombre LexAgent → Kelsyx (misma titularidad, logotipo K en SVG).

## [2026-10-27] — Chat conversacional completo (B1–B11, F1–F7)

- Backend: conversaciones, multi-turno, SSE, agente RAG, proyectos,
  archivos `.txt/.md`, multi-modelo, memoria, compartir/buscar/exportar,
  guardarraíles, títulos/sugerencias. Humos y E2E verdes (ver ROADMAP).
- Frontend: Auth+MFA, shell, chat streaming, proyectos/uploads, cuenta,
  facturación sandbox, admin. SPA servida en `:4173`.
- Migraciones 010–017; eval conversacional 9/9.

## [2026-10-26] — Núcleo RAG + eval día 8

- Híbrido FTS+vectorial con RRF, investigador one-shot, juez de citas,
  informes Markdown. Corpus: Constitución + Ley 80 + Ley 1150 (1407 chunks).
- Eval 30 preguntas con informe comprometido; goldens de contratos.
