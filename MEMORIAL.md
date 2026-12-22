# MEMORIAL.md — Adaptación de la app al Hospital Memorial Publio Cordón

Instrucciones para Claude Code. Léelo junto con CLAUDE.md y PLAN.md.
Los datos del hospital están en `memorial-datos.json` (sacados de la web pública, 22/12/2026).
Explícale a Gonzalo cada paso de forma sencilla, en español.

## 1. Datos reales del hospital (sustituyen a los inventados)
- Nombre de la app: **MPC Hospital**. Lema en la bienvenida: "Curar con ciencia. Cuidar con alma."
- Dirección: P.º de la Casa de Campo, 5, 28223 Pozuelo de Alarcón, Madrid. Teléfono: **913 548 990** (24 h, 7 días).
- Urgencias del Memorial: 24 horas, 365 días. La pantalla de urgencias muestra dirección, teléfono y botón "Cómo llegar"
  (enlace a Google Maps). Para emergencias vitales, siempre **112** primero.
- Seed: carga las especialidades, Centers y los 136 profesionales de `memorial-datos.json`. Los 4 profesionales sin especialidad
  quedan inactivos hasta que el hospital lo confirme. Los pacientes, citas y huecos siguen siendo FICTICIOS.
- Campos que la web no da (idiomas, videollamada, duración de consulta, agenda): valores por defecto marcados como
  `pendienteConfirmar: true`, visibles en el panel de ADMIN para que el hospital los complete.

