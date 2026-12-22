# ⚠️ BORRADOR — Información para la evaluación de impacto (EIPD) de MPC Hospital

> **BORRADOR PARA REVISAR** por el **Delegado de Protección de Datos (DPD)** del Hospital Memorial y por **Juan Ferri**.
> No es un documento legal ni sustituye a la EIPD. Describe lo que hace hoy el software para facilitar su evaluación.
> Nada de esto se debe usar con pacientes reales hasta que lo aprueben.

## 1. Tratamiento
- **Responsable**: Hospital Memorial Publio Cordón (Pozuelo de Alarcón, Madrid).
- **Finalidad**: orientar al paciente hacia la especialidad adecuada, gestionar solicitudes y citas, preparar la consulta
  del médico y comunicar al paciente la información que su médico apruebe. Además, medir el servicio con datos agregados.
- **Categorías especiales**: **datos de salud** (síntomas, motivo de consulta, alergias, medicación, informes),
  también de **menores** (a través de su padre, madre o tutor).
- **Base jurídica propuesta** (a confirmar por el DPD): consentimiento explícito para el tratamiento de datos de salud
  (art. 9.2.a RGPD) recogido en la app, y asistencia sanitaria (art. 9.2.h) en la relación con el hospital.
- **Consentimientos** que pide la app (versionados, `2026-12-v1`, se pueden retirar en Mi cuenta): política de privacidad;
  tratamiento de datos de salud; y uno **opcional** para mejorar el asistente con conversaciones anónimas
  (**hoy no se usa para nada**: no hay entrenamiento de modelos).

## 2. Qué datos se guardan

| Dato | Para qué | Cómo se guarda |
|---|---|---|
| Email de la cuenta | Entrar (código de un solo uso) y avisos | Texto |
| Nombre, apellidos, fecha de nacimiento, sexo, idioma | Identificar al paciente y orientar (edad, menores) | Texto |
| Teléfono | Llamar al paciente | **Cifrado** (AES-256-GCM) |
| DNI/NIE/pasaporte (opcional) | Identificación en el hospital | **Cifrado** + huella (HMAC) para evitar duplicados |
| Alergias, medicación, forma de pago | Preparar la consulta | Texto |
| Familiares a cargo (menores) | Pedir cita para ellos | Texto, ligado al responsable |
| Conversaciones con el asistente | Resumen para el gestor y el médico | Texto (ver medidas) |
| Solicitudes y citas | Gestionar la cita | Texto; teléfono de contacto **cifrado** |
| Informes subidos (PDF/JPG/PNG) | Segunda opinión, pacientes internacionales | Archivos en el servidor |
| Hipótesis, notas privadas y valoración de la derivación | Trabajo del médico | Texto, solo visible para su médico |
| Cuestionario previo, valoración del asistente (1–5) | Preparar la consulta y medir el servicio | Texto / número |
| Registro de accesos del personal | Seguridad y auditoría | Quién, rol, acción, paciente, cuándo, IP |
| Registro del asistente | Calidad técnica | **Sin datos personales**: tiempos, urgencia, errores; sin texto ni IP |

**No se guarda**: la imagen del DNI, contraseñas de pacientes (no hay), los códigos en claro (solo su huella), ni datos
de salud en los emails.

## 3. Quién ve qué

| Quién | Ve | No ve |
|---|---|---|
| Paciente | Sus datos, los de sus familiares a cargo, sus conversaciones, citas e información aprobada por su médico | Hipótesis no aprobadas, notas del médico |
| Gestor Personal de Salud | Solicitudes con su resumen, teléfono, preferencias; agendas | Fichas clínicas, conversaciones completas, documentos |
| Médico | **Solo sus pacientes** (con cita o solicitud con él): ficha, conversación, documentos | Pacientes de otros médicos (se deniega y se registra) |
| ADMIN | Gestión del personal, piloto, plantillas, resultados agregados, registro de accesos | Datos clínicos (se le ocultan resumen y motivo) |
| Proveedor de IA (solo si se activa Claude) | El texto de la conversación en curso, para responder | Nombre, email, teléfono y DNI (no se le envían) |

