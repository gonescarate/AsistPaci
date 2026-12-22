# MPC Hospital — resumen para dirección

**Qué es.** Una app (móvil y web) del Hospital Memorial Publio Cordón para que el paciente cuente qué le pasa, sepa a qué
especialista ir y pida la cita sin esperas al teléfono. El equipo del hospital la gestiona desde su propia zona y los
médicos reciben al paciente ya preparado.

## Qué hace

**Para el paciente**
- Un asistente le escucha con calma, detecta urgencias (112 o Urgencias del Memorial) y le orienta a la especialidad y al
  médico adecuados, siguiendo las reglas del hospital (cirugías y oncología solo con informe, menores a Pediatría…).
- Pide la cita en pocos pasos, para él o para un familiar; recibe la confirmación por email y la ve en "Mi cuenta".
- Botón **"Hablar con una persona"** siempre visible: llamar al 913 548 990 o pedir que le llamen, sin repetir lo que ya contó.
- Pensada para personas mayores: letra grande ajustable, botones grandes, buen contraste, dictado por voz, español e inglés.

**Para los Gestores Personales de Salud**
- Bandeja de solicitudes ordenada por prioridad, con el resumen de lo que contó el paciente: menos llamadas de recogida de datos.
- Confirman la cita eligiendo un hueco del calendario del médico; el paciente recibe el aviso al momento.

**Para los médicos (app "MPC Médicos")**
- Su agenda del día, calendario y pacientes. Ficha con resumen pre-consulta por especialidad, conversación, documentos y
  posibles hipótesis a valorar (nunca diagnósticos); solo lo que el médico aprueba llega al paciente.
- Valoran si la derivación fue correcta: así se mide y mejora el asistente.

**Para dirección (ADMIN)**
- Panel de **Resultados** (y CSV): actividad, derivaciones correctas, urgencias detectadas, tiempo de solicitud a cita,
  valoración de los pacientes y llamadas evitadas, separando siempre datos reales de los de prueba.
- **Piloto acotado**: se elige qué Centers, especialidades y médicos participan (propuesta: Orthopedic & Trauma,
  Medicina Interna y Dermatología). Registro de accesos de todo el personal.

## Beneficios esperados
- Menos llamadas y menos tiempo por solicitud: la información llega completa y ordenada.
- Pacientes mejor orientados desde el primer contacto y médicos que llegan preparados a la consulta.
- Datos para decidir: qué se pide, cuánto se tarda en dar cita, cuántas derivaciones acierta el asistente.

## Estado (22/12/2026)
- **Terminada y probada** como prototipo funcional: 288 pruebas automáticas y 6 recorridos completos de extremo a extremo.
- Funciona **sin coste**: sin clave de IA usa un asistente básico; con Claude (opcional, de pago por uso) conversa mejor.
- Datos de salud tratados con medidas de seguridad (cifrado, doble factor del personal, registro de accesos, copias cifradas).
- **No está en producción**: no hay servidor, dominio ni apps publicadas. Todo está preparado y documentado.

## Siguientes pasos
1. Revisión de **protección de datos** por el DPD y Juan Ferri (`PROTECCION-DATOS.md`, borrador).
2. Decisiones pendientes del hospital (`PREGUNTAS-HOSPITAL.md`): alcance del piloto, horarios, acceso a SINA y MyCare…
3. Contratar servidor en la UE, dominio y correo; publicar las apps (`DESPLIEGUE.md`).
4. **Piloto** de 8–12 semanas en tres especialidades, con revisión de resultados cada semana.
5. Decidir si se activa la IA (Claude) tras ver el piloto con el asistente básico.
