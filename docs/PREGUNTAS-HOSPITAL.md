# Preguntas para el Hospital Memorial

Todo lo que el hospital tiene que decidir o confirmar, reunido de `MEMORIAL.md` (§11) y de `PROGRESO.md`.
Mientras no se decida, la app funciona con la opción más prudente, indicada entre paréntesis.

## Datos y contenido
1. Idiomas, videollamada y duración de consulta de cada profesional. *(Se muestran como "por confirmar".)*
2. Especialidad de los 4 profesionales que la web no indica. *(Están inactivos.)*
3. ¿Entran en la app Reproducción Asistida y Genética Clínica? *(No se muestran.)*
4. Autorización para usar nombres de profesionales y contenido de la web dentro de la app.
5. Que un médico de Traumatología, Medicina Interna y Dermatología **valide las preguntas** de sus plantillas de resumen.
   ¿Plantillas para más especialidades (Cardiología, Pediatría…)?

## Organización
6. Circuito interno de derivación entre Centers y **quién atiende la bandeja** de solicitudes.
7. **Alcance del piloto** (¿todos los médicos de esas especialidades o solo algunos?) y **fecha de inicio**.
   *(Configurado: Orthopedic & Trauma, Medicina Interna y Dermatología; desactivado hasta que ADMIN lo active.)*
8. **Horarios reales** de cada médico (o acceso a SINA para leerlos). *(Agendas simuladas solo en pruebas.)*
9. Plazo mínimo para que un paciente cambie o cancele desde la app. *(Hoy: hasta la hora de la cita.)*
10. Herramienta de videollamada del hospital para generar los enlaces. *(El gestor pega el enlace.)*
11. ¿Puede el médico enviar información al paciente directamente o debe pasar antes por otra revisión?
    *(Hoy: lo envía el médico.)*
12. ¿Qué indicadores quiere ver dirección cada semana? ¿Informe automático por email?

## Sistemas e integraciones
13. Acceso a las API de **SINA** (agenda) y de **MyCare** (bluehc). *(Integraciones simuladas.)*
14. Cuentas y verificación del DNI: entrar con la cuenta de MyCare (preferida), verificación presencial en admisión o
    proveedor de verificación. Requiere DPD y evaluación de impacto.

## Puesta en producción
15. Proveedor y región del servidor en la UE (o CPD propio) y contrato de encargado.
16. Dominio de la API y de la web; cuenta **SMTP** con el dominio del hospital (SPF/DKIM/DMARC).
17. Cuentas de **Apple Developer** y **Google Play** a nombre del hospital; nombres e identificadores definitivos de las
    apps. *(Provisionales: "MPC Hospital" / "MPC Médicos".)*
18. Quién será el **primer administrador** y con qué email del hospital.
19. Política de contraseñas del hospital (caducidad u otros requisitos). *(Hoy: mínimo 12 caracteres con letras y números
    y doble factor por email.)*
20. ¿Se activa la IA (Claude, de pago por uso) o se empieza el piloto con el asistente básico? *(Básico, sin coste.)*

## Protección de datos (DPD y Juan Ferri) — ver `PROTECCION-DATOS.md`
21. Base jurídica y textos legales definitivos (privacidad y consentimientos).
22. Plazos de conservación: solicitudes y citas tras eliminar una cuenta, conversaciones sin cuenta (propuesta 12 meses),
    registro de accesos (propuesta 2 años) y copias de seguridad (propuesta 30 diarias y 12 mensuales).
23. Quién del hospital revisa el registro de accesos y cada cuánto.
24. Prueba de accesibilidad con 5–10 pacientes mayores antes del piloto.
