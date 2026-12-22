// Meta de petición (IP + UA) para auditoría y rate-limit. Única copia:
// todos los controladores la importan (local o vía índice público).
// La IP es req.ip: el par socket por defecto (TRUST_PROXY_HOPS=0, XFF
// ignorado porque el cliente lo controla) o la derivada por Express cuando
// hay proxies propios delante (TRUST_PROXY_HOPS>0; ver DEPLOYMENT.md).
import { RequestMeta } from '../../application/ports';

export interface RawReq {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

export function metaOf(req: RawReq): RequestMeta {
  const h = (k: string): string | null => {
    const v = req.headers[k];
    if (Array.isArray(v)) return v[0] ?? null;
    return v ?? null;
  };
  return { ip: req.ip ?? null, userAgent: h('user-agent') };
}
