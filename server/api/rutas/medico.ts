// BLOQUE 4 — App del médico: hoy, mis pacientes, ficha, hipótesis, derivación, notas y documentos.
// El médico solo ve a sus pacientes; todo acceso a una ficha o documento queda registrado (bloque 7).
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { edadEnMeses, parsearFechaNacimiento } from '../../../src/logica/menores';
import { madridAUtc, sumarDias, utcAMadrid } from '../../../src/logica/zonaHoraria';
import { esPacienteDelMedico, fichaPaciente } from '../../servicios/medico';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const MEDICO: ['MEDICO'] = ['MEDICO'];

export function rutasMedico(r: Enrutador, srv: Servicios) {
  const { db } = srv;
  const prof = (ctx: Ctx) => {
    if (!ctx.staff!.profesionalId) throw new ErrorHttp(403, 'Tu cuenta no está enlazada a una ficha de profesional');
    return ctx.staff!.profesionalId;
  };
  const pacienteSuyo = (ctx: Ctx, pacienteId: number) => {
    if (!db.prepare('SELECT 1 FROM paciente WHERE id = ?').get(pacienteId)) throw new ErrorHttp(404, 'Paciente no encontrado');
    if (!esPacienteDelMedico(db, pacienteId, prof(ctx))) {
      srv.registrarDenegado(ctx, 'FICHA', pacienteId, 'Paciente sin cita ni solicitud con este médico');
      throw new ErrorHttp(403, 'Solo puedes ver a tus pacientes');
    }
    return pacienteId;
  };
  const edad = (fecha: string | null) => {
    const f = fecha ? parsearFechaNacimiento(fecha, srv.ahora()) : null;
    return f ? edadEnMeses(f, srv.ahora()) : null;
  };

  // Hoy: citas del día (hora de Madrid) en orden.
  r.ruta('GET', '/api/medico/hoy', MEDICO, (ctx) => {
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.get('fecha') ?? '') ? ctx.query.get('fecha')! : utcAMadrid(ctx.ahora).fecha;
    const desde = madridAUtc(fecha, '00:00')!.toISOString();
    const hasta = madridAUtc(sumarDias(fecha, 1), '00:00')!.toISOString();
    const citas = db.prepare(
      `SELECT c.id, c.inicio, c.fin, c.modalidad, c.estado, c.enlace_video AS enlaceVideo, pa.id AS pacienteId, pa.nombre AS paciente,
         pa.apellidos, pa.fecha_nacimiento AS fechaNacimiento, s.prioridad, COALESCE(c.resumen_triaje, s.resumen_triaje) AS resumen
       FROM cita c JOIN paciente pa ON pa.id = c.paciente_id LEFT JOIN solicitud_cita s ON s.id = c.solicitud_id
       WHERE c.profesional_id = ? AND c.inicio >= ? AND c.inicio < ? AND c.estado <> 'CANCELADA' ORDER BY c.inicio`,
    ).all(prof(ctx), desde, hasta) as { fechaNacimiento: string | null; resumen: string | null }[];
    return {
      fecha,
      citas: citas.map(({ fechaNacimiento, resumen, ...c }) => ({
        ...c, edadMeses: edad(fechaNacimiento), motivo: resumen ? resumen.split('\n')[0].replace(/^Motivo: /, '').slice(0, 140) : null,
      })),
    };
  });

  // Mis pacientes (con cita o solicitud conmigo), con buscador.
  r.ruta('GET', '/api/medico/pacientes', MEDICO, (ctx) => {
    const id = prof(ctx);
    const q = `%${(ctx.query.get('q') ?? '').trim().toLowerCase()}%`;
    const filas = db.prepare(
      `SELECT pa.id, pa.nombre, pa.apellidos, pa.fecha_nacimiento AS fechaNacimiento,
         (SELECT MAX(inicio) FROM cita c WHERE c.paciente_id = pa.id AND c.profesional_id = ? AND c.inicio <= ?) AS ultimaCita,
         (SELECT MIN(inicio) FROM cita c WHERE c.paciente_id = pa.id AND c.profesional_id = ? AND c.inicio > ? AND c.estado = 'PROGRAMADA') AS proximaCita
       FROM paciente pa
       WHERE pa.id IN (SELECT paciente_id FROM cita WHERE profesional_id = ? UNION SELECT paciente_id FROM solicitud_cita WHERE profesional_id = ?)
         AND lower(pa.nombre || ' ' || COALESCE(pa.apellidos, '')) LIKE ?
       ORDER BY pa.nombre LIMIT 200`,
    ).all(id, ctx.ahora.toISOString(), id, ctx.ahora.toISOString(), id, id, q) as { fechaNacimiento: string | null }[];
    return filas.map(({ fechaNacimiento, ...f }) => ({ ...f, edadMeses: edad(fechaNacimiento) }));
  });

  r.ruta('GET', '/api/medico/pacientes/:id', MEDICO, (ctx) => {
    const pacienteId = pacienteSuyo(ctx, Number(ctx.params[0]));
    srv.registrarAcceso(ctx, 'VER_FICHA', 'PACIENTE', pacienteId, pacienteId);
    return fichaPaciente(srv, pacienteId, prof(ctx));
  });

  r.ruta('POST', '/api/medico/pacientes/:id/notas', MEDICO, async (ctx) => {
    const pacienteId = pacienteSuyo(ctx, Number(ctx.params[0]));
    const { texto } = validar(z.object({ texto: z.string().trim().min(1).max(4000) }), await ctx.cuerpo());
    const id = Number(db.prepare('INSERT INTO nota_medico (paciente_id, profesional_id, texto, creada_en) VALUES (?, ?, ?, ?)')
      .run(pacienteId, prof(ctx), texto, ctx.ahora.toISOString()).lastInsertRowid);
    return { id };
  });

  // Hipótesis escrita por el médico (aprobada desde el principio).
  r.ruta('POST', '/api/medico/pacientes/:id/hipotesis', MEDICO, async (ctx) => {
    const pacienteId = pacienteSuyo(ctx, Number(ctx.params[0]));
    const { texto } = validar(z.object({ texto: z.string().trim().min(3).max(2000) }), await ctx.cuerpo());
    const id = Number(db.prepare(
      "INSERT INTO hipotesis (paciente_id, profesional_id, origen, texto, texto_final, estado, creada_en, revisada_en) VALUES (?, ?, 'MEDICO', ?, ?, 'APROBADA', ?, ?)",
    ).run(pacienteId, prof(ctx), texto, texto, ctx.ahora.toISOString(), ctx.ahora.toISOString()).lastInsertRowid);
    return { id };
  });

  const hipotesisSuya = (ctx: Ctx) => {
    const h = db.prepare('SELECT id, paciente_id, profesional_id, texto, texto_final, estado, enviada_en FROM hipotesis WHERE id = ?')
      .get(Number(ctx.params[0])) as { id: number; paciente_id: number; profesional_id: number; texto: string; texto_final: string | null; estado: string; enviada_en: string | null } | undefined;
    if (!h) throw new ErrorHttp(404, 'No encontrada');
    if (h.profesional_id !== prof(ctx)) {
      srv.registrarDenegado(ctx, 'HIPOTESIS', h.id, 'Hipótesis de otro profesional');
      throw new ErrorHttp(403, 'No es tuya');
    }
    return h;
  };

  // Aprobar (con o sin editar) o rechazar.
  r.ruta('PATCH', '/api/medico/hipotesis/:id', MEDICO, async (ctx) => {
    const h = hipotesisSuya(ctx);
    const { accion, texto } = validar(z.object({ accion: z.enum(['APROBAR', 'RECHAZAR']), texto: z.string().trim().min(3).max(2000).optional() }), await ctx.cuerpo());
    if (h.enviada_en) throw new ErrorHttp(409, 'Ya se envió al paciente');
    db.prepare('UPDATE hipotesis SET estado = ?, texto_final = ?, revisada_en = ? WHERE id = ?')
      .run(accion === 'APROBAR' ? 'APROBADA' : 'RECHAZADA', accion === 'APROBAR' ? texto ?? h.texto_final ?? h.texto : null, ctx.ahora.toISOString(), h.id);
    return { id: h.id, estado: accion === 'APROBAR' ? 'APROBADA' : 'RECHAZADA' };
  });

  // Enviar al paciente: solo lo aprobado llega, con aviso por email (sin datos de salud en el email).
  r.ruta('POST', '/api/medico/hipotesis/:id/enviar', MEDICO, async (ctx) => {
    const h = hipotesisSuya(ctx);
    if (h.estado !== 'APROBADA') throw new ErrorHttp(409, 'Solo se puede enviar lo que has aprobado');
    if (h.enviada_en) throw new ErrorHttp(409, 'Ya se envió');
    const p = db.prepare('SELECT cuenta_id FROM paciente WHERE id = ?').get(h.paciente_id) as { cuenta_id: number | null };
    db.prepare('INSERT INTO informacion_paciente (paciente_id, cuenta_id, profesional_id, hipotesis_id, texto, creada_en) VALUES (?, ?, ?, ?, ?, ?)')
      .run(h.paciente_id, p.cuenta_id, h.profesional_id, h.id, h.texto_final ?? h.texto, ctx.ahora.toISOString());
    db.prepare('UPDATE hipotesis SET enviada_en = ? WHERE id = ?').run(ctx.ahora.toISOString(), h.id);
    if (p.cuenta_id) {
      const c = db.prepare('SELECT email, idioma FROM cuenta WHERE id = ? AND eliminada_en IS NULL').get(p.cuenta_id) as { email: string; idioma: 'es' | 'en' } | undefined;
      if (c) {
        srv.notificar(p.cuenta_id, 'INFO_MEDICO', c.idioma === 'en' ? 'Your doctor has posted information' : 'Tu médico ha publicado información', '/cuenta/informacion');
        await srv.enviarEmail(c.email, c.idioma, { tipo: 'INFO_MEDICO' });
      }
    }
    return { id: h.id, enviada: true };
  });

  // "¿La derivación ha sido correcta?" (alimenta el aprendizaje: PLAN fase 3).
  r.ruta('PUT', '/api/medico/citas/:id/derivacion', MEDICO, async (ctx) => {
    const b = validar(z.object({
      correcta: z.boolean(), especialidadCorrecta: z.string().trim().max(120).optional(), comentario: z.string().trim().max(2000).optional(),
    }), await ctx.cuerpo());
    const c = db.prepare(
      `SELECT c.id, c.profesional_id, COALESCE(cv.especialidad_sugerida, e.nombre) AS sugerida
       FROM cita c LEFT JOIN solicitud_cita s ON s.id = c.solicitud_id
       LEFT JOIN conversacion cv ON cv.id = COALESCE(c.conversacion_id, s.conversacion_id)
       LEFT JOIN especialidad e ON e.id = s.especialidad_id WHERE c.id = ?`,
    ).get(Number(ctx.params[0])) as { id: number; profesional_id: number; sugerida: string | null } | undefined;
    if (!c) throw new ErrorHttp(404, 'Cita no encontrada');
    if (c.profesional_id !== prof(ctx)) throw new ErrorHttp(403, 'No es una cita tuya');
    if (!b.correcta && !b.especialidadCorrecta) throw new ErrorHttp(400, 'Indica qué especialidad habría sido la correcta');
    db.prepare(
      `INSERT INTO valoracion_derivacion (cita_id, profesional_id, correcta, especialidad_sugerida, especialidad_correcta, comentario, creada_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(cita_id) DO UPDATE SET correcta = excluded.correcta, especialidad_correcta = excluded.especialidad_correcta,
         comentario = excluded.comentario, creada_en = excluded.creada_en`,
    ).run(c.id, c.profesional_id, b.correcta ? 1 : 0, c.sugerida, b.correcta ? null : b.especialidadCorrecta ?? null, b.comentario ?? null, ctx.ahora.toISOString());
    return { citaId: c.id, correcta: b.correcta };
  });

  // Documento del paciente: enlace de descarga de un solo uso.
  r.ruta('POST', '/api/medico/documentos/:id/enlace', MEDICO, (ctx) => {
    const d = db.prepare("SELECT id, nombre, mime, ruta, paciente_id FROM documento WHERE id = ? AND ruta <> ''").get(Number(ctx.params[0])) as
      | { id: number; nombre: string; mime: string; ruta: string; paciente_id: number | null } | undefined;
    if (!d || !d.paciente_id) throw new ErrorHttp(404, 'Documento no encontrado');
    pacienteSuyo(ctx, d.paciente_id);
    srv.registrarAcceso(ctx, 'VER_DOCUMENTO', 'DOCUMENTO', d.id, d.paciente_id);
    const token = randomBytes(24).toString('base64url');
    srv.descargas.set(token, { nombre: d.nombre, mime: d.mime, contenido: () => readFileSync(d.ruta), expira: ctx.ahora.getTime() + 60_000 });
    return { url: `/api/descargas/${token}` };
  });

  // Paciente: "Información de mi médico" (solo lo aprobado y enviado).
  r.ruta('GET', '/api/cuenta/informacion', 'paciente', (ctx) =>
    db.prepare(
      `SELECT i.id, i.texto, i.creada_en AS creadaEn, i.leida_en AS leidaEn, pr.nombre AS profesional, pa.nombre AS paciente
       FROM informacion_paciente i JOIN profesional pr ON pr.id = i.profesional_id JOIN paciente pa ON pa.id = i.paciente_id
       WHERE i.cuenta_id = ? ORDER BY i.id DESC`,
    ).all(ctx.paciente!.cuentaId));
}
