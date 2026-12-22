// BLOQUE 4 — Datos de la app del médico: quién es paciente de quién, hipótesis preparadas y ficha completa.
import { edadEnMeses, parsearFechaNacimiento } from '../../src/logica/menores';
import type { Servicios } from '../api/servicios';
import type { BD } from '../db/conexion';
import { cargarPlantillas } from './plantillas';

// Un médico solo ve a los pacientes con cita o solicitud asignada a él.
export function esPacienteDelMedico(db: BD, pacienteId: number, profesionalId: number): boolean {
  return Boolean(db.prepare(
    `SELECT 1 FROM cita WHERE paciente_id = ? AND profesional_id = ?
     UNION SELECT 1 FROM solicitud_cita WHERE paciente_id = ? AND profesional_id = ? LIMIT 1`,
  ).get(pacienteId, profesionalId, pacienteId, profesionalId));
}

// Al crear la cita, las hipótesis del asistente pasan a la ficha como "propuestas" pendientes de revisar.
export function prepararHipotesis(srv: Servicios, citaId: number) {
  const c = srv.db.prepare(
    `SELECT c.id, c.paciente_id, c.profesional_id, COALESCE(c.conversacion_id, s.conversacion_id) AS conversacion_id
     FROM cita c LEFT JOIN solicitud_cita s ON s.id = c.solicitud_id WHERE c.id = ?`,
  ).get(citaId) as { id: number; paciente_id: number; profesional_id: number; conversacion_id: number | null } | undefined;
  if (!c?.conversacion_id) return;
  if (srv.db.prepare('SELECT 1 FROM hipotesis WHERE cita_id = ?').get(citaId)) return;
  const conv = srv.db.prepare('SELECT hipotesis FROM conversacion WHERE id = ?').get(c.conversacion_id) as { hipotesis: string | null };
  const lista = conv.hipotesis ? (JSON.parse(conv.hipotesis) as string[]) : [];
  const ins = srv.db.prepare(
    "INSERT INTO hipotesis (paciente_id, profesional_id, cita_id, origen, texto, creada_en) VALUES (?, ?, ?, 'IA', ?, ?)",
  );
  for (const h of lista) ins.run(c.paciente_id, c.profesional_id, citaId, h, srv.ahora().toISOString());
}

