"""Métricas de ranking para eval/v2 (retrieval, sin LLM). Solo stdlib.

Relevancia binaria por (numero, artículo) con ancla `Art. N` no-dígito —
la misma semántica que `structuredByArticle` en SQL. Sin juicios exhaustivos
por chunk, recall@K no es definible: se reporta HitRate@K (éxito@K) con su
nombre honesto, más precisión@K, MRR y nDCG@K binario.
"""
import math
import re


def es_relevante(hit, expected):
    """hit: {ruta, doc: {numero}}; expected: {numero, articulo}."""
    try:
        if (hit.get('doc') or {}).get('numero') != expected['numero']:
            return False
        return re.search(r'Art\. %s(\D|$)' % re.escape(expected['articulo']), hit.get('ruta') or '') is not None
    except (KeyError, TypeError, AttributeError):
        return False


def _corte(rels, k):
    return list(rels)[: max(int(k), 0)]


def hitrate_at_k(rels, k):
    """1 si hay ≥1 relevante en top-K, 0 si no."""
    return 1 if any(_corte(rels, k)) else 0


def precision_at_k(rels, k):
    r = _corte(rels, k)
    return (sum(1 for x in r if x) / len(r)) if r else 0.0


def mrr(rels):
    """Recíproco del rango del primer relevante (0 si ninguno)."""
    for i, x in enumerate(rels):
        if x:
            return 1.0 / (i + 1)
    return 0.0


def ndcg_at_k(rels, k):
    """nDCG binario@K (IDCG = todos los relevantes primero)."""
    r = _corte(rels, k)
    if not any(r):
        return 0.0
    dcg = sum(rel / math.log2(i + 2) for i, rel in enumerate(r))
    ideal = sorted(r, reverse=True)
    idcg = sum(rel / math.log2(i + 2) for i, rel in enumerate(ideal))
    return dcg / idcg if idcg else 0.0


def resumen(rels, ks=(1, 3, 5, 8)):
    """Todas las métricas para una lista rankeada."""
    return {
        'hitrate': {k: hitrate_at_k(rels, k) for k in ks},
        'precision': {k: round(precision_at_k(rels, k), 4) for k in ks},
        'mrr': round(mrr(rels), 4),
        'ndcg': {k: round(ndcg_at_k(rels, k), 4) for k in ks},
    }
