# tests/ — estrategia de pruebas

Convención del repo: scripts con aserciones y salida ≠ 0 si fallan
(sin framework). Orden sugerido:

1. **Unitarias** (sin DB ni red): `cd apps/api; npm run test:unit`
2. **Límites de arquitectura**: `cd apps/api; npm run test:architecture`
3. **E2E sqlite** (sin Docker ni red): `cd apps/api; npm run test:sqlite`
4. **Métricas eval** (sin red): `python3 tests/eval/test_metricas.py`
5. **Regresión DB** (stack vivo): `cd apps/api; npm test`
6. **Goldens de contratos**: `python tests/smoke/contract_check.py --check`
   (`--record` para regrabar `tests/smoke/goldens.json` tras un cambio
   deliberado). Requiere API viva con corpus.
7. **Humos** (stack vivo): `node tests/smoke/smoke_*.mjs`
   (`account`, `billing`, `chat`, `corpus`, `files`, `totp`) y
   `python tests/smoke/smoke_meta_api.py` (humo directo a Meta API).
8. **Evals**: `python tests/eval/run_eval.py` (usa `KELSYS_EVAL_TOKEN` o se
   auto-registra; gasta LLM real), `node tests/eval/run_eval_conv.mjs` y
   `python tests/eval/run_ranking.py` (retrieval, sin LLM). Datasets en `eval/`.
9. **E2E** (navegador): ver `tests/e2e/README.md`.

El CI (`.github/workflows/ci.yml`) corre typecheck + unitarias + arquitectura
+ sqlite + build + audit (api, web, landing), sintaxis de scripts, métricas
eval y migraciones sobre pgvector — todo sin secretos. La regresión DB, los
humos, goldens y evals con costo corren en staging/manual
(ver `docs/operaciones/SECURITY_OPERATIONS.md`).
