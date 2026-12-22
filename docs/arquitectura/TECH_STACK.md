# TECH_STACK — decisiones fijadas (Día 1)

| Capa | Elección | Versión pineada | Por qué |
|---|---|---|---|
| API | NestJS (Express) + TypeScript | Nest 11, Node 22 | Modular por defecto; coincide con SYSTEM_ARCHITECTURE |
| DB | PostgreSQL + pgvector | `pgvector/pgvector:pg16` | FTS español + vectores en una sola base |
| LLM razonamiento | Meta Model API `muse-spark-1.3` | vía `ModelGateway` | Verificado Día 0; `tool_choice` solo `auto` |
| Embeddings | `EMBED_PROVIDER`: `gemini` (dedicado, 3072 dims), `ollama` (bge-m3 local, 1024) o `meta` (404 → solo-FTS) | `gemini` = key `EMBED_API_KEY`; `ollama` = `ollama/ollama` + `bge-m3` (1.2 GB) | pg `vector` sigue al proveedor (mig 018 = 3072). Interfaz: `ModelGateway.embed()` |
| Rerank | RRF sin reranker (identidad) | — | `ModelGateway.rerank()` sustituible |
| Contenedores | Docker Compose | Compose v5 | `docker compose up` levanta DB + API |

Notas:
- `max_tokens` generoso (≥1000): el razonamiento consume ~250+ tokens por llamada (Día 0).
- `ModelGateway` cuenta tokens en memoria (`totals`) para el cálculo de costo del día 5.
- Dimensión de `embedding` según proveedor (un solo proveedor por BD): 1024 con
  ollama/bge-m3 (default), 3072 con gemini (`gemini-embedding-001`, migración 018).
  La ingesta valida dims contra la columna y aborta si difieren.
