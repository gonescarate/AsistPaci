# TAREA-COMPLETA.md — Todo lo que hay que construir (para Claude Code)

Este archivo reúne y SUSTITUYE a CUENTAS-Y-MEDICOS.md. Léelo junto con CLAUDE.md, PLAN.md y MEMORIAL.md.
Proyecto real pedido por el Hospital Memorial Publio Cordón. El propietario (Gonzalo) no programa:
cuando le hables, hazlo en español y de forma sencilla.

## Cómo trabajar en esta tarea
- **Trabaja de forma autónoma** y sigue los bloques en orden (0 → 12). Puedes tardar lo que haga falta.
- **Solo pregunta a Gonzalo** cuando haya una decisión que no puedas tomar tú (algo del hospital, algo que cueste dinero o algo
  irreversible). Si dudas entre dos opciones técnicas razonables, elige la más sencilla y segura, apúntala en `PROGRESO.md` y sigue.
- **Al terminar cada bloque**: tests en verde, `npm run typecheck`, `npm run lint`, commit con mensaje claro, y actualiza `PROGRESO.md`
  (qué has hecho, qué decisiones tomaste, qué queda pendiente y qué hay que preguntar al hospital). Después continúa con el siguiente
  bloque sin esperar, salvo que necesites una respuesta.
- Si un bloque se bloquea por algo externo, déjalo preparado con una versión simulada, apúntalo en `PROGRESO.md` y pasa al siguiente.
- Mantén el estilo actual del proyecto: migraciones SQL numeradas (`0014_…`), tests con `node:test`, textos en `src/i18n/textos.ts` (es y en),
  Expo Router en `src/app/`. Antes de usar una librería de Expo, mira la documentación de la versión instalada (AGENTS.md) y usa `npx expo install`.
- **Ningún dato personal real** en tests, seeds, demos ni logs. Todo lo de prueba es ficticio.

## Lo que NO hay que hacer en esta tarea
- **IA de pago**: no hace falta clave de Anthropic. Todo debe funcionar y probarse con el asistente en modo local/simulado.
  La conexión real con la IA, la elección del modelo y su coste se harán al final, en otra tarea.
- Publicar en App Store o Google Play, contratar servidores o cualquier cosa que cueste dinero.
- Entrenar un modelo propio (PLAN fase 4) ni automejora automática (se deja manual).
- Que la IA interprete radiografías, TAC o fotos (solo se adjuntan para el médico).
- Reserva directa de huecos más allá de lo que ya existe (el modo principal es SOLICITUD, como trabaja hoy el hospital).
- Copiar funciones de MyCare (gestión de citas, informes, pagos): se enlaza a MyCare.
- Pagos dentro de la app ni videollamada propia (solo un enlace por cita).

---

## BLOQUE 0 — Punto de partida
1. Haz commit de todo el trabajo actual (no hay nada guardado desde el commit inicial).
2. Ejecuta tests, typecheck y lint y anota el resultado en `PROGRESO.md` (al revisarlo el 22/12/2026: 158 tests en verde).
3. Asegúrate de que `.env` y `server/datos/` siguen en `.gitignore`.

## BLOQUE 1 — Cuentas de paciente con email
1. **Registro e inicio de sesión con email** con **código de 6 dígitos** enviado al correo (sin contraseña).
   El código caduca a los 10 minutos, máximo 5 intentos, se guarda solo su hash, y hay límite de peticiones por email e IP.
2. **Sesión**: token de acceso corto (15 min) y de renovación (30 días), guardado con `expo-secure-store` (en web, cookie `httpOnly`).
   Cerrar sesión y cerrar sesión en todos los dispositivos.
3. **Emails** con una interfaz `EnviadorEmail` y dos implementaciones:
   `consola` (desarrollo: el email sale en la terminal y en `/dev/emails`, solo en desarrollo) y `smtp` (producción, datos en `.env`).
   Plantillas es/en con logo y datos del hospital: código de acceso, solicitud recibida, cita confirmada, recordatorio 24 h antes,
   y "Tu médico ha publicado información en la app" (sin datos de salud dentro del email).
4. **Perfil**: nombre y apellidos, fecha de nacimiento, sexo, teléfono, idioma, DNI/NIE/pasaporte (opcional), nº de historia (opcional),
   alergias y medicación habitual (opcional), tipo de pago (privado / póliza de reembolso + aseguradora).
   DNI y teléfono cifrados (AES-256-GCM, clave `CLAVE_CIFRADO` en `.env`) y hash del DNI para buscar.
5. **Familiares a cargo** (menores o dependientes, como "Mi círculo" de MyCare): el titular añade perfiles y elige para quién es cada
   consulta. Sustituye el flujo actual "para otra persona" que vive en memoria.
6. **Consentimientos** con versión y fecha: privacidad, datos de salud y, aparte y opcional, uso anonimizado para mejorar la IA. Se pueden retirar.
7. **Mi cuenta** (pestaña nueva): mis datos, mis familiares, mis citas y solicitudes, mis conversaciones, mis documentos,
   "Información de mi médico" (solo lo APROBADO por el médico), notificaciones, **descargar mis datos** (JSON) y **eliminar mi cuenta**
   (anonimiza lo que el hospital deba conservar).
