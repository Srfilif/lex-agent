import { ToolDef } from '../../../../shared/llm';

export interface AgentContext {
  userId: string;
  projectId: string | null;
}

export interface ToolHit {
  text: string;
  chunk_id: string | null;
  secop_ref: string | null;
  ruta: string;
  titulo: string;
  /** Datos extra para el marco (p. ej. valor del contrato); no viajan a citas. */
  meta?: Record<string, unknown>;
}

export interface ToolResult {
  /** Mensaje sin citas (errores, 'sin resultados'). Con hits, el marco lo arma frameHits. */
  text: string;
  hits: ToolHit[];
}

/** Hit con número global asignado (null = contexto extra sin número, no citable). */
export interface CitaAsignada {
  hit: ToolHit;
  n: number | null;
}

/** Estrategia de una herramienta expuesta al modelo. */
export interface ChatTool {
  readonly definition: ToolDef;
  execute(args: Record<string, unknown>, ctx: AgentContext | null): Promise<ToolResult>;
  /** Enmarca hits con la numeración global del agente (anti-inyección incluido). */
  frameHits(items: CitaAsignada[]): string;
}