## 2. Organización por "Centers"
- El hospital agrupa las especialidades en Centers (Cardiovascular, Onco, Brain & Mind, Respiratory, Metabolic, Head & Neck,
  Men & Women's Care, Orthopedic & Trauma, Dermo, Preventive & Longevity, Servicios Centrales) y Pediatría.
- Añade la entidad **Center** en la base de datos (migración nueva) y relaciona cada especialidad con su Center.
- En la app, el paciente puede explorar "Centros y especialidades" → especialidad → profesionales (igual que en la web, sin necesidad de chat).

## 3. Reglas de derivación según el tipo de especialidad (`accesoDesdeApp` en el JSON)
- **DIRECTO**: la IA puede recomendar cita directamente (Cardiología, Neurología, Traumatología, Dermatología, Medicina Interna, Pediatría…).
- **CON_INFORME_PREVIO** (Cirugía Cardíaca, Cirugía Oncológica, Oncología, Neurocirugía, Cirugía Torácica, Cirugía General):
  solo se recomiendan si el paciente ya tiene un diagnóstico o informe (por ejemplo, "me han diagnosticado un cáncer de colon",
  "me han dicho que me tienen que operar del corazón") o pide una segunda opinión. Si no, la IA deriva primero a la especialidad
  clínica correspondiente (ej.: dolor torácico no urgente → Cardiología, no Cirugía Cardíaca).
- **NO_RECOMENDABLE** (Urgencias, Diagnóstico por Imagen, Anestesiología, Medicina Intensiva, Laboratorio, Radiología Intervencionista):
  nunca se ofrecen como cita desde la app; se piden internamente o son urgencias.
- Subespecialidades reales para recomendar médico concreto: Traumatología (rodilla, cadera, hombro y codo, mano y muñeca, pie y tobillo,
  preservación articular, infantil), ORL (otología/otoneurología vs. rinología, laringología y voz), Psiquiatría (TDAH y conducta vs.
  depresión y bipolar), Neurología (Unidad de Trastornos de la Memoria), Dermatología (Dermacue).
- Añade escenarios de simulación y evals para estas reglas (por ejemplo, que nunca se recomiende Neurocirugía para un dolor de espalda sin informe).

## 4. Pacientes menores y familiares
- El hospital tiene **Pediatría** y Traumatología Infantil. Al empezar, la app pregunta: "¿La consulta es para ti o para otra persona?"
  (hijo/a, familiar a cargo).
- Si el paciente es menor de 18, la conversación la hace el padre, la madre o el tutor, que figura como responsable (como "Mi círculo"
  en MyCare). Menores → Pediatría o Traumatología Infantil por defecto; el resto de especialidades solo si el caso lo pide.
- Reglas de urgencia pediátricas añadidas a los tests (fiebre en bebés menores de 3 meses, dificultad respiratoria, deshidratación,
  somnolencia excesiva, convulsión).

## 5. Consultas sin síntomas
- No todo es triaje. Opciones en la bienvenida además del chat: **Chequeo médico**, **Consulta del viajero internacional**,
  **Segunda opinión** (subir informes) y **Paciente internacional**.
- Paciente internacional: formulario de valoración inicial con subida de informes (en español o inglés) → se envía al equipo
  de Pacientes Internacionales.

## 6. Cómo se pide la cita hoy (modo de reserva configurable)
El hospital no tiene agenda online pública: las citas se gestionan por teléfono, formulario, "Le llamamos" y MyCare Memorial Health,
con los Gestores Personales de Salud. Por eso:
- Variable `MODO_RESERVA` en `.env`:
  - `SOLICITUD` (por defecto, el real hoy): el paciente elige médico y preferencia de días/horas/modalidad; se crea una
    **Solicitud de cita** con el resumen del triaje, que llega a una bandeja para los Gestores Personales de Salud, que llaman
    al paciente para confirmar. Estados: PENDIENTE → CONTACTADO → CONFIRMADA / DESCARTADA. Botón "Le llamamos".
  - `AGENDA`: reserva directa de huecos (lo ya construido, con huecos ficticios) para cuando exista la integración con SINA.
- Nueva pantalla **Bandeja de gestores** (rol `GESTOR` en StaffUser) con las solicitudes ordenadas por prioridad del triaje.
- Tests de los dos modos.

## 7. Integración con MyCare Memorial Health
- MyCare (plataforma en mycare.bluehc.es, apps "MCM Health" en iOS y com.mymemorial.android) ya permite: citas, trámites,
  informes, subir documentación, notificaciones y "Mi círculo".
- Por ahora NO dupliques esas funciones: tras confirmar la cita, botón "Gestionar en MyCare" (enlace a la web o la app).
- Crea una capa `integrations/mycare` y `integrations/sina` con interfaces y una implementación simulada (mock), para conectar
  la real cuando informática del hospital dé acceso a las API. Tests contra el mock.

## 8. Seguros y pagos
- El hospital es privado y no trabaja con cuadros médicos concertados; acepta pólizas de reembolso.
- La app pregunta en la solicitud: "Privado" o "Póliza de reembolso (aseguradora)". Muestra una nota: "Pagas en el hospital y tu
  aseguradora te reembolsa según tu póliza. Te recomendamos confirmar tu cobertura antes de pruebas o tratamientos."
- No mostrar precios (la web no los publica).

## 9. Contenido médico del hospital (Nexus Health)
- La web tiene contenido médico propio: términos médicos, enfermedades y condiciones (52 fichas), tratamientos y procedimientos,
  pruebas diagnósticas y artículos de salud (https://www.memorialpubliocordon.com/nexus-health/).
- Cuando el paciente pregunte por una enfermedad, prueba o tratamiento, el asistente responde con información general y enlaza la
  ficha correspondiente de Nexus Health si existe. Prepara una tabla `HealthContent` (título, tipo, URL, especialidad, resumen)
  rellenada a mano o con un script de importación que Gonzalo ejecute con permiso del hospital.

## 10. Idioma y tono
- La web está en español e inglés y el hospital atiende internacionales: prioriza español e inglés en tests y evals, y deja el resto
  de idiomas como "mejor esfuerzo".
- Tono del asistente alineado con el modelo asistencial del hospital: humanismo, escucha y tiempo de calidad. Nada de prisas por dar cita.

## 11. Pendiente de confirmar con el hospital (mostrar en el panel ADMIN)
- Idiomas, videollamada y duración de consulta de cada profesional; especialidad de los 4 profesionales sin especialidad.
- Si Reproducción Asistida y Genética Clínica entran en la app (se excluyeron obstetricia y partos).
- Circuito interno de derivación entre Centers y quién atiende la bandeja de solicitudes.
- Acceso a las API de SINA y de MyCare (bluehc).
- Autorización para usar nombres de profesionales y contenido de la web dentro de la app.