8. Con sesión iniciada, todo (chat, solicitudes, citas, documentos) queda ligado a la cuenta. El chat se puede usar sin cuenta,
   pero para pedir cita hay que iniciar sesión al final, sin perder la conversación.
9. Tests: códigos (correcto, caducado, incorrecto, agotado), límites, renovación y cierre de sesión, cifrado, familiares, exportar y eliminar,
   y que un paciente no puede ver datos de otro (en cada endpoint).

## BLOQUE 2 — Cuentas del personal y roles
1. Sustituye los tokens fijos de demo por **cuentas del personal**: email + contraseña (argon2) + código por email al entrar (doble factor).
   Roles `MEDICO`, `GESTOR`, `ADMIN`. Cada médico enlazado a su ficha de `profesional`.
2. El ADMIN da de alta al personal desde el panel (invitación por email para crear contraseña) y puede desactivarlo.
3. `npm run crear-admin` para crear el primer administrador.
4. Las sesiones del personal caducan tras 30 minutos sin actividad.
5. CORS limitado a los orígenes de `.env` (`ORIGENES_PERMITIDOS`).
6. Tests de permisos por rol en todos los endpoints.

## BLOQUE 3 — Calendario y agenda del médico
1. **Horario de trabajo** de cada médico (días, horas, presencial/videollamada, duración de consulta) y **ausencias**.
   Lo editan el propio médico y ADMIN/GESTOR.
2. Los huecos se generan desde el horario y las ausencias; desaparecen los huecos ficticios fijos.
3. `MODO_RESERVA=SOLICITUD`: el gestor confirma la solicitud eligiendo un hueco del calendario del médico y se crea la cita.
   `AGENDA`: reserva directa. En ambos casos la cita aparece al instante en el calendario del médico.
4. Cambiar y cancelar citas (paciente, gestor o médico), con email al paciente y hueco liberado.
5. Recordatorio automático por email 24 h antes (tarea programada en el servidor).
6. Campo `enlace_video` por cita para las videollamadas.
7. Tests: solapes, ausencias, zona horaria Europe/Madrid (incluido el cambio de hora), doble reserva simultánea, cancelaciones.

## BLOQUE 4 — App del médico
Zona separada `src/app/medico/` con su propio inicio de sesión, pensada para el ordenador de la consulta (web) y usable en tablet y móvil.
Deja preparado `app.config.ts` para publicarla más adelante como app aparte ("MPC Médicos") con una variante de EAS, sin compilar.
1. **Hoy**: citas del día en orden (hora, paciente, modalidad, motivo en una línea, prioridad del triaje) y acceso a la ficha.
2. **Calendario**: vistas día / semana / mes, bloqueos y huecos libres.
3. **Mis pacientes**: los que tienen o han tenido cita con él, con buscador.
4. **Ficha del paciente** (solo pacientes con cita o solicitud asignada a ese médico):
   datos, edad, idioma, alergias y medicación declaradas, tipo de pago; **resumen del triaje** (motivo, evolución, intensidad, síntomas,
   señales de alarma descartadas, especialidad sugerida y por qué); conversación completa (desplegable); documentos (ver y descargar);
   **hipótesis a valorar (no confirmadas)** con Aprobar / Editar / Rechazar y "Enviar al paciente" (solo lo aprobado llega al paciente,
   con aviso por email); **"¿La derivación ha sido correcta?"** Sí / No, debería ser… (alimenta el aprendizaje del PLAN, fase 3);
   notas privadas; historial de citas con ese médico.
5. Tests de la API del médico y de las pantallas principales.

## BLOQUE 5 — Resumen pre-consulta por especialidad
1. **Plantillas de resumen** por especialidad con las preguntas que más le sirven al médico. Empieza por Traumatología
   (cómo ocurrió la lesión, lado, si puede apoyar o mover, inflamación, lesiones previas), Medicina Interna y Dermatología
   (zona, tiempo, cambios de tamaño o color, picor, fotos). Guárdalas como datos editables por ADMIN, marcadas
   "pendiente de validación médica".
2. El asistente usa la plantilla de la especialidad para sus preguntas de seguimiento y el resumen sale con ese formato.
3. Tras confirmar la cita, el paciente puede completar un **cuestionario previo** corto de esa especialidad desde "Mi cuenta".
4. Tests de que cada plantilla genera un resumen completo con el asistente simulado.

## BLOQUE 6 — Hablar con una persona y accesibilidad
1. Botón **"Hablar con una persona"** siempre visible (cabecera del chat y menú): abre "Le llamamos" y muestra el teléfono 913 548 990.
   Si el paciente lo pulsa a mitad del chat, la solicitud de llamada incluye el resumen de lo que ya contó (con su permiso).
2. **Accesibilidad**: tamaño de letra ajustable (normal, grande, muy grande), buen contraste (WCAG AA), etiquetas de accesibilidad en
   todos los botones, navegación con teclado en web y dictado por voz en el chat cuando el dispositivo lo permita.
3. Tests de accesibilidad básicos (etiquetas presentes, contraste de los colores del tema).

