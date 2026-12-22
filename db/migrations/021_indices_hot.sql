-- 021: índices que faltaban en rutas calientes (P1). Idempotente.
-- pg_trgm ya habilitado en db/init.sql. Solo índices (+1 redundante fuera):
-- sin cambios de datos ni de columnas.
-- Verificación de citas SECOP: WHERE id_contrato = ANY (...).
CREATE INDEX IF NOT EXISTS idx_secop_id_contrato ON secop_contratos (id_contrato);
-- Búsqueda estructurada por artículo: LIKE '%Art. N%' + exclusiones.
CREATE INDEX IF NOT EXISTS idx_chunks_ruta_trgm ON chunks USING gin (ruta gin_trgm_ops);
-- Métricas ops + orden de mensajes por ventana.
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages (created_at);
-- Purga: predicados sobre last_seen_at/created_at.
CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON auth_sessions (last_seen_at);
CREATE INDEX IF NOT EXISTS idx_secev_created ON security_events (created_at);
-- Métricas ops: agregados por ventana y tipo.
CREATE INDEX IF NOT EXISTS idx_usage_created_kind ON usage_events (created_at, kind);
-- SECOP: filtros ILIKE con comodín inicial (btree no sirve; la tabla crece sin cota).
CREATE INDEX IF NOT EXISTS idx_secop_entidad_trgm ON secop_contratos USING gin (nombre_entidad gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_secop_proveedor_trgm ON secop_contratos USING gin (proveedor_adjudicado gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_secop_objeto_trgm ON secop_contratos USING gin (objeto_del_contrato gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_secop_desc_trgm ON secop_contratos USING gin (descripcion_del_proceso gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_secop_modalidad_trgm ON secop_contratos USING gin (modalidad_de_contratacion gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_secop_estado_trgm ON secop_contratos USING gin (estado_contrato gin_trgm_ops);
-- Redundante: UNIQUE(email) ya crea su propio índice.
DROP INDEX IF EXISTS idx_users_email;
