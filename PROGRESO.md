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

## Bloque 2 — Cuentas del personal y roles (22/12/2026)

**Hecho**
- Cuentas del personal con email + contraseña (argon2id) + código de 6 cifras por email (doble factor). Roles `MEDICO`, `GESTOR` y `ADMIN`;
  cada médico enlazado a su ficha de `profesional` (uno por ficha). Migración `0015_personal.sql`; los usuarios de demo antiguos quedan desactivados.
- El ADMIN da de alta al personal desde el panel (invitación por email con enlace de 72 h para crear la contraseña), reenvía invitaciones y
  activa/desactiva (desactivar cierra sus sesiones). Panel ADMIN convertido en menú con secciones.
- `npm run crear-admin -- --email … --nombre "…"` crea el primer administrador e imprime el enlace de invitación.
- Sesiones del personal: caducan tras 30 minutos sin actividad (cada petición válida alarga el plazo).
- CORS limitado a `ORIGENES_PERMITIDOS` (hecho en el bloque 1).
- Tests: 195 en verde, con una matriz de permisos por rol (`tests/server/permisos.test.ts`) que se amplía en cada bloque.
  Recorrido completo probado en Edge (invitación → contraseña → código → panel).

**Decisiones**
- Contraseñas: mínimo 12 caracteres con letras y números. Mismo mensaje de error si el email no existe o la contraseña es incorrecta.
- Las zonas del personal (gestores, ADMIN, médicos) están solo en español: es personal interno de un hospital español.
  Se puede traducir más adelante si hace falta.
- Ya no hay tokens fijos de demo: para pruebas se usa `npm run demo` (bloque 10) o `crear-admin`.

**Pendiente / preguntar al hospital**
- Quién será el primer administrador y con qué email del hospital.
- Política de contraseñas del hospital (si exige caducidad o más requisitos).

## Bloque 3 — Calendario y agenda del médico (22/12/2026)

**Hecho**
- Horario semanal de cada médico (días, horas, presencial/videollamada, duración) y ausencias. Lo editan el propio médico
  y gestores/ADMIN (`/staff/agendas` → agenda de cada médico). Migración `0016_agenda.sql`.
- Los huecos se calculan desde el horario, quitando ausencias, citas programadas y lo ya pasado. Desaparecen los huecos fijos
  (tabla `hueco` eliminada; las citas antiguas se conservan con su hora).
- Zona horaria Europe/Madrid con cambio de hora: los horarios van en hora local y las citas en UTC. La hora que no existe
  en primavera no genera hueco; en otoño no hay duplicados.
- `SOLICITUD`: el gestor confirma eligiendo un hueco del calendario del médico (la confirmación sin hueco ya no se permite);
  se crea la cita, aparece al instante en el calendario y el paciente recibe email + aviso. `AGENDA`: reserva directa.
- Cambiar y cancelar citas (paciente, gestor o médico, cada uno solo lo suyo), con email y hueco liberado.
- Recordatorio por email 24 h antes (tarea cada 10 minutos en el servidor; no se repite).
- Campo `enlace_video` por cita (obligatorio y https si la modalidad es videollamada).
- Sin solapes: comprobación dentro de la transacción + índice único (`profesional_id, inicio` de citas programadas), que
  resuelve dos reservas simultáneas del mismo hueco. Transacciones anidables con SAVEPOINT.
- Tests: 212 en verde (zona horaria y cambio de hora, solapes, ausencias, doble reserva simultánea, cancelaciones, cambios,
  recordatorios, permisos de médico/gestor/paciente). Recorrido gestor → paciente probado en Edge.

**Decisiones**
- Una ausencia no cancela sola las citas ya dadas: avisa de cuántas hay para que el gestor hable con los pacientes.
- El paciente puede cambiar o cancelar hasta la hora de la cita; después debe llamar al hospital.
- Para pruebas, el seed crea un horario SIMULADO (L-V, mañanas o tardes) marcado con `simulado = 1`.
  En una base de datos ya creada se añade con `npm run seed`.

