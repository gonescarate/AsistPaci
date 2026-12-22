# Manual para Gestores Personales de Salud (y administradores)

La zona del personal está en la dirección web de la app terminada en `/staff`. No aparece en la app de los pacientes.

## 1. Entrar
1. Primera vez: le llega un email del administrador con un enlace para **crear su contraseña** (vale 72 horas).
2. Email y contraseña → **código de 6 cifras** por email → **Entrar**.
3. La sesión se cierra tras **30 minutos sin actividad**.

## 2. Bandeja de solicitudes
Las solicitudes pendientes, ordenadas por **prioridad** (preferente, pronto, normal, sin prisa) y antigüedad. En cada una:
paciente (y su responsable si es menor), teléfono, especialidad o médico pedido, preferencias de día y horario,
forma de pago y el **resumen** de lo que contó al asistente.

- **"Le llamamos"** o **"Hablar con una persona"**: el paciente quiere que le llamen. Si lo pidió a mitad del chat y dio
  permiso, verá "Lo que ya contó en el chat" para no hacerle repetir.
- **Marcar como contactado** cuando hable con el paciente.
- **Confirmar cita (elegir hueco)**: se abre el calendario del médico; elija el hueco acordado (y, si es videollamada,
  pegue el enlace https) y pulse **Confirmar cita**. El paciente recibe el email y lo ve en "Mi cuenta"; el médico lo ve
  al momento en su calendario.
- **Descartar** si no procede (por ejemplo, era una duda que se resolvió por teléfono).

## 3. Agendas de los médicos
**Agendas** → elija un médico: su horario, ausencias y próximas citas. Puede cambiar o cancelar una cita (el paciente
recibe un email) y añadir ausencias.

## 4. Lo que el gestor no ve
Por protección de datos, el gestor **no** abre fichas clínicas, conversaciones completas ni documentos de los pacientes:
solo el resumen de la solicitud, que es lo necesario para dar la cita.

## 5. Para administradores (ADMIN)
- **Personal**: dar de alta a médicos (enlazados a su ficha de profesional), gestores y administradores; reenviar la
  invitación; dar de baja.
- **Piloto**: activar el piloto y marcar qué Centers, especialidades y médicos participan. Lo que no participa se pide por
  teléfono o con "Le llamamos".
- **Plantillas de resumen**: preguntas por especialidad que hace el asistente y que forman el resumen para el médico.
  Están "pendientes de validación médica" hasta que un médico las valide (indique su nombre al marcarlas).
- **Resultados**: actividad, derivaciones, urgencias, tiempos, valoración y llamadas evitadas; **Descargar CSV**.
  Use siempre "Datos reales"; "Datos simulados" son la demo y las pruebas.
- **Registro de accesos**: quién abrió qué ficha o documento y los accesos denegados, con filtros.
- **Pendiente con el hospital**: datos por confirmar de profesionales y especialidades.
- El ADMIN no ve datos clínicos (en la bandeja y en el calendario se le ocultan el resumen y el motivo).

## Preguntas frecuentes
- *El paciente dice que no le llega el código.* Que revise el correo no deseado; el código caduca en 10 minutos y tras
  5 intentos fallidos hay que pedir otro.
- *No aparecen huecos de un médico.* Revise en Agendas que tiene horario y que no está de ausencia.
- *Un paciente quiere borrar sus datos.* Puede hacerlo él mismo en Mi cuenta → Privacidad y mis datos → Eliminar mi cuenta.
