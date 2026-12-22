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
| `npm run typecheck` / `npm run lint` | Comprobación de tipos y lint |
| `npm run migrar` / `npm run seed` | Aplicar migraciones / cargar datos a mano |
| `npm run evals` | Escenarios de derivación con Claude de verdad (gasta créditos de la API) |
| `npm run importar-contenido -- archivo.json` | Cargar fichas de Nexus Health (ver `server/scripts/health-content.ejemplo.json`) |

## Estructura

- `src/app/` — pantallas (Expo Router).
- `src/logica/` — reglas compartidas: urgencias, derivación, menores, subespecialidades, reserva, seguros, Nexus Health.
- `server/db/migraciones/` — una migración por punto del MEMORIAL (`0002` = §1 … `0012` = §11).
- `server/api/` — API HTTP. `server/asistente/` — IA + reglas. `server/integrations/` — MyCare y SINA (simulados).
- `server/evals/` — escenarios de simulación (ES/EN). `tests/` — tests con `node:test`.

## Personal (pruebas)

Bandeja de gestores y panel ADMIN: desde "Acceso del personal", con los tokens `TOKEN_GESTOR_DEMO` / `TOKEN_ADMIN_DEMO` del `.env`
(por defecto `gestor-demo` / `admin-demo`; cámbialos).