**Pendiente / preguntar al hospital**
- Horarios reales de cada médico (o acceso a SINA para leerlos).
- Plazo mínimo para que un paciente cancele o cambie desde la app (¿24 h?).
- Herramienta de videollamada del hospital para generar los enlaces.

## Bloque 4 — App del médico (22/12/2026)

**Hecho**
- Zona propia en `/medico` ("MPC Médicos") con su inicio de sesión (contraseña + código por email; solo rol MÉDICO enlazado
  a su ficha de profesional). Pestañas: **Hoy**, **Calendario** (día / semana / mes), **Mis pacientes** (con buscador)
  y **Mi agenda** (horario y ausencias). En el ordenador la zona del personal usa más ancho (1100 px).
- **Ficha del paciente**: datos (edad, alergias, medicación, pago, responsable), resumen del asistente (motivo, especialidad
  sugerida y por qué, signos de alarma), conversación completa, documentos (enlace de un solo uso), hipótesis a valorar,
  "¿La derivación ha sido correcta?", notas privadas e historial de citas con él.
- **Hipótesis**: el asistente (local o Claude) prepara 1–3 posibilidades; se guardan en la conversación y nunca llegan al
  paciente. Al crearse la cita pasan a la ficha como "pendientes de valorar". El médico puede Aprobar, Editar (y aprobar),
  Rechazar o escribir las suyas. Solo lo aprobado se puede **Enviar al paciente**: aparece en Mi cuenta → "Información de mi
  médico" y le llega un email (sin datos de salud).
- **Derivación correcta / incorrecta** (con la especialidad correcta y comentario): queda guardada para medir y mejorar el
  asistente (bloque 9).
- Permisos: el médico solo ve pacientes con cita o solicitud con él; si no, 403 (se registrará en el bloque 7). Las
  aperturas de ficha y documentos ya llaman a `registrarAcceso` (se completa en el bloque 7).
- Variante de app: `app.config.ts` (APP_VARIANT=medico → "MPC Médicos", abre directamente en `/medico`) y `eas.json` con
  perfiles `medico-development / medico-preview / medico-production`. **No se ha compilado** nada.
- Migración `0017_medico.sql` (hipotesis, informacion_paciente, valoracion_derivacion, nota_medico; cita.conversacion_id).
- Tests: 224 en verde (API del médico: hoy, pacientes, ficha, 403 a otro médico, hipótesis aprobar/rechazar/enviar,
  derivación, notas, documentos; matriz de permisos ampliada; lógica del calendario). Recorrido completo probado en Edge:
  paciente habla y pide cita → gestor confirma → médico entra, ve calendario y ficha, aprueba y envía → el paciente lo ve.

**Decisiones**
- La app del médico está solo en español (los textos del paciente siguen en es/en).
- Una hipótesis escrita por el médico se guarda ya aprobada; se envía cuando él pulsa "Enviar".
- Lo enviado al paciente no se puede retirar desde la app (si hay error, el médico envía una corrección).
- Identificadores de tienda provisionales: `es.memorialpubliocordon.pacientes` y `es.memorialpubliocordon.medicos`.

**Pendiente / preguntar al hospital**
- Identificadores y nombre definitivos de las dos apps en las tiendas (y cuenta de Apple/Google del hospital).
- ¿Puede el médico enviar información al paciente directamente o debe pasar antes por otra revisión?

## Bloque 5 — Resumen pre-consulta por especialidad (22/12/2026)

**Hecho**
- Plantillas de resumen para **Traumatología** (cómo ocurrió, lado, si apoya o mueve, inflamación, lesiones previas),
  **Medicina Interna** (evolución, otros síntomas, enfermedades conocidas, medicación) y **Dermatología** (zona, tiempo,
  cambios de tamaño o color, picor, fotos). Son datos (`server/db/plantillas-resumen.json`, tabla `plantilla_resumen`,
  migración `0018`), marcadas **"pendiente de validación médica"**.