export function fichaPaciente(srv: Servicios, pacienteId: number, profesionalId: number) {
  const db = srv.db;
  const ahora = srv.ahora();
  const p = db.prepare(
    `SELECT id, nombre, apellidos, fecha_nacimiento, sexo, idioma, alergias, medicacion, tipo_pago, aseguradora, relacion_responsable,
       (SELECT nombre FROM paciente r WHERE r.id = paciente.responsable_id) AS responsable
     FROM paciente WHERE id = ?`,
  ).get(pacienteId) as Record<string, string | null>;
  const nacimiento = p.fecha_nacimiento ? parsearFechaNacimiento(p.fecha_nacimiento, ahora) : null;

  // Conversaciones ligadas a las solicitudes o citas de este paciente con este médico (o hechas para este perfil).
  const convIds = (db.prepare(
    `SELECT conversacion_id AS id FROM solicitud_cita WHERE paciente_id = ? AND profesional_id = ? AND conversacion_id IS NOT NULL
     UNION SELECT conversacion_id FROM cita WHERE paciente_id = ? AND profesional_id = ? AND conversacion_id IS NOT NULL
     UNION SELECT id FROM conversacion WHERE paciente_id = ?`,
  ).all(pacienteId, profesionalId, pacienteId, profesionalId, pacienteId) as { id: number }[]).map((x) => x.id);

  const conversaciones = convIds.map((id) => {
    const c = db.prepare(
      'SELECT id, creada_en AS creadaEn, especialidad_sugerida AS especialidadSugerida, urgencia, resumen_triaje AS resumen, motivo_derivacion AS motivoDerivacion FROM conversacion WHERE id = ?',
    ).get(id) as { urgencia: string | null } & Record<string, unknown>;
    return {
      ...c,
      senalesAlarma: c.urgencia
        ? `Detectado: ${c.urgencia === 'EMERGENCIA_112' ? 'emergencia (se indicó llamar al 112)' : 'acudir a Urgencias'}`
        : 'No se detectaron signos de alarma (reglas de urgencia del hospital)',
      mensajes: db.prepare('SELECT rol, texto, creado_en AS creadoEn FROM mensaje WHERE conversacion_id = ? ORDER BY id').all(id),
    };
  });

  // Cuestionarios previos (bloque 5): cada respuesta con su pregunta.
  const plantillas = cargarPlantillas(db);
  const cuestionarios = (db.prepare(
    `SELECT q.cita_id AS citaId, q.plantilla_id AS plantillaId, q.respuestas, q.completado_en AS completadoEn
     FROM cuestionario_previo q JOIN cita c ON c.id = q.cita_id WHERE c.paciente_id = ? AND c.profesional_id = ? ORDER BY q.id DESC`,
  ).all(pacienteId, profesionalId) as { citaId: number; plantillaId: number; respuestas: string; completadoEn: string }[]).map((q) => {
    const r = JSON.parse(q.respuestas) as Record<string, string>;
    const preguntas = plantillas.find((t) => t.id === q.plantillaId)?.preguntas ?? [];
    return { citaId: q.citaId, completadoEn: q.completadoEn, respuestas: preguntas.map((p) => ({ pregunta: p.es, respuesta: r[p.clave] ?? 'Sin respuesta' })) };
  });

  return {
    cuestionarios,
    paciente: {
      id: pacienteId, nombre: p.nombre, apellidos: p.apellidos, edadMeses: nacimiento ? edadEnMeses(nacimiento, ahora) : null,
      sexo: p.sexo, idioma: p.idioma, alergias: p.alergias, medicacion: p.medicacion, tipoPago: p.tipo_pago, aseguradora: p.aseguradora,
      responsable: p.responsable, relacion: p.relacion_responsable,
    },
    solicitudes: db.prepare(
      `SELECT s.id, s.estado, s.creada_en AS creadaEn, s.resumen_triaje AS resumen, s.prioridad, e.nombre AS especialidad
       FROM solicitud_cita s LEFT JOIN especialidad e ON e.id = s.especialidad_id WHERE s.paciente_id = ? AND s.profesional_id = ? ORDER BY s.id DESC`,
    ).all(pacienteId, profesionalId),
    conversaciones,
    documentos: db.prepare(
      "SELECT id, nombre, mime, tamano_bytes AS tamano, subido_en AS subidoEn FROM documento WHERE paciente_id = ? AND ruta <> '' ORDER BY id DESC",
    ).all(pacienteId),
    hipotesis: db.prepare(
      `SELECT id, origen, texto, texto_final AS textoFinal, estado, enviada_en AS enviadaEn, creada_en AS creadaEn
       FROM hipotesis WHERE paciente_id = ? AND profesional_id = ? ORDER BY id`,
    ).all(pacienteId, profesionalId),
    notas: db.prepare('SELECT id, texto, creada_en AS creadaEn FROM nota_medico WHERE paciente_id = ? AND profesional_id = ? ORDER BY id DESC')
      .all(pacienteId, profesionalId),
    citas: db.prepare(
      `SELECT c.id, c.inicio, c.fin, c.estado, c.modalidad, c.enlace_video AS enlaceVideo,
         v.correcta AS derivacionCorrecta, v.especialidad_correcta AS especialidadCorrecta
       FROM cita c LEFT JOIN valoracion_derivacion v ON v.cita_id = c.id
       WHERE c.paciente_id = ? AND c.profesional_id = ? ORDER BY c.inicio DESC`,
    ).all(pacienteId, profesionalId),
  };
}
