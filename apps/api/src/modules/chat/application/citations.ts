import { Citation } from '../domain/conversation';
import { CitaAsignada, ToolHit } from './tools';

function clave(h: ToolHit): string {
  return h.chunk_id ?? `secop:${h.secop_ref}`;
}

/**
 * Numeración global de citas del turno: estable entre llamadas (los
 * duplicados conservan su n) y única fuente para el texto al modelo y las
 * citas persistidas. Los extras sobre el cupo quedan sin número (no citables).
 */
export class NumeradorGlobal {
  private vistos = new Map<string, number>();
  private orden: ToolHit[] = [];

  constructor(private readonly max: number) {}

  asignar(hits: ToolHit[]): CitaAsignada[] {
    return hits.map((hit) => {
      const previo = this.vistos.get(clave(hit));
      if (previo !== undefined) return { hit, n: previo };
      if (this.orden.length >= this.max) return { hit, n: null };
      const n = this.orden.length + 1;
      this.vistos.set(clave(hit), n);
      this.orden.push(hit);
      return { hit, n };
    });
  }

  citas(): Citation[] {
    return this.orden.map((h, i) => ({
      n: i + 1,
      chunk_id: h.chunk_id,
      secop_ref: h.secop_ref,
      ruta: h.ruta,
      titulo: h.titulo,
    }));
  }
}

/** Extrae los [n] citados en el texto (mismo patrón que el visor web). */
export function citasMencionadas(content: string): Set<number> {
  const out = new Set<number>();
  const re = /\[(\d{1,2})\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) out.add(Number(m[1]));
  return out;
}

/**
 * Alineación cita↔texto: conserva las citas cuyo [n] aparece en la respuesta
 * (mantiene n; admite huecos). Las nunca mencionadas son ruido: fuera.
 * Los [n] sin cita resuelven a texto plano en el visor (sin enlace roto).
 */
export function alinearCitas(content: string, citations: Citation[]): Citation[] {
  const men = citasMencionadas(content);
  return citations.filter((c) => men.has(c.n));
}
