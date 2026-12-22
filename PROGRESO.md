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

## Bloque 1 — Cuentas de paciente con email (22/12/2026)

**Hecho**
- Entrada sin contraseña: código de 6 cifras por email (caduca a los 10 min, 5 intentos, solo se guarda su hash HMAC),
  límites por email (5 cada 15 min) y por IP (20 cada 15 min). La respuesta no revela si el email ya tenía cuenta.
- Sesiones: acceso de 15 min + renovación de 30 días con rotación (el token usado deja de valer). En el móvil, la renovación
  se guarda en `expo-secure-store`; en la web, en cookie `httpOnly; SameSite=Lax; Path=/api/auth`. Cerrar sesión y cerrar en todos.
- Emails con `EnviadorEmail`: `consola` (terminal + `/dev/emails`, solo fuera de producción) y `smtp` (nodemailer, datos en `.env`).
  Plantillas es/en con marca y datos del hospital: código, solicitud recibida, cita confirmada/cambiada/cancelada, recordatorio,
  invitación del personal e "Información de tu médico". Ninguna lleva datos de salud.
- Perfil completo (titular) y familiares a cargo; DNI/NIE/pasaporte (con letra validada) y teléfono cifrados con AES-256-GCM
  (`CLAVE_CIFRADO`), hash HMAC del documento para buscar. También se cifra el teléfono de contacto de cada solicitud.
- Consentimientos con versión y fecha (privacidad, datos de salud y, aparte, mejora de la IA); se pueden retirar.
- Mi cuenta (pestaña nueva, sustituye a "Mis citas"): datos, familiares, citas y solicitudes, conversaciones, documentos, avisos,
  privacidad (descargar mis datos en JSON y eliminar la cuenta). Las descargas usan un enlace de un solo uso de 60 s.
- El chat funciona sin cuenta; la conversación se guarda con una clave secreta del dispositivo y se une a la cuenta al entrar.
  Pedir cita y las consultas sin síntomas exigen sesión; "Que me llamen" sigue funcionando sin cuenta.
- Servidor reorganizado en módulos (`server/api/rutas/*`) con un enrutador que declara el acceso de cada ruta,
  cabeceras de seguridad y CORS limitado a `ORIGENES_PERMITIDOS` (adelanto de los bloques 2 y 7).
- Tests: 180 en verde (códigos correcto/caducado/incorrecto/agotado, límites, renovación y cierre, cifrado, familiares,
  exportar/eliminar, descargas y que un paciente no ve datos de otro en cada endpoint). Recorrido completo probado en Edge.

**Decisiones**
- Eliminar la cuenta: se borran conversaciones, documentos, avisos y sesiones; se **anonimizan** el perfil y las solicitudes/citas
  (el hospital puede necesitar conservar el registro asistencial). Hay que confirmarlo con el DPD.
- Sin cuenta solo se pide la fecha de nacimiento de "otra persona" (necesaria para las reglas pediátricas del chat).
- Los datos personales en la bandeja del gestor (teléfono) se descifran solo al mostrarlos.

**Pendiente / preguntar al hospital**
- Plazo de conservación de solicitudes y citas tras eliminar una cuenta.
- Dominio y servidor SMTP para los emails reales.
