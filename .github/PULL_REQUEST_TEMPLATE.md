# Qué cambia y por qué

<!-- Un tema por PR. Enlaza issues: Closes #NNN -->

## Verificación

<!-- Marca lo corrido localmente (ver CONTRIBUTING.md / tests/README.md) -->

- [ ] `npm run typecheck` (api + web implicadas)
- [ ] `npm run test:unit`
- [ ] `npm run test:architecture` (si toca `apps/api`)
- [ ] `npm run test:sqlite`
- [ ] Stack vivo: regresión / humos / goldens / eval (indicar cuáles)
- [ ] Build del workspace tocado

## Riesgos y compatibilidad

<!-- Cambios de contrato/API, migraciones, needs-record de goldens, datos -->

- [ ] Sin secretos, tokens ni datos personales en el diff
- [ ] Docs actualizadas si cambió conducta visible