## 4. Cuánto tiempo (propuestas a decidir por el DPD)
- Cuenta y datos del paciente: mientras la cuenta exista. **El paciente puede eliminarla** en cualquier momento: se borran
  conversaciones, avisos y documentos, y las solicitudes y citas quedan **anonimizadas** (el hospital puede tener obligación
  de conservar el registro asistencial).
- Conversaciones hechas **sin cuenta** y nunca vinculadas: propuesta 12 meses (**no implementado aún**: hoy se conservan).
- Códigos de acceso: caducan a los 10 minutos. Sesiones: 15 min (acceso) y 30 días (renovación) para pacientes; 30 min de
  inactividad para el personal.
- Registro de accesos: propuesta 2 años. Copias de seguridad: propuesta 30 diarias y 12 mensuales.

## 5. Medidas de seguridad implementadas
- **Acceso**: pacientes con código de un solo uso por email (5 intentos, 10 minutos). Personal con contraseña
  (argon2id) **y** código por email (doble factor), sesiones que caducan, invitaciones de 72 h.
- **Permisos** por rol comprobados en el servidor en cada petición; todo acceso denegado (403) queda **registrado**.
- **Cifrado** de teléfono y documento de identidad en la base de datos; tokens y códigos guardados solo como huella.
- **Transporte**: HTTPS obligatorio en producción (HSTS), CORS solo para la web del hospital, cabeceras de seguridad.
- **Subidas**: solo PDF/JPG/PNG comprobando el contenido real, máximo 10 MB por archivo y 40 MB por envío; descarga
  con enlaces de un solo uso que caducan en 60 segundos.
- **Copias de seguridad cifradas** (AES-256-GCM) con clave separada; restauración probada.
- **Registros** del servidor sin datos personales ni texto de conversaciones.
- **Pruebas automáticas** de permisos, protección del asistente y privacidad (288 tests + 6 de extremo a extremo).

Mejoras recomendadas antes de producción: disco del servidor cifrado (obligatorio), cifrar también en la base de datos
el texto de conversaciones y alergias/medicación, borrado automático de conversaciones sin cuenta, y auditoría externa.

## 6. Uso de inteligencia artificial
- **Por defecto no hay IA externa**: el asistente básico funciona con reglas en el propio servidor.
- **Si el hospital activa Claude (Anthropic)**: el texto de la conversación se envía a la API de Anthropic para generar la
  respuesta. Requiere contrato de encargado y evaluar la transferencia internacional (EE. UU.). No se envían nombre,
  email, teléfono ni DNI; se pide al paciente que no escriba su DNI.
- **Reglas que la IA no puede saltarse** (se aplican en el servidor): detección de urgencias (112 / Urgencias), reglas de
  derivación del hospital, no dar diagnósticos (se filtran), no revelar instrucciones internas, intentos de manipulación
  bloqueados sin llegar a la IA, y el piloto.
- **Hipótesis**: el asistente prepara posibles hipótesis **solo para el médico**; el paciente no las ve salvo que el
  médico las apruebe y las envíe. Son apoyo, no diagnóstico; la decisión es siempre del médico.
- **No se entrenan modelos** con datos de pacientes. No hay decisiones automatizadas con efectos jurídicos: la cita la
  confirma una persona del hospital.
- La IA **no interpreta imágenes** ni informes.

## 7. Derechos de los pacientes
Desde Mi cuenta → Privacidad y mis datos: **descargar todos sus datos** (archivo JSON), **retirar consentimientos** y
**eliminar la cuenta**. El resto de derechos (rectificación, limitación, oposición) se atienden por los canales del hospital.

## 8. Pendiente de decidir (DPD y Juan Ferri)
- Base jurídica definitiva y textos legales de la app (privacidad y consentimientos).
- Plazos de conservación (apartado 4) e implementación del borrado de conversaciones sin cuenta.
- Si se activa Claude: contrato con Anthropic y evaluación de la transferencia.
- Verificación de identidad (DNI) y vínculo con MyCare.
- Proveedor del servidor en la UE y contrato de encargado.
