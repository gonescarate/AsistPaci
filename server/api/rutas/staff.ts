// Bandeja de gestores (§6) y panel ADMIN (§1, §11).
import { z } from 'zod';
import { ordenarPorPrioridad, puedeCambiarEstado, type EstadoSolicitud } from '../../../src/logica/reserva';
import type { Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const CambioEstado = z.object({
  estado: z.enum(['PENDIENTE', 'CONTACTADO', 'CONFIRMADA', 'DESCARTADA']),
  nota: z.string().max(2000).optional(),
});

const CambioProfesional = z.object({
  idiomas: z.array(z.string().trim().min(2).max(5)).min(1).optional(),
  videollamada: z.boolean().optional(),
  duracionConsultaMin: z.number().int().min(5).max(240).optional(),
  agendaOnline: z.boolean().optional(),
  especialidad: z.string().optional(),
  confirmar: z.boolean().optional(),
});

export function rutasStaff(r: Enrutador, srv: Servicios) {
  const { db, cif } = srv;

  r.ruta('GET', '/api/gestor/solicitudes', ['GESTOR', 'ADMIN'], () => {
    const filas = db.prepare(
      `SELECT s.id, s.estado, s.prioridad, s.creada_en AS creadaEn, s.le_llamamos AS leLlamamos, s.telefono_contacto AS telefono,
         s.preferencia_dias AS preferenciaDias, s.preferencia_horario AS preferenciaHorario, s.modalidad,
         s.resumen_triaje AS resumenTriaje, s.tipo_pago AS tipoPago, s.aseguradora, s.idioma, s.nota_gestor AS nota,
         s.profesional_id AS profesionalId, s.especialidad_id AS especialidadId, s.cuenta_id AS cuentaId,
         pa.nombre AS paciente, pa.fecha_nacimiento AS fechaNacimiento, re.nombre AS responsable,
         pa.relacion_responsable AS relacion, pr.nombre AS profesional, e.nombre AS especialidad
       FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
       LEFT JOIN paciente re ON re.id = pa.responsable_id
       LEFT JOIN profesional pr ON pr.id = s.profesional_id
       LEFT JOIN especialidad e ON e.id = s.especialidad_id
       WHERE s.estado IN ('PENDIENTE', 'CONTACTADO')`,
    ).all() as { prioridad: number; creadaEn: string; leLlamamos: number; telefono: string }[];
    return ordenarPorPrioridad(filas).map((f) => ({ ...f, leLlamamos: f.leLlamamos === 1, telefono: cif.descifrar(f.telefono) }));
  });

  r.ruta('PATCH', '/api/gestor/solicitudes/:id', ['GESTOR', 'ADMIN'], async (ctx) => {
    const { estado, nota } = validar(CambioEstado, await ctx.cuerpo());
    const s = db.prepare(
      `SELECT s.id, s.estado, s.telefono_contacto, pa.nombre AS paciente, pr.nombre AS profesional, e.nombre AS especialidad
       FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
       LEFT JOIN profesional pr ON pr.id = s.profesional_id LEFT JOIN especialidad e ON e.id = s.especialidad_id
       WHERE s.id = ?`,
    ).get(Number(ctx.params[0])) as
      | { id: number; estado: EstadoSolicitud; telefono_contacto: string; paciente: string; profesional: string | null; especialidad: string | null }
      | undefined;
    if (!s) throw new ErrorHttp(404, 'Solicitud no encontrada');
    if (!puedeCambiarEstado(s.estado, estado)) throw new ErrorHttp(409, `No se puede pasar de ${s.estado} a ${estado}`);
    let mycareRef: string | null = null;
    if (estado === 'CONFIRMADA') {
      mycareRef = (await srv.dep.integraciones.mycare.registrarCitaConfirmada({
        origen: 'SOLICITUD', id: s.id, pacienteNombre: s.paciente, pacienteTelefono: cif.descifrar(s.telefono_contacto) ?? '',
        profesional: s.profesional, especialidad: s.especialidad, fecha: null,
      })).referencia;
    }
    db.prepare(
      `UPDATE solicitud_cita SET estado = ?, nota_gestor = COALESCE(?, nota_gestor), gestor_id = ?,
         mycare_ref = COALESCE(?, mycare_ref), actualizada_en = ? WHERE id = ?`,
    ).run(estado, nota ?? null, ctx.staff!.staffId, mycareRef, ctx.ahora.toISOString(), s.id);
    return { id: s.id, estado, mycareRef };
  });

  r.ruta('GET', '/api/admin/pendientes', ['ADMIN'], () => {
    const profesionales = (db.prepare(
      `SELECT p.id, p.nombre, e.nombre AS especialidad, p.activo, p.idiomas, p.videollamada,
         p.duracion_consulta_min AS duracionConsultaMin, p.agenda_online AS agendaOnline, p.nota_pendiente AS nota
       FROM profesional p LEFT JOIN especialidad e ON e.id = p.especialidad_id
       WHERE p.pendiente_confirmar = 1 ORDER BY p.especialidad_id IS NOT NULL, p.nombre`,
    ).all() as Record<string, unknown>[]).map((p) => ({
      ...p, activo: p.activo === 1, videollamada: p.videollamada === 1, agendaOnline: p.agendaOnline === 1,
      idiomas: JSON.parse(p.idiomas as string), pendienteConfirmar: true,
    }));
    return {
      profesionales,
      especialidades: db.prepare('SELECT id, nombre, activa FROM especialidad WHERE pendiente_confirmar = 1 ORDER BY nombre').all(),
      temas: db.prepare('SELECT clave, tema, detalle, estado FROM pendiente_hospital ORDER BY id').all(),
    };
  });

  r.ruta('PATCH', '/api/admin/profesionales/:id', ['ADMIN'], async (ctx) => {
    const c = validar(CambioProfesional, await ctx.cuerpo());
    const id = Number(ctx.params[0]);
    const p = db.prepare('SELECT id, especialidad_id FROM profesional WHERE id = ?').get(id) as { id: number; especialidad_id: number | null } | undefined;
    if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
    let especialidadId = p.especialidad_id;
    if (c.especialidad) {
      const e = db.prepare('SELECT id FROM especialidad WHERE nombre = ?').get(c.especialidad) as { id: number } | undefined;
      if (!e) throw new ErrorHttp(400, 'Especialidad desconocida');
      especialidadId = e.id;
    }
    if (c.confirmar && especialidadId === null) throw new ErrorHttp(400, 'Antes de confirmar, asigna una especialidad');
    db.prepare(
      `UPDATE profesional SET idiomas = COALESCE(?, idiomas), videollamada = COALESCE(?, videollamada),
         duracion_consulta_min = COALESCE(?, duracion_consulta_min), agenda_online = COALESCE(?, agenda_online),
         especialidad_id = ?, activo = CASE WHEN ? IS NULL THEN 0 ELSE 1 END,
         pendiente_confirmar = CASE WHEN ? = 1 THEN 0 ELSE pendiente_confirmar END
       WHERE id = ?`,
    ).run(
      c.idiomas ? JSON.stringify(c.idiomas) : null, c.videollamada === undefined ? null : c.videollamada ? 1 : 0,
      c.duracionConsultaMin ?? null, c.agendaOnline === undefined ? null : c.agendaOnline ? 1 : 0,
      especialidadId, especialidadId, c.confirmar ? 1 : 0, id,
    );
    return { id, confirmado: c.confirmar === true };
  });

  r.ruta('PATCH', '/api/admin/especialidades/:id', ['ADMIN'], async (ctx) => {
    const { activa } = validar(z.object({ activa: z.boolean() }), await ctx.cuerpo());
    const res = db.prepare('UPDATE especialidad SET activa = ?, pendiente_confirmar = 0 WHERE id = ?').run(activa ? 1 : 0, Number(ctx.params[0]));
    if (res.changes === 0) throw new ErrorHttp(404, 'Especialidad no encontrada');
    return { id: Number(ctx.params[0]), activa };
  });

  r.ruta('PATCH', '/api/admin/temas/:clave', ['ADMIN'], async (ctx) => {
    const { estado } = validar(z.object({ estado: z.enum(['PENDIENTE', 'RESUELTO']) }), await ctx.cuerpo());
    const res = db.prepare(`UPDATE pendiente_hospital SET estado = ?, resuelto_en = CASE WHEN ? = 'RESUELTO' THEN ? END WHERE clave = ?`)
      .run(estado, estado, ctx.ahora.toISOString(), ctx.params[0]);
    if (res.changes === 0) throw new ErrorHttp(404, 'Tema no encontrado');
    return { clave: ctx.params[0], estado };
  });
}
