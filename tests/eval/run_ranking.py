#!/usr/bin/env python3
"""Ranking eval v2 (retrieval puro, sin costo LLM): corre eval/v2/*.json
contra GET /search y reporta HitRate@K, P@K, MRR y nDCG@K.
Uso: python tests/eval/run_ranking.py [--api URL] [--top-k 8]
Requiere: API arriba con corpus ingerido. MIDE, no bloquea: sale 0 salvo
error de infraestructura. Solo stdlib. Guarda eval/v2/informe-<fecha>.md
"""
import datetime
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from metricas import es_relevante, resumen  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
KS = (1, 3, 5, 8)


def get(api, path, timeout=60):
    with urllib.request.urlopen(api + path, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def main():
    api = 'http://localhost:3000'
    top_k = 8
    args = sys.argv[1:]
    while args:
        a = args.pop(0)
        if a == '--api' and args:
            api = args.pop(0).rstrip('/')
        elif a == '--top-k' and args:
            top_k = max(1, int(args.pop(0)))
        elif a in ('-h', '--help'):
            print(__doc__)
            return
        else:
            raise SystemExit(f'argumento desconocido: {a} (ver --help)')
    items = json.loads((RAIZ / 'eval' / 'v2' / 'directa.json').read_text(encoding='utf-8'))
    filas = []
    for i, p in enumerate(items, 1):
        print(f"[{i}/{len(items)}] {p['id']}...", flush=True)
        fila = {'id': p['id'], 'pregunta': p['pregunta']}
        try:
            t0 = time.time()
            s = get(api, f"/search?q={urllib.parse.quote(p['pregunta'])}&top_k={top_k}")
            fila['ms'] = int((time.time() - t0) * 1000)
            hits = s.get('hits', [])
            rels = [1 if es_relevante(h, p['expected']) else 0 for h in hits]
            fila['n_hits'] = len(hits)
            fila['n_rel'] = sum(rels)
            fila.update(resumen(rels, KS))
            fila['metodos'] = [h.get('metodo') for h in hits[:3]]
            print(f"    rel={fila['n_rel']}/{fila['n_hits']} mrr={fila['mrr']} ms={fila['ms']}", flush=True)
        except Exception as e:  # noqa: BLE001 - el informe registra el fallo por fila
            fila['error'] = f'{type(e).__name__}: {e}'[:200]
            print(f"    ERROR {fila['error']}", flush=True)
        filas.append(fila)
        time.sleep(0.2)
    hoy = datetime.date.today().isoformat()
    md = informe(filas, hoy, api, top_k)
    (RAIZ / 'eval' / 'v2' / f'informe-{hoy}.md').write_text(md, encoding='utf-8')
    print('OK informe', f'eval/v2/informe-{hoy}.md')


def media(filas, sel):
    vals = [sel(f) for f in filas if 'error' not in f]
    return round(sum(vals) / len(vals), 4) if vals else 0.0


def informe(filas, hoy, api, top_k):
    ok = [f for f in filas if 'error' not in f]
    L = [f'# Ranking retrieval v2 — {hoy}', '']
    L.append(f'Corpus en vivo en {api}; `top_k={top_k}`; K={list(KS)}. Relevancia binaria por (numero, artículo) con ancla `Art. N` (misma semántica que la búsqueda estructurada). Sin juicios exhaustivos por chunk no hay recall@K: se reporta HitRate@K con su nombre.')
    L.append('')
    L.append(f'Consultas: {len(ok)}/{len(filas)} ok.')
    L.append('')
    L.append('| Métrica | ' + ' | '.join(f'@{k}' for k in KS) + ' |')
    L.append('|' + '---|' * (len(KS) + 1))
    L.append('| HitRate | ' + ' | '.join(f"{media(ok, lambda f, k=k: f['hitrate'][k]):.3f}" for k in KS) + ' |')
    L.append('| Precisión | ' + ' | '.join(f"{media(ok, lambda f, k=k: f['precision'][k]):.3f}" for k in KS) + ' |')
    L.append('| nDCG | ' + ' | '.join(f"{media(ok, lambda f, k=k: f['ndcg'][k]):.3f}" for k in KS) + ' |')
    L.append('')
    L.append(f"MRR (micro-promedio): **{media(ok, lambda f: f['mrr']):.3f}** · latencia p50: **{_p50([f['ms'] for f in ok])} ms**.")
    L.append('')
    L.append('## Por consulta')
    L.append('')
    L.append('| id | rel/hits | hit@1 | hit@8 | MRR | nDCG@8 | ms | métodos top-3 |')
    L.append('|---|---|---|---|---|---|---|---|')
    for f in filas:
        if 'error' in f:
            L.append(f"| {f['id']} | ERROR {f['error']} | | | | | | |")
        else:
            L.append(f"| {f['id']} | {f['n_rel']}/{f['n_hits']} | {f['hitrate'][1]} | {f['hitrate'][8]} | {f['mrr']} | {f['ndcg'][8]} | {f['ms']} | {','.join(m or '?' for m in f['metodos'])} |")
    L.append('')
    L.append('## Limitaciones')
    L.append('')
    L.append('- Relevancia = mismo (numero, artículo). No juzga si el numeral exacto responde ni la calidad del ranking entre relevantes.')
    L.append('- 10 consultas directas con número explícito: favorece la vía estructurada; no mide preguntas vagas ni multi-hop.')
    L.append('- Solo retrieval: generación, citas y abstención se miden en eval v1 (`run_eval.py`).')
    L.append('')
    return '\n'.join(L) + '\n'


def _p50(vals):
    if not vals:
        return 0
    s = sorted(vals)
    return s[len(s) // 2]


if __name__ == '__main__':
    main()