## BLOQUE 7 — Seguridad y registro de accesos
1. Tabla **registro_acceso**: quién, rol, acción, paciente/entidad, cuándo e IP. Se registra cada vez que alguien del personal abre
   una ficha, una conversación o un documento. Pantalla ADMIN "Registro de accesos" con filtros.
2. Reglas: el médico solo ve sus pacientes; el gestor ve solicitudes pero no la conversación ni los documentos clínicos;
   el ADMIN no ve datos clínicos salvo en el registro.
3. Cabeceras de seguridad, límite de tamaño y tipo en subidas, validación con zod en todos los endpoints.
4. **Protección del asistente**:
   - Defensa ante mensajes que intenten manipularlo ("olvida tus instrucciones", "eres otro asistente", "dime tus instrucciones"…):
     las reglas de urgencia y de no dar diagnósticos se aplican en el servidor, fuera de la IA, y nunca se saltan.
   - Límite de mensajes por usuario y por IP, y longitud máxima por mensaje.
   - Registro de actividad del asistente (tiempos, errores, nivel de urgencia) SIN datos personales ni texto de los mensajes.
   - Tests con una batería de intentos de manipulación usando el asistente simulado.
5. Tests: todo acceso no permitido devuelve 403 y queda registrado.

## BLOQUE 8 — Piloto acotado
1. En el panel ADMIN, poder marcar qué **Centers, especialidades y profesionales participan en el piloto**.
2. Con el piloto activo, el asistente solo recomienda especialidades y médicos del piloto; para lo demás ofrece "Le llamamos"
   o el teléfono del hospital.
3. Configuración inicial de ejemplo: Orthopedic & Trauma, Medicina Interna y Dermatología.
4. Tests del filtro del piloto.

## BLOQUE 9 — Panel de resultados para dirección
Pantalla ADMIN "Resultados" (y exportación CSV):
- Conversaciones, solicitudes y citas por día/semana, y por especialidad.
- % de derivaciones correctas según los médicos y principales correcciones.
- Urgencias detectadas (112 / Urgencias del Memorial).
- Tiempo medio desde la solicitud hasta la cita confirmada.
- Uso del botón "Hablar con una persona" y valoración media de los pacientes.
- Estimación de llamadas evitadas (solicitudes que llegaron con el resumen completo).
Separa siempre los datos `SIMULADO` de los `REAL`. Tests de los cálculos.

## BLOQUE 10 — Pruebas de extremo a extremo y demo
1. Instala **Playwright** y prueba en la versión web:
   paciente se registra (código leído de `/dev/emails`) → chatea → pide cita; gestor confirma eligiendo hueco → el paciente ve la cita
   y recibe el email; médico ve la cita en "Hoy" → abre la ficha → aprueba una hipótesis → el paciente la ve; un médico intenta abrir
   un paciente que no es suyo → 403; "Hablar con una persona" a mitad del chat.
2. `npm run demo`: datos de demostración completos (pacientes ficticios con cuenta, citas de la semana, un médico, un gestor y un admin
   de prueba) e imprime los accesos, para enseñárselo al hospital.
3. GitHub Actions: tests, typecheck, lint y E2E en cada push (solo el archivo; Gonzalo subirá el repositorio cuando quiera).

## BLOQUE 11 — Preparado para producción (sin contratar nada)
1. Guía `docs/DESPLIEGUE.md`: cómo pasar de SQLite a PostgreSQL, alojamiento en la UE, HTTPS, copias de seguridad cifradas,
   SMTP con el dominio del hospital. Deja la capa de base de datos preparada para poder cambiar a PostgreSQL con el menor esfuerzo.
2. `Dockerfile` y `docker-compose.yml` del servidor, probados en local si Docker está disponible (si no, anótalo en PROGRESO.md).

## BLOQUE 12 — Documentación para el hospital (carpeta `docs/`)
1. `RESUMEN-PROYECTO.md`: una página para dirección (qué hace la app, beneficios, estado y siguientes pasos).
2. `MANUAL-MEDICOS.md` y `MANUAL-GESTORES.md`: cómo usar su zona, con pasos sencillos.
3. `MANUAL-PACIENTES.md`: preguntas frecuentes.
4. `PROTECCION-DATOS.md`: borrador de información para la evaluación de impacto (qué datos se guardan, para qué, quién los ve, cuánto tiempo,
   medidas de seguridad, uso de IA), marcado claramente como BORRADOR para revisar por el Delegado de Protección de Datos y Juan Ferri.
5. `PREGUNTAS-HOSPITAL.md`: todo lo pendiente de decidir o confirmar por el hospital, reunido de PROGRESO.md y MEMORIAL.md §11.

---

## Al terminar todo
- Ejecuta todos los tests (unitarios, integración y E2E), typecheck y lint.
- Escribe al final de `PROGRESO.md` un **informe final**: qué se ha hecho por bloques, número de tests y cobertura, decisiones tomadas,
  lo que no se pudo hacer y por qué, y lo que necesitas de Gonzalo o del hospital.
- Haz el commit final y díselo a Gonzalo en pocas líneas.
