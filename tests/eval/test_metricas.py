#!/usr/bin/env python3
"""Tests fijos de tests/eval/metricas.py (rankings juguete, sin red ni DB).
Uso: python3 tests/eval/test_metricas.py. Sale 1 si algo falla. Solo stdlib.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from metricas import es_relevante, hitrate_at_k, mrr, ndcg_at_k, precision_at_k

fails = 0

def eq(name, got, want, tol=1e-9):
    global fails
    ok = abs(got - want) <= tol if isinstance(want, float) else got == want
    print(f"{'PASS' if ok else 'FAIL'} {name}" + ('' if ok else f' ({got!r} !== {want!r})'))
    if not ok:
        fails += 1

eq('hit primero', hitrate_at_k([1, 0, 0], 3), 1)
eq('hit tercero', hitrate_at_k([0, 0, 1], 3), 1)
eq('hit nada', hitrate_at_k([0, 0, 0], 3), 0)
eq('hit k=1 falla', hitrate_at_k([0, 1], 1), 0)
eq('p@3 un tercio', precision_at_k([1, 0, 0], 3), 1 / 3)
eq('p@2 todo', precision_at_k([1, 1], 2), 1.0)
eq('p nada', precision_at_k([0, 0], 2), 0.0)
eq('mrr primero', mrr([1, 0]), 1.0)
eq('mrr tercero', mrr([0, 0, 1]), 1 / 3)
eq('mrr nada', mrr([0, 0]), 0.0)
eq('ndcg ideal', ndcg_at_k([1, 0, 0], 3), 1.0)
eq('ndcg tercero', ndcg_at_k([0, 0, 1], 3), 0.5)
eq('ndcg nada', ndcg_at_k([0, 0], 2), 0.0)

GOLD = {'numero': '80/1993', 'articulo': '24'}
eq('rel exacto', es_relevante({'ruta': 'L 80/1993 > Art. 24', 'doc': {'numero': '80/1993'}}, GOLD), True)
eq('rel numeral', es_relevante({'ruta': 'L > Art. 24 > num. 1o', 'doc': {'numero': '80/1993'}}, GOLD), True)
eq('rel no prefijo', es_relevante({'ruta': 'L > Art. 240', 'doc': {'numero': '80/1993'}}, GOLD), False)
eq('rel no numero', es_relevante({'ruta': 'L > Art. 24', 'doc': {'numero': '1150/2007'}}, GOLD), False)
eq('rel ordinal', es_relevante({'ruta': 'T > Art. 2o', 'doc': {'numero': 'X'}}, {'numero': 'X', 'articulo': '2'}), True)

if fails:
    print(f'{fails} metrica(s) rota(s)')
    sys.exit(1)
print('metricas verde')
