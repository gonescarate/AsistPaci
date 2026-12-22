# MPC Hospital — asistente de pacientes

App (Expo) y servidor (Node + SQLite) adaptados al Hospital Memorial Publio Cordón según [MEMORIAL.md](MEMORIAL.md).
Los datos reales del hospital están en [memorial-datos.json](memorial-datos.json); pacientes, citas y huecos son ficticios.

## Puesta en marcha

1. Copia `.env.ejemplo` como `.env` y rellena `ANTHROPIC_API_KEY`.
2. Servidor: `npm run servidor` (crea la base de datos, aplica migraciones y carga los datos la primera vez).
3. App: `npm start` y abre en el móvil, emulador o navegador.

## Comandos

| Comando | Para qué |
|---|---|
| `npm test` | Todos los tests (migraciones, seed, reglas, API, integraciones, escenarios) |
| `npm run cobertura` | Tests con informe de cobertura |
| `npm run construir-servidor` / `npm run copia-seguridad` | Servidor para producción / copias cifradas (ver docs/DESPLIEGUE.md) |
| `npm run e2e` | Pruebas de extremo a extremo en la web con Playwright (API de pruebas y web exportada) |
| `npm run demo` | Datos de demostración ficticios (personal, pacientes, citas) e imprime los accesos |
| `npm run crear-admin -- --email … --nombre "…"` | Crear el primer administrador (le llega un enlace para su contraseña) |
| `npm run typecheck` / `npm run lint` | Comprobación de tipos y lint |
| `npm run migrar` / `npm run seed` | Aplicar migraciones / cargar datos a mano |
| `npm run evals` | Escenarios de derivación con Claude de verdad (gasta créditos de la API) |
| `npm run importar-contenido -- archivo.json` | Cargar fichas de Nexus Health (ver `server/scripts/health-content.ejemplo.json`) |

## Documentación (carpeta `docs/`)

- [RESUMEN-PROYECTO.md](docs/RESUMEN-PROYECTO.md) — una página para dirección.
- [MANUAL-MEDICOS.md](docs/MANUAL-MEDICOS.md), [MANUAL-GESTORES.md](docs/MANUAL-GESTORES.md), [MANUAL-PACIENTES.md](docs/MANUAL-PACIENTES.md).
- [PROTECCION-DATOS.md](docs/PROTECCION-DATOS.md) — **borrador** para el DPD y Juan Ferri.
- [PREGUNTAS-HOSPITAL.md](docs/PREGUNTAS-HOSPITAL.md) — lo que falta por decidir.
- [DESPLIEGUE.md](docs/DESPLIEGUE.md) — cómo ponerlo en producción.
- [PROGRESO.md](PROGRESO.md) — qué se ha hecho, bloque a bloque, e informe final.

## Estructura

- `src/app/` — pantallas (Expo Router).
- `src/logica/` — reglas compartidas: urgencias, derivación, menores, subespecialidades, reserva, seguros, Nexus Health.
- `server/db/migraciones/` — una migración por punto del MEMORIAL (`0002` = §1 … `0012` = §11).
- `server/api/` — API HTTP. `server/asistente/` — IA + reglas. `server/integrations/` — MyCare y SINA (simulados).
- `server/evals/` — escenarios de simulación (ES/EN). `tests/` — tests con `node:test`.

## Personal (pruebas)

- Zona del personal: `/staff` (gestores y ADMIN). App del médico: `/medico`. Entran con email, contraseña y un código por email.
- Para enseñar la app: `npm run demo` crea personal y pacientes ficticios e imprime los accesos (contraseña de demo común).
  Los códigos se ven en la consola del servidor o en `/dev/emails?para=EMAIL` (solo fuera de producción).
- GitHub Actions (`.github/workflows/ci.yml`) pasa tests, typecheck, lint y E2E en cada push.
