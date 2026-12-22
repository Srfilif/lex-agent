# Contribuir a Kelsyx

Gracias por querer mejorar Kelsyx. Este documento cubre lo mínimo para
proponer un cambio que podamos revisar y fusionar rápido.

> Licencia: el código se distribuye bajo **PolyForm Noncommercial 1.0.0**
> (source-available, no OSI). Al contribuir aceptas que tu aporte se distribuya
> bajo la misma licencia (inbound = outbound). Un acuerdo formal de
> contribución (CLA) está pendiente (ver `LICENSE_CHANGE.md`); mientras tanto
> no se acepta código que no puedas licenciar en estos términos.

## Puesta en marcha (5 minutos)

```powershell
git clone <url> kelsyx; cd kelsyx
Copy-Item .env.example .env   # pon tu META_API_KEY real
docker compose up -d --build
cd apps/api; npm run migrate; cd ../..
```

Sin Docker: `DATABASE_PROVIDER=sqlite` en `.env`, `npm run migrate`,
`npm run seed`, `npm run dev` (detalle en `README.md` y `db/README.md`).

## Flujo de trabajo

1. Crea una rama desde `main`: `feat/...`, `fix/...`, `docs/...`.
2. Haz cambios pequeños y verificados (abajo).
3. Abre un Pull Request contra `main` con la plantilla (qué cambia, por qué,
   cómo se verificó). Un PR = un tema.
4. Espera revisión. El CI debe estar verde: typecheck, unitarias,
   arquitectura, sqlite, build, audit, migraciones y sintaxis de scripts.

## Puertas de calidad locales

```powershell
npm run typecheck          # api + web
npm run test:unit          # dominio puro (rápido, sin DB ni red)
npm run test:architecture  # límites DDD/Clean (obligatorio si tocas apps/api)
npm run test:sqlite        # repositorios contra sqlite temporal
python3 tests/eval/test_metricas.py   # métricas de ranking
```

Con stack vivo: `npm test` (regresión pg), `contract_check.py --check`,
`smoke_*.mjs` (ver `tests/README.md` para el orden completo).

## Convenciones del backend

- Módulos DDD/Clean: `domain/` (puro, sin Nest/pg/HTTP) → `application/`
  (casos de uso) → `infrastructure/` → `presentation/` (HTTP). Entre módulos
  solo vía el `index.ts` público. El test `test:architecture` lo exige.
- Puertos con `Symbol` + implementaciones inyectables; transacciones vía
  `Db.transact()` (nunca `BEGIN` manual en repositorios nuevos).
- Errores de aplicación con tipos del módulo (no `throw new Error` genérico
  en casos de uso salvo fallos operativos con mensaje accionable).
- Español en código, comentarios y mensajes de usuario; inglés solo donde el
  ecosistema lo exige (nombres de paquetes, protocolos).

## Convenciones del frontend

- TypeScript estricto (`npm run typecheck` en `apps/web`), componentes en
  `apps/web/src/components/`, estilos en `styles.css` con design tokens.
- Accesibilidad no negociable: labels programáticos, foco visible, live
  regions para estados, sin `div`-botones. Verificar con teclado.
- Sin tokens en `localStorage` (sesión: access en memoria + refresh en
  cookie httpOnly). No introducir secretos al bundle.

## Datos, corpus y evals

- `data/`, `backups/`, `*.sqlite` y `.env` nunca se commitean.
- Los manifiestos de corpus declaran fuente oficial; `vigencia_desconocida`
  es el default honesto y no se inventan vigencias, sentencias ni citas.
- Cambios de retrieval/conducta del agente: corre el eval afectado
  (`run_ranking.py` sin costo; `run_eval.py` gasta LLM real, avisa en el PR).

## Reportar vulnerabilidades

NO abras issues públicos de seguridad. Escribe a srfilif@gmail.com según
`SECURITY.md` (acuse en 5 días hábiles).

## Código de conducta

Al participar aceptas el [Código de conducta](CODE_OF_CONDUCT.md). Sé
concreto, amable y presuntivo de buena fe; las críticas van al código,
no a las personas.
