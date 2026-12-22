# Eval v2 — retrieval (sin LLM)

Subconjunto versionado para medir ranking de `GET /search` sin gastar LLM.
Corre en vivo contra la API (`python tests/eval/run_ranking.py`); las
métricas puras tienen tests fijos (`python3 tests/eval/test_metricas.py`,
en CI).

## Dataset

`directa.json`: 10 preguntas factoides con `{numero, articulo}` esperado
(derivadas de `eval/preguntas.json` D01–D10). Relevancia binaria: el hit vale
si `doc.numero` coincide y `ruta` trae `Art. N` anclado (no-dígito después).

Categorías futuras (diseño en el informe de QA): vigencia, sin_respuesta,
contradictoria, inyección, cross-jurisdicción, citación adversarial. No se
inventan ítems sin corpus que los respalde.

## Métricas

HitRate@K, precisión@K, MRR y nDCG@K binario para K ∈ {1,3,5,8}, micro-promedio
más tabla por consulta. **Sin recall@K a propósito**: sin juicios exhaustivos
por chunk, el denominador no existe; HitRate@K es la medida honesta aquí.

## Informes

`informe-YYYY-MM-DD.md` se commitea (como v1); filas crudas, si se guardan,
van a `eval/resultados-*.json` (gitignored, desechables).