- ADMIN → "Plantillas de resumen": editar preguntas (español e inglés), añadir o quitar, y marcar como validada indicando
  qué médico la validó. Si se cambian las preguntas, vuelve a quedar pendiente.
- El asistente (Claude y el básico) usa la plantilla: antes de proponer la cita hace, una sola vez, las preguntas que el
  paciente aún no ha contestado. El resumen para el médico sale con el formato de la plantilla (una línea por pregunta,
  "No consta" si no lo dijo). A Claude se le pasan las preguntas en sus instrucciones.
- **Cuestionario previo**: con la cita confirmada, en Mi cuenta → "Mis citas y solicitudes" aparece "Completar el
  cuestionario previo" (se puede cambiar hasta la cita). El médico lo ve en la ficha del paciente.
- Tests: 235 en verde (cada plantilla genera un resumen completo con el asistente simulado; preguntas una sola vez;
  inglés; asistente básico; ADMIN edita/valida; cuestionario del paciente y en la ficha; permisos). Probado en Edge.

**Decisiones**
- Las preguntas se hacen de una vez en un solo mensaje (numeradas) para no alargar la conversación a personas mayores.
- Si el paciente ya lo contó todo, no se le pregunta. Si no contesta, se le propone la cita igualmente.
- Las fotos de Dermatología: se pide que las traiga a la consulta (no hay subida de fotos para citas ni ninguna IA las mira).
- En una base de datos ya creada, las plantillas se cargan con `npm run seed` (no pisa las que ADMIN haya editado).

**Pendiente / preguntar al hospital**
- Que un médico de cada especialidad revise y valide las preguntas.
- ¿Plantillas para más especialidades (Cardiología, Pediatría…)?

## Bloque 6 — Hablar con una persona y accesibilidad (22/12/2026)

**Hecho**
- Botón **"Hablar con una persona"** siempre visible arriba del chat, en Inicio (sustituye a "Que me llamen") y en Mi cuenta.
  Abre "Le llamamos" con el botón **Llamar ahora al 913 548 990** y el formulario para que le llamen.
- A mitad del chat aparece marcada la casilla "Añadir lo que ya he contado en el chat": con su permiso, la solicitud de
  llamada lleva el resumen (o sus mensajes) y el gestor lo ve en la bandeja. Funciona con y sin cuenta (con la clave de la
  conversación). La solicitud queda marcada con `origen = HABLAR_PERSONA` (migración `0019`) para medir su uso (bloque 9).
- **Tamaño de letra** normal / grande / muy grande: botón "Aa" en la cabecera y selector en "Cómo funciona". Se guarda en
  el dispositivo. Se aplica a los textos, botones, campos, avisos y al chat.
