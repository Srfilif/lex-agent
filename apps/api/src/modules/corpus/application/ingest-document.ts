import { Inject, Injectable } from '@nestjs/common';
import { Chunk } from '../domain/chunk';
import { CORPUS_REPOSITORY, CorpusRepository, NuevoDocumento } from '../domain/repositories';
import { EMBEDDING_PORT, EmbeddingPort } from './ports';

export interface IngestaEntrada {
  meta: Omit<NuevoDocumento, 'hash'>;
  hash: string;
  chunks: Chunk[];
  onProgress?: (msg: string) => void;
  /**
   * Degradado explícito: guardar sin vectores (solo FTS) aunque fallen los
   * embeddings. Default false: sin proveedor, la ingesta ABORTA (no deja un
   * corpus silenciosamente sin vectores ni un hash que bloquee re-ingesta).
   */
  permitirSinVectores?: boolean;
}

export type IngestaSalida =
  | { duplicado: true; id: string; titulo: string }
  | { duplicado: false; docId: string; chunks: number; dims: number };

// Caso de uso: ingesta idempotente (hash → embed → guardado transaccional).
@Injectable()
export class IngestDocument {
  constructor(
    @Inject(CORPUS_REPOSITORY) private readonly repo: CorpusRepository,
    @Inject(EMBEDDING_PORT) private readonly embeddings: EmbeddingPort,
  ) {}

  async execute(input: IngestaEntrada): Promise<IngestaSalida> {
    const dup = await this.repo.findDocumentByHash(input.hash);
    if (dup) return { duplicado: true, id: dup.id, titulo: dup.titulo };
    input.onProgress?.(`Embebiendo ${input.chunks.length} chunks...`);
    let vecs: number[][] | null = null;
    try {
      vecs = await this.embeddings.embed(
        input.chunks.map((c) => `${c.texto_contexto}\n${c.texto}`.slice(0, 8000)),
      );
    } catch (e) {
      if (!input.permitirSinVectores) {
        throw new Error(
          `ingesta abortada: embeddings no disponibles (${(e as Error).message}). ` +
            `Levante el proveedor (EMBED_PROVIDER + modelo) o reintente con --sin-vectores para FTS explícito.`,
        );
      }
      // eslint-disable-next-line no-console
      console.warn(`[ingesta] degradada explícita, solo FTS: ${(e as Error).message}`);
    }
    if (vecs) {
      const dims = vecs[0]?.length ?? 0;
      if (!dims || !vecs.every((v) => v.length === dims)) {
        throw new Error('ingesta abortada: el proveedor devolvió vectores vacíos o de dimensión mixta.');
      }
      // La columna es vector(N) único: un proveedor con otras dims rompería la
      // transacción a mitad; se detecta antes con mensaje accionable.
      const col = await this.repo.embeddingDims();
      if (col !== null && col !== dims) {
        throw new Error(
          `ingesta abortada: vectores de ${dims} dims vs columna vector(${col}). ` +
            `Si cambió de proveedor/modelo de embeddings, debe re-ingerir el corpus completo con uno solo.`,
        );
      }
    }
    const saved = await this.repo.saveDocumentWithChunks(
      { ...input.meta, hash: input.hash },
      input.chunks.map((c, i) => ({
        ruta: c.ruta,
        offset_inicio: c.offset_inicio,
        offset_fin: c.offset_fin,
        texto: c.texto,
        texto_contexto: c.texto_contexto,
        embedding: vecs?.[i] ?? null,
      })),
    );
    return { duplicado: false, docId: saved.docId, chunks: saved.chunks, dims: vecs?.[0]?.length ?? 0 };
  }
}
