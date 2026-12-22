# Política de Seguridad — Kelsyx

- **Versión:** v1.1 — 2026-12-06.
- **Operación segura:** ver `docs/operaciones/SECURITY_OPERATIONS.md`.
- **Despliegue:** ver `docs/operaciones/DEPLOYMENT.md`.

Alcance: el código de este repositorio (`apps/api`, `apps/web`,
`apps/landing`, scripts y configs). Fuera de alcance: datos de terceros
(normas, SECOP), infraestructura del operador y ataques de ingeniería social.

## 1. Reporte de vulnerabilidades

Escriba a srfilif@gmail.com, asunto "Vulnerabilidad Kelsyx", con
descripción, pasos de reproducción, impacto estimado y, si es posible,
corrección sugerida. Compromiso: acuse de recibo en 5 días hábiles y
actualización del estado en 30 días. **No** explote la falla más allá de lo
necesario para demostrarla, no acceda a datos ajenos ni los divulgue. El
operador no tomará acciones legales contra investigaciones de buena fe que
respeten estas reglas.

## 2. Controles implementados (verificados en código)

- Contraseñas con hash scrypt; TOTP cifrado (AES-GCM) + códigos de recuperación
  de un solo uso; JWT de corta duración con refresh rotatorio atómico, familia
  de rotación y detección de reúso; web con refresh en cookie HttpOnly
  (sin tokens en `localStorage`) y access solo en memoria.
- Rate-limit en registro/login/refresh/MFA/reset (fail-closed si Redis cae),
  por IP y por cuenta en login; IP tomada del par socket (se ignora
  `X-Forwarded-For`); eventos de seguridad auditados; sesiones revocables
  individualmente y en conjunto; rol y estado releídos de DB por request.
- Archivos: solo `.txt`/`.md`, topes de tamaño y conteo, almacenamiento fuera
  del árbol web, hash SHA-256.
- Cabeceras duras en API (`nosniff`, `frameguard`, CSP restrictiva, HSTS en
  producción) y web servida por nginx sin root; contenedores sin root.
- Simulador de billing solo para el dueño del cobro, autenticado y nunca en
  producción; lecturas de investigación con dueño y límites anti-abuso.
- Respaldos Postgres (`scripts/`, `backups/` ignorado por git); secretos solo
  por entorno (`.env` nunca commiteado); CORS restringido en producción.

## 3. Prácticas operativas

Secretos obligatorios en producción (`AUTH_JWT_SECRET`, `TOTP_ENCRYPTION_KEY`,
`BILLING_WEBHOOK_SECRET`), `AUTH_SECURE_COOKIES=true`, `ADMIN_MFA_REQUIRED`;
purga periódica de sesiones y eventos (`npm run purge`); auditorías `npm audit`
en CI; principio de mínimo privilegio en administración.

## 4. Gestión de incidentes

Contención → evaluación de alcance → notificación a titulares afectados sin
dilación indebida → reporte a la SIC cuando afecte datos personales →
corrección y lecciones aprendidas. [PENDIENTE: PLAN ESCRITO DE RESPUESTA CON
ROLES, PLANTILLAS Y CONTACTOS].

## 5. Limitaciones conocidas

Implementado: cabeceras duras en API/web. Pendiente del operador: TLS del
despliegue real (ver ejemplo en `DEPLOYMENT.md`), endurecimiento del hosting,
monitoreo/alertas y pruebas de penetración periódicas. Los dumps de respaldo
no se cifran solos (ver guía en `DEPLOYMENT.md`). Sin SLA de disponibilidad.
