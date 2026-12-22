# PROGRESO.md — Seguimiento de TAREA-COMPLETA.md

Cada bloque anota: qué se ha hecho, decisiones tomadas, qué queda pendiente y qué hay que preguntar al hospital.

## Bloque 0 — Punto de partida (22/12/2026)

- Trabajo anterior ya guardado y subido a GitHub (`b991b82`, rama `main` de `gonescarate/AsistPaci`).
- Estado inicial: **158 tests en verde**, `typecheck` sin errores, `lint` sin avisos.
- `.env` y `server/datos/` siguen en `.gitignore`.

**Decisiones**
- `CLAUDE.md` y `PLAN.md` no existen en el repositorio. Se trabaja con `TAREA-COMPLETA.md`, `MEMORIAL.md` y `AGENTS.md`.
  Las referencias al PLAN (fase 3: aprendizaje con las correcciones de los médicos) se interpretan como "guardar las correcciones
  para revisarlas a mano".
- `CUENTAS-Y-MEDICOS.md` queda sustituido por `TAREA-COMPLETA.md`; se deja en el repositorio solo como referencia.
- Node 24 incluye `crypto.argon2`: se usa para las contraseñas del personal sin dependencias nativas.
- Docker no está instalado en este ordenador (afecta al bloque 11).
