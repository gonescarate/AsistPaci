# CUENTAS-Y-MEDICOS.md — Cuentas de paciente, app del médico y conexión médico–paciente

Instrucciones para Claude Code. Léelo junto con CLAUDE.md, PLAN.md y MEMORIAL.md.
Explícale a Gonzalo cada paso de forma sencilla, en español. Es un proyecto real que ha pedido el hospital.

## Punto de partida (revisado el 22/12/2026)
- Expo SDK 58 + Expo Router, servidor Node con `node:sqlite`, 13 migraciones SQL propias, tests con `node:test`.
- 158 tests en verde, `tsc` y `expo lint` sin errores.
- Lo que falta y se construye aquí: el paciente no tiene cuenta (la sesión vive en memoria), el personal entra con tokens fijos
  de demo, no existe el rol MÉDICO, no hay calendario del médico ni registro de accesos (AuditLog), y CORS está abierto a `*`.

## Reglas
- Trabaja por **bloques** (A → F). Al terminar cada bloque: tests en verde, `npm run typecheck`, `npm run lint` y un **commit**.
- Mantén el estilo actual: migraciones SQL numeradas (`0014_…`), tests con `node:test`, textos en `src/i18n/textos.ts` (es y en).
- Antes de usar una librería de Expo, mira la documentación de la versión instalada (ver AGENTS.md) y instálala con `npx expo install`.
- Ningún dato personal real en tests, seeds ni logs.

---

## BLOQUE A — Cuentas de paciente con email
1. **Registro e inicio de sesión con email** mediante **código de 6 dígitos** enviado al correo (sin contraseña):
   el paciente escribe su email → recibe el código → lo introduce → queda dentro.
   - El código caduca a los 10 minutos, máximo 5 intentos, y se guarda solo su hash.
   - Límite de peticiones por email e IP para evitar abusos.
2. **Sesión**: token de acceso corto (15 min) y token de renovación (30 días) guardado en el dispositivo con `expo-secure-store`
   (en web, cookie `httpOnly`). Botón "Cerrar sesión" y cierre de sesión en todos los dispositivos.
3. **Envío de emails** con una interfaz `EnviadorEmail` y dos implementaciones:
   - `consola` (desarrollo): el email se imprime en la terminal del servidor y se ve en `/dev/emails` (solo en desarrollo).
   - `smtp` (producción): datos SMTP en `.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_REMITENTE`).
   Plantillas en es/en con el logo y los datos del hospital: código de acceso, solicitud recibida, cita confirmada,
   recordatorio 24 h antes, diagnóstico disponible ("Tu médico ha publicado información en la app", sin datos de salud en el email).
4. **Perfil del paciente**: nombre y apellidos, fecha de nacimiento, sexo, teléfono, idioma, DNI/NIE/pasaporte (opcional),
   nº de historia (opcional), alergias y medicación habitual (opcional), tipo de pago (privado / póliza de reembolso + aseguradora).
   DNI y teléfono cifrados (AES-256-GCM, clave `CLAVE_CIFRADO` en `.env`) y hash del DNI para buscar.
5. **Familiares a cargo** (menores o dependientes, como "Mi círculo" de MyCare): el titular añade perfiles a su cuenta y elige
   para quién es cada consulta. Sustituye el flujo actual "para otra persona" que vive en memoria.
6. **Consentimientos** guardados con versión y fecha: privacidad, tratamiento de datos de salud y, por separado y opcional,
   uso anonimizado para mejorar la IA. El paciente puede retirarlos.
7. **Mi cuenta** (nueva pestaña): mis datos, mis familiares, mis citas y solicitudes, mis conversaciones anteriores,
   mis documentos, "Información de mi médico" (solo diagnósticos/indicaciones APROBADOS por el médico), notificaciones,
   **descargar mis datos** (JSON) y **eliminar mi cuenta** (anonimiza los datos clínicos que el hospital deba conservar).
8. Todo lo que el paciente haga con sesión iniciada (chat, solicitudes, citas, documentos) queda ligado a su cuenta.
   Se puede usar el chat sin cuenta, pero para pedir cita hay que iniciar sesión (al final del chat, sin perder la conversación).
9. Tests: flujo completo del código, código caducado/incorrecto/agotado, límites de peticiones, renovación y cierre de sesión,
   cifrado, un paciente no puede ver datos de otro (probarlo en cada endpoint), familiares, exportar y eliminar cuenta.

## BLOQUE B — Personal con cuentas reales y roles
1. Sustituye los tokens fijos de demo por **cuentas del personal** con email y contraseña (argon2) + código por email en cada
   inicio de sesión (doble factor). Roles: `MEDICO`, `GESTOR`, `ADMIN`. Un médico está enlazado a su ficha de `profesional`.
2. El ADMIN da de alta al personal desde el panel (envía invitación por email para crear la contraseña) y puede desactivarlo.
3. Script `npm run crear-admin` para crear el primer administrador.
4. Sesiones del personal: caducan tras 30 minutos sin actividad.
5. CORS limitado a los orígenes de `.env` (`ORIGENES_PERMITIDOS`).
6. Tests de permisos por rol en todos los endpoints.