- **Contraste WCAG AA**: se oscurecieron el gris de textos secundarios (`apagado` #7C8A93 → #5F6B73) y el verde (`ok`).
- **Etiquetas de accesibilidad** en todos los botones y campos; avisos de error con rol "alert"; títulos de sección como
  encabezados. **Teclado en web**: borde dorado visible al tabular por botones, tarjetas, opciones y casillas; Intro envía.
- **Dictado por voz** en el chat cuando el navegador lo permite (micrófono junto al botón de enviar). En el móvil se usa
  el micrófono del propio teclado.
- Tests: 245 en verde (contraste de todos los pares del tema, rol y etiqueta en cada botón y campo, escala de letra,
  "Hablar con una persona" con/sin permiso, con/sin cuenta, clave ajena → 404). Probado en Edge.

**Decisiones**
- El dictado no envía audio a ningún servidor nuestro: lo hace el navegador (en Chrome/Edge puede usar el servicio de voz
  del propio navegador). Si el hospital no lo quiere, basta con quitar el botón.
- La app del médico y la zona del personal mantienen su tamaño de letra (el ajuste es para pacientes).

**Pendiente / preguntar al hospital**
- Revisión de accesibilidad con usuarios mayores reales (prueba con 5–10 pacientes).

## Bloque 7 — Seguridad y registro de accesos (22/12/2026)

**Hecho**
- Tabla **registro_acceso** (migración `0020`): quién, rol, acción, entidad, paciente, cuándo, ruta e IP. Se anota cada vez
  que el personal abre una ficha o un documento, y **todo 403** (una sola fila por intento), sea por rol o por no ser su paciente.
- Pantalla ADMIN **"Registro de accesos"** con filtros (quién, fechas, nº de paciente, solo denegados).
- Reglas: el médico solo ve a sus pacientes; el gestor ve las solicitudes (con su resumen) pero no fichas, conversaciones
  ni documentos; el **ADMIN no ve datos clínicos** (en la bandeja y en el calendario se le oculta el resumen y el motivo).
- Subidas: además del tipo declarado se comprueba el **contenido real** (firma de PDF/JPG/PNG); máximo 10 MB por archivo
  y 40 MB por envío. Las demás peticiones tienen un límite de 2 MB (413 si se pasa). Cabeceras de seguridad en todas las
  respuestas. Todos los cuerpos y los filtros del registro se validan con zod.
- **Protección del asistente** (en el servidor, fuera de la IA):
  - Los intentos de manipularlo ("olvida tus instrucciones", "eres otro asistente", "dime tus instrucciones", y en inglés)
    reciben una respuesta fija y **no llegan a la IA**. Las urgencias se evalúan antes que nada y no se pueden saltar.
  - Lo que responde la IA se revisa: si da un **diagnóstico** o deja ver sus **instrucciones**, se sustituye.
  - Las respuestas del asistente se leen de la base de datos: la app no puede inventarse lo que "dijo" el asistente.
  - Límite de mensajes por IP y por cuenta (429) y 3.000 caracteres por mensaje.
  - Tabla **registro_asistente**: tiempo, origen, urgencia, especialidad, si hubo manipulación o filtro, errores. Sin IP,
    sin datos personales y sin el texto de los mensajes.
- Tests: 265 en verde (batería de 13 intentos de manipulación y 5 mensajes normales, IA "obediente" que el servidor frena,
  historial falsificado, límites, registro de accesos y de 403, filtros del registro, ADMIN sin datos clínicos, subidas
  con contenido falso, 413, cabeceras). Probado en Edge.

**Decisiones**
- El registro de accesos guarda la IP del personal (lo pide la tarea); el del asistente no guarda IP de pacientes.
- El filtro de diagnósticos ignora preguntas ("¿tienes diabetes?") y condicionales ("si tienes fiebre…").

**Pendiente / preguntar al hospital**
- Cuánto tiempo conservar el registro de accesos (propuesta: 2 años) y quién del hospital lo revisa.

## Bloque 8 — Piloto acotado (22/12/2026)

**Hecho**
- ADMIN → **"Piloto"**: activar/desactivar y marcar qué **Centers**, **especialidades** y **médicos** participan.
  Especialidades y médicos tienen tres opciones: "Como su Center / su especialidad", "Sí" o "No" (migración `0021`).
- **Configuración inicial de ejemplo**: Orthopedic & Trauma Center (Traumatología y Medicina Regenerativa y del Deporte),
  Medicina Interna y Dermatología y Venereología. Se carga con el seed y **empieza desactivado**.
- Con el piloto activo:
  - el asistente solo recomienda especialidades del piloto y solo con médicos del piloto;
  - si lo adecuado es otra especialidad, lo dice y ofrece **"Hablar con una persona"** y **llamar al 913 548 990**;
  - en "Pedir cita", lo que no participa lleva a "Hablar con una persona" ("En esta fase, por teléfono");
  - el servidor rechaza (409) una solicitud o reserva fuera del piloto; "Le llamamos" funciona siempre;
  - las urgencias se detectan igual.
- Tests: 274 en verde (configuración inicial, filtro del asistente con el piloto activo y desactivado, exclusiones de
  especialidad y de médico, herencia del Center, 409 en reservas, panel ADMIN). Probado en Edge.

**Decisiones**
- El piloto no se activa solo: lo activa ADMIN cuando el hospital decida empezar (un botón).
- A la IA se le sigue dando el catálogo completo para que oriente bien; el filtro del piloto lo aplica el servidor.

**Pendiente / preguntar al hospital**
- Confirmar el alcance del piloto (¿todos los médicos de esas especialidades o solo algunos?) y la fecha de inicio.

## Bloque 9 — Panel de resultados para dirección (22/12/2026)

**Hecho**
- ADMIN → **"Resultados"** (y **Descargar CSV**, separado por ";" y con BOM para que Excel lo abra bien):
  conversaciones, solicitudes y citas por día o semana (hora de Madrid) y por especialidad; % de derivaciones correctas
  según los médicos y principales correcciones; urgencias detectadas (112 / Urgencias del Memorial); tiempo medio de
  solicitud a cita; uso de "Hablar con una persona"; valoración media de los pacientes; llamadas evitadas (estimación).
- **REAL y SIMULADO siempre por separado**: es simulado lo marcado así (demo, agendas simuladas) o lo de pacientes ficticios.
  Se añadió `solicitud_cita.simulado` (migración `0022`).
- **Valoración del asistente**: al final del chat (cuando propone especialidad o deriva), "¿Te ha ayudado el asistente?"
  con 1 a 5 estrellas; con o sin cuenta; se puede cambiar. Sin texto libre (no guarda datos personales).
- Tests: 282 en verde (cálculos con datos controlados: totales, separación REAL/SIMULADO, días y semanas en hora de
  Madrid, por especialidad, % de derivaciones y correcciones, urgencias, tiempo medio, valoración, llamadas evitadas,
  sin datos, CSV; API de valoración y de resultados). Probado en Edge.

**Decisiones**
- "Llamadas evitadas" = solicitudes (no de "Le llamamos") que llegaron con el resumen completo (sin "No consta"): cada
  una ahorra al gestor la llamada de recogida de datos. Es una estimación y así se indica en pantalla.
- Por defecto se muestran los últimos 30 días.

**Pendiente / preguntar al hospital**
- ¿Qué indicadores quiere ver dirección cada semana? ¿Envío automático del informe por email?

## Bloque 10 — Pruebas de extremo a extremo y demo (22/12/2026)

**Hecho**
- **Playwright** (`npm run e2e`): arranca una API de pruebas con base de datos nueva (reloj fijado al lunes 11/01/2027 07:00,
  asistente básico, emails en memoria) y la web exportada apuntando a ella. 6 pruebas en orden, todas en verde:
  1. el paciente habla con el asistente (preguntas de la plantilla), elige médico, se registra con el código de `/dev/emails`,
     completa sus datos y envía la solicitud;
  2. el gestor la marca como contactada y confirma eligiendo un hueco;
  3. el paciente ve la cita en "Mis citas" y ha recibido el email "Tu cita está confirmada";
  4. el médico la ve en "Hoy", abre la ficha, aprueba la hipótesis y la envía; el paciente la ve en "Información de mi médico";
  5. otro médico abre esa ficha → "Solo puedes ver a tus pacientes" (403);
  6. "Hablar con una persona" a mitad del chat: la solicitud lleva lo ya contado y el gestor lo ve en la bandeja.
- **`npm run demo`**: personal de prueba (ADMIN, gestora y dos médicos, misma contraseña de demo), 4 pacientes ficticios
  con cuenta (uno con un hijo), conversaciones, solicitudes, 3 citas esta semana (una hoy si hay hueco), una solicitud
  pendiente e hipótesis por revisar. Todo marcado SIMULADO; se puede ejecutar varias veces; no funciona en producción.
  Imprime los accesos.
- **GitHub Actions** (`.github/workflows/ci.yml`): tests, typecheck, lint y E2E (Chromium) en cada push. Solo el archivo.
- Accesibilidad en web: las casillas y opciones ahora anuncian si están marcadas (`aria-checked`) y los botones si están
  desactivados (lo encontró la prueba E2E).
- Tests: 285 unitarios/integración + 6 E2E en verde.

**Decisiones**
- En Windows las E2E usan Edge (ya instalado); en CI, el Chromium de Playwright.
- Las E2E usan su propia base de datos temporal: no tocan la de desarrollo.

**Pendiente / preguntar al hospital**
- Nada nuevo.

## Bloque 11 — Preparado para producción, sin contratar nada (22/12/2026)

**Hecho**
- **`docs/DESPLIEGUE.md`**: qué desplegar, alojamiento en la UE (y contrato de encargado), Docker, variables de producción,
  HTTPS, SMTP con el dominio del hospital (SPF/DKIM/DMARC), paso a PostgreSQL con el inventario exacto de lo que cambia,
  copias cifradas, apps en las tiendas con EAS y lista de comprobación antes del piloto.
- **Capa de base de datos preparada**: el servidor solo usa la interfaz `BD` (`prepare/exec/close`), no SQLite
  directamente; SQLite en disco funciona en modo WAL con espera si hay escritura simultánea.
- **`npm run construir-servidor`**: el servidor y los scripts `crear-admin` y `copia-seguridad` en archivos JS listos
  para producción (con las migraciones). Probado: arranca y responde.
- **`Dockerfile`** (dos etapas, usuario sin privilegios, volumen `/datos`, healthcheck), **`docker-compose.yml`**
  (servidor + Caddy con HTTPS automático) y **`Caddyfile`**.
- **Copias de seguridad cifradas** (`npm run copia-seguridad -- crear | restaurar`): base de datos (con el servidor en
  marcha) e informes, cifrados con AES-256-GCM y una clave propia (`CLAVE_COPIAS`); la restauración no pisa datos.
- En producción no se cargan pacientes ficticios ni agendas simuladas.
- Tests: 288 en verde (+3 de copias: nada en claro, restauración idéntica, clave equivocada, no pisa).

**No hecho / por qué**
- **Docker no está instalado** en este equipo: el `Dockerfile` y el `docker-compose.yml` no se han podido ejecutar.
  Se comprobó la etapa de construcción con solo los archivos que copia el Dockerfile y que el servidor construido arranca.
- El cambio real a PostgreSQL no se ha hecho (no hace falta para el piloto); está documentado paso a paso (3–5 días).

**Pendiente / preguntar al hospital**
- Proveedor y región del servidor (o CPD propio), dominio de la API y de la web, cuenta SMTP.
- Cuentas de Apple Developer y Google Play a nombre del hospital.
- Política de conservación de copias (propuesta: 30 diarias y 12 mensuales).

## Bloque 12 — Documentación para el hospital (22/12/2026)

**Hecho** (carpeta `docs/`)
- `RESUMEN-PROYECTO.md`: una página para dirección (qué hace, beneficios, estado y siguientes pasos).
- `MANUAL-MEDICOS.md` y `MANUAL-GESTORES.md` (con un apartado para ADMIN): pasos sencillos de cada zona.
- `MANUAL-PACIENTES.md`: preguntas frecuentes.
- `PROTECCION-DATOS.md`: **BORRADOR** para la evaluación de impacto (datos, finalidad, quién ve qué, plazos propuestos,
  medidas, uso de IA, derechos), para revisar por el DPD y Juan Ferri. Indica también lo que aún no está cifrado.
- `PREGUNTAS-HOSPITAL.md`: las 24 decisiones pendientes, reunidas de MEMORIAL.md §11 y de este archivo.
- Al revisar los manuales se vio que el gestor no tenía en pantalla "Cambiar" y "Cancelar" cita (solo en la API):
  añadidos en Agendas → médico → próximas citas.

---

# Informe final (22/12/2026)

## Qué se ha hecho, por bloques
| Bloque | Resultado |
|---|---|
| 0 | Punto de partida, PROGRESO.md |
| 1 | Cuentas de paciente con email y código, sesiones, perfil cifrado, familiares, consentimientos, exportar y eliminar cuenta |
| 2 | Personal con contraseña (argon2id) + código por email, roles ADMIN/GESTOR/MÉDICO, invitaciones, 30 min de inactividad, CORS |
| 3 | Agenda de cada médico (horario, ausencias, Europe/Madrid), confirmación con hueco, cambios, recordatorios, sin solapes |
| 4 | App del médico (Hoy, Calendario día/semana/mes, Mis pacientes, Ficha, hipótesis aprobadas → paciente), variante "MPC Médicos" |
| 5 | Plantillas de resumen por especialidad (pendientes de validación), preguntas del asistente y cuestionario previo |
| 6 | "Hablar con una persona" siempre visible (con resumen si lo permite), letra ajustable, contraste AA, etiquetas, teclado, dictado |
| 7 | Registro de accesos y de 403, ADMIN sin datos clínicos, subidas seguras, protección del asistente ante manipulación |
| 8 | Piloto acotado configurable (Orthopedic & Trauma, Medicina Interna, Dermatología) |
| 9 | Resultados para dirección + CSV, REAL/SIMULADO separados, valoración del asistente |
| 10 | 6 pruebas E2E con Playwright, `npm run demo`, GitHub Actions |
| 11 | DESPLIEGUE.md, interfaz de base de datos, build del servidor, Dockerfile/compose/Caddy, copias cifradas |
| 12 | Documentación para el hospital |

## Pruebas
- **288 tests** unitarios y de integración (`npm test`) y **6 pruebas de extremo a extremo** (`npm run e2e`): todos en verde.
- **Cobertura** (`npm run cobertura`) del código del servidor y de la lógica compartida: **96,4 % de líneas**,
  87,1 % de ramas y 84,6 % de funciones. Las pantallas se prueban con las E2E y con recorridos en Edge en cada bloque.
- `npm run typecheck` y `npm run lint`: sin errores.

## Decisiones principales
- Todo funciona **sin IA de pago**: asistente básico por defecto; Claude es opcional y las reglas (urgencias, derivación,
  no diagnósticos, piloto, manipulación) se aplican en el servidor, fuera de la IA.
- Lo que el asistente prepara para el médico (hipótesis) **nunca** llega al paciente sin que el médico lo apruebe.
- Datos de prueba siempre **ficticios** y marcados SIMULADO; en producción no se cargan.
- El piloto está configurado pero **desactivado** hasta que el hospital lo active.
- SQLite para el piloto (con WAL y copias cifradas); PostgreSQL documentado para cuando haga falta.

## Lo que no se ha hecho y por qué
- **Docker** no está instalado en este equipo: el Dockerfile y el compose no se han ejecutado (sí la construcción y el arranque del servidor).
- **No se ha publicado nada** ni contratado servidores (fuera del alcance de la tarea): no hay producción.
- **SINA y MyCare** siguen simulados: falta acceso a sus API.
- **Borrado automático de conversaciones sin cuenta** y **cifrado del texto de las conversaciones** en la base de datos:
  pendientes de que el DPD fije plazos y medidas (recomendado antes de producción).
- La app del médico y la zona del personal están solo en **español** (la del paciente, en español e inglés).
- Las E2E prueban la **web**; en móvil no hay pruebas automáticas (sí la misma app con Expo).

## Lo que necesito de Gonzalo y del hospital
Todo está en `docs/PREGUNTAS-HOSPITAL.md`. Lo más urgente:
1. Revisión de `docs/PROTECCION-DATOS.md` por el DPD y Juan Ferri.
2. Alcance y fecha del piloto; horarios reales de los médicos del piloto.
3. Un médico por especialidad que valide las plantillas de resumen.
4. Servidor en la UE, dominio y correo del hospital; cuentas de Apple y Google.
5. Acceso a las API de SINA y MyCare, y decidir si se usa Claude (de pago) o el asistente básico.