## BLOQUE C — Calendario y agenda del médico
1. **Horario de trabajo** de cada médico (días, horas, presencial/videollamada, duración de consulta) y **ausencias**
   (vacaciones, congresos). Editable por el propio médico y por ADMIN/GESTOR.
2. Los huecos se generan a partir del horario y las ausencias; desaparecen los huecos ficticios fijos.
3. Con `MODO_RESERVA=SOLICITUD`: el gestor, al confirmar una solicitud, elige un hueco del calendario del médico y se crea la cita.
   Con `AGENDA`: el paciente reserva directamente. En los dos casos la cita aparece en el calendario del médico al instante.
4. Cambiar y cancelar citas (paciente, gestor o médico), con email al paciente y hueco liberado.
5. Recordatorio automático por email 24 h antes (tarea programada en el servidor).
6. Tests: solapes, ausencias, zona horaria Europe/Madrid (incluido el cambio de hora), doble reserva simultánea, cancelaciones.

## BLOQUE D — App del médico
Misma base de código, **zona del médico** separada (`src/app/medico/`), con su propio inicio de sesión y diseño pensado para
el ordenador de la consulta (web) y también usable en tablet y móvil. Más adelante se podrá publicar como app aparte ("MPC Médicos")
con una variante de compilación de EAS; deja preparado `app.config.ts` para ello, sin compilar todavía.
1. **Hoy**: citas del día en orden, con hora, paciente, modalidad, motivo en una línea y prioridad del triaje. Botón para abrir la ficha.
2. **Calendario**: vista día / semana / mes; crear bloqueos; ver huecos libres.
3. **Mis pacientes**: lista de pacientes que tienen o han tenido cita con él, con buscador.
4. **Ficha del paciente** (solo pacientes con cita o solicitud asignada a ese médico):
   - Datos del paciente, edad, idioma, alergias y medicación declaradas, tipo de pago.
   - **Resumen del triaje** generado por la IA: motivo, evolución, intensidad, síntomas, señales de alarma descartadas,
     especialidad sugerida y por qué.
   - Conversación completa con el asistente (desplegable) y documentos adjuntos (ver y descargar).
   - **Hipótesis a valorar (no confirmadas)**, con botones Aprobar / Editar / Rechazar y "Enviar al paciente".
     Solo lo aprobado llega a la pestaña "Información de mi médico" del paciente, con aviso por email.
   - **Valorar la derivación**: "¿La derivación ha sido correcta?" Sí / No, debería ser… (alimenta el aprendizaje del PLAN, fase 3).
   - Notas privadas del médico (no visibles para el paciente).
   - Historial de citas anteriores del paciente con ese médico.
5. **Videollamada**: de momento un enlace configurable por cita (campo `enlace_video`); la integración real se decide con el hospital.
6. Tests de la API de la zona del médico y tests de pantallas principales.

## BLOQUE E — Seguridad y registro de accesos
1. Tabla **registro_acceso** (AuditLog): quién, rol, qué acción, qué paciente/entidad, cuándo, desde qué IP. Se registra cada vez
   que alguien del personal abre una ficha, una conversación o un documento.
2. Pantalla ADMIN "Registro de accesos" con filtros.
3. Regla: un médico solo ve pacientes con cita o solicitud asignada a él; un gestor ve solicitudes, pero no la conversación ni
   los documentos clínicos; ADMIN no ve datos clínicos salvo en el registro.
4. Cabeceras de seguridad, límite de tamaño y tipo de archivo en subidas, y validación con zod en todos los endpoints.
5. Tests: cada intento de acceso no permitido devuelve 403 y queda registrado.

## BLOQUE F — Pruebas de extremo a extremo y simulación completa
1. Instala **Playwright** y escribe pruebas E2E sobre la versión web:
   - Paciente: se registra con email (código leído de `/dev/emails`) → chatea → inicia sesión → pide cita.
   - Gestor: confirma la solicitud eligiendo hueco → el paciente ve la cita y recibe el email.
   - Médico: ve la cita en "Hoy" → abre la ficha → aprueba una hipótesis → el paciente la ve en su cuenta.
   - Seguridad: un médico intenta abrir un paciente que no es suyo → 403.
2. Script `npm run demo` que crea datos de demostración completos (5 pacientes con cuenta, citas en la semana, un médico, un gestor
   y un admin de prueba) e imprime los accesos, para enseñárselo al hospital.
3. GitHub Actions: tests, typecheck, lint y E2E en cada push.

---

## Para producción (no hacer todavía, solo dejarlo anotado en el README)
- Pasar de SQLite a PostgreSQL antes de que lo usen varios médicos a la vez (las migraciones deberán adaptarse).
- Servidor y base de datos alojados en la UE, copias de seguridad cifradas, dominio con HTTPS y SMTP con el dominio del hospital.
- Revisión del Delegado de Protección de Datos y de Juan Ferri antes de usar datos reales.
