// BLOQUE 3 — Calendario y agenda del médico: horario, ausencias, calendario, confirmar solicitudes en un hueco,
// y cambiar o cancelar citas (paciente, gestor o médico), con aviso por email.
import { z } from 'zod';
import { puedeCambiarEstado, type EstadoSolicitud } from '../../../src/logica/reserva';
import {
  avisarCita, cambiarCita, cancelarCita, crearCita, guardarHorario, huecosLibres, leerCita, leerHorario,
} from '../../servicios/agenda';
import { prepararHipotesis } from '../../servicios/medico';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora HH:MM');
const Franja = z.object({
  diaSemana: z.number().int().min(1).max(7),
  horaInicio: Hora,
  horaFin: Hora,
  modalidad: z.enum(['PRESENCIAL', 'VIDEOLLAMADA']).default('PRESENCIAL'),
  duracionMin: z.number().int().min(5).max(240).default(30),
});
const Instante = z.string().datetime({ offset: true });
const EnlaceVideo = z.string().url().max(500).refine((u) => u.startsWith('https://'), 'el enlace debe empezar por https://');

const PERSONAL: ('MEDICO' | 'GESTOR' | 'ADMIN')[] = ['MEDICO', 'GESTOR', 'ADMIN'];
const GESTION: ('GESTOR' | 'ADMIN')[] = ['GESTOR', 'ADMIN'];

export function rutasAgenda(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  // El médico solo ve y edita su propia agenda; gestores y ADMIN, la de cualquiera.
  const profesionalDe = (ctx: Ctx): number => {
    const id = Number(ctx.params[0]);
    if (!db.prepare('SELECT 1 FROM profesional WHERE id = ?').get(id)) throw new ErrorHttp(404, 'Profesional no encontrado');
    if (ctx.staff!.rol === 'MEDICO' && ctx.staff!.profesionalId !== id) {
      srv.registrarDenegado(ctx, 'AGENDA', id, 'Agenda de otro profesional');
      throw new ErrorHttp(403, 'Solo puedes ver tu propia agenda');
    }
    return id;
  };

  const rango = (ctx: Ctx, diasPorDefecto: number) => {
    const desde = ctx.query.get('desde') ? new Date(ctx.query.get('desde')!) : ctx.ahora;
    const hasta = ctx.query.get('hasta') ? new Date(ctx.query.get('hasta')!) : new Date(desde.getTime() + diasPorDefecto * 24 * 3600 * 1000);
    if (isNaN(desde.getTime()) || isNaN(hasta.getTime()) || hasta <= desde || hasta.getTime() - desde.getTime() > 93 * 24 * 3600 * 1000) {
      throw new ErrorHttp(400, 'Rango de fechas no válido (máximo 3 meses)');
    }
    return { desde, hasta };
  };

  r.ruta('GET', '/api/agenda/:id/horario', PERSONAL, (ctx) => leerHorario(db, profesionalDe(ctx)));

  r.ruta('PUT', '/api/agenda/:id/horario', PERSONAL, async (ctx) => {
    const id = profesionalDe(ctx);
    const { franjas } = validar(z.object({ franjas: z.array(Franja).max(50) }), await ctx.cuerpo());
    guardarHorario(db, id, franjas);
    return leerHorario(db, id);
  });

  r.ruta('GET', '/api/agenda/:id/ausencias', PERSONAL, (ctx) =>
    db.prepare('SELECT id, desde, hasta, motivo FROM ausencia WHERE profesional_id = ? AND hasta > ? ORDER BY desde').all(profesionalDe(ctx), ctx.ahora.toISOString()));

  r.ruta('POST', '/api/agenda/:id/ausencias', PERSONAL, async (ctx) => {
    const id = profesionalDe(ctx);
    const a = validar(z.object({ desde: Instante, hasta: Instante, motivo: z.string().trim().max(200).optional() }), await ctx.cuerpo());
    const desde = new Date(a.desde).toISOString();
    const hasta = new Date(a.hasta).toISOString();
    if (desde >= hasta) throw new ErrorHttp(400, 'La ausencia debe terminar después de empezar');
    const nueva = Number(db.prepare('INSERT INTO ausencia (profesional_id, desde, hasta, motivo, creada_en) VALUES (?, ?, ?, ?, ?)')
      .run(id, desde, hasta, a.motivo ?? null, ctx.ahora.toISOString()).lastInsertRowid);
    // Avisa si ya hay citas en ese periodo (no se cancelan solas: lo decide el gestor con el paciente).
    const afectadas = (db.prepare("SELECT COUNT(*) AS n FROM cita WHERE profesional_id = ? AND estado = 'PROGRAMADA' AND inicio < ? AND fin > ?")
      .get(id, hasta, desde) as { n: number }).n;
    return { id: nueva, citasAfectadas: afectadas };
  });

  r.ruta('DELETE', '/api/agenda/ausencias/:id', PERSONAL, (ctx) => {
    const a = db.prepare('SELECT profesional_id FROM ausencia WHERE id = ?').get(Number(ctx.params[0])) as { profesional_id: number } | undefined;
    if (!a) throw new ErrorHttp(404, 'Ausencia no encontrada');
    if (ctx.staff!.rol === 'MEDICO' && ctx.staff!.profesionalId !== a.profesional_id) throw new ErrorHttp(403, 'Solo puedes cambiar tu propia agenda');
    db.prepare('DELETE FROM ausencia WHERE id = ?').run(Number(ctx.params[0]));
    return { ok: true };
  });

  // Calendario: citas, huecos libres y ausencias de un periodo.
  r.ruta('GET', '/api/agenda/:id/calendario', PERSONAL, (ctx) => {
    const id = profesionalDe(ctx);
    const { desde, hasta } = rango(ctx, 7);
    const citas = db.prepare(
      `SELECT c.id, c.inicio, c.fin, c.modalidad, c.estado, c.enlace_video AS enlaceVideo, pa.id AS pacienteId, pa.nombre AS paciente,
         pa.apellidos, s.prioridad, COALESCE(c.resumen_triaje, s.resumen_triaje) AS resumen
       FROM cita c JOIN paciente pa ON pa.id = c.paciente_id LEFT JOIN solicitud_cita s ON s.id = c.solicitud_id
       WHERE c.profesional_id = ? AND c.inicio < ? AND c.fin > ? ORDER BY c.inicio`,
    ).all(id, hasta.toISOString(), desde.toISOString()) as { resumen: string | null }[];
    return {
      // El ADMIN no ve el motivo clínico (bloque 7).
      citas: citas.map((c) => ({
        ...c, motivo: c.resumen && ctx.staff!.rol !== 'ADMIN' ? c.resumen.split('\n')[0].replace(/^Motivo: /, '').slice(0, 140) : null,
        resumen: undefined,
      })),
      huecos: huecosLibres(db, id, desde, hasta, ctx.ahora),
      ausencias: db.prepare('SELECT id, desde, hasta, motivo FROM ausencia WHERE profesional_id = ? AND hasta > ? AND desde < ? ORDER BY desde')
        .all(id, desde.toISOString(), hasta.toISOString()),
    };
  });

  // MODO SOLICITUD: el gestor confirma la solicitud eligiendo un hueco → se crea la cita y se avisa al paciente.
  r.ruta('POST', '/api/gestor/solicitudes/:id/confirmar', GESTION, async (ctx) => {
    const b = validar(z.object({
      profesionalId: z.number().int().optional(), inicio: Instante, modalidad: z.enum(['PRESENCIAL', 'VIDEOLLAMADA']).optional(),
      enlaceVideo: EnlaceVideo.optional(), nota: z.string().max(2000).optional(),
    }), await ctx.cuerpo());
    const s = db.prepare(
      `SELECT id, estado, paciente_id, cuenta_id, profesional_id, resumen_triaje, tipo_pago, aseguradora, telefono_contacto, consentimiento_en
       FROM solicitud_cita WHERE id = ?`,
    ).get(Number(ctx.params[0])) as {
      id: number; estado: EstadoSolicitud; paciente_id: number; cuenta_id: number | null; profesional_id: number | null; resumen_triaje: string | null;
      tipo_pago: string; aseguradora: string | null; telefono_contacto: string; consentimiento_en: string | null;
    } | undefined;
    if (!s) throw new ErrorHttp(404, 'Solicitud no encontrada');
    if (!puedeCambiarEstado(s.estado, 'CONFIRMADA')) throw new ErrorHttp(409, `No se puede confirmar una solicitud ${s.estado}. Primero contacta con el paciente.`);
    const profesionalId = b.profesionalId ?? s.profesional_id;
    if (!profesionalId) throw new ErrorHttp(400, 'Elige el médico');
    if (b.modalidad === 'VIDEOLLAMADA' && !b.enlaceVideo) throw new ErrorHttp(400, 'Para una videollamada indica el enlace');
    const cita = srv.enTransaccion(() => {
      const c = crearCita(srv, {
        profesionalId, inicio: b.inicio, pacienteId: s.paciente_id, cuentaId: s.cuenta_id, solicitudId: s.id, modalidad: b.modalidad,
        resumenTriaje: s.resumen_triaje, tipoPago: s.tipo_pago, aseguradora: s.aseguradora, enlaceVideo: b.enlaceVideo ?? null,
        consentimientoEn: s.consentimiento_en,
      });
      db.prepare(
        `UPDATE solicitud_cita SET estado = 'CONFIRMADA', profesional_id = ?, gestor_id = ?, nota_gestor = COALESCE(?, nota_gestor), actualizada_en = ? WHERE id = ?`,
      ).run(profesionalId, ctx.staff!.staffId, b.nota ?? null, ctx.ahora.toISOString(), s.id);
      return c;
    });
    const p = db.prepare('SELECT nombre FROM paciente WHERE id = ?').get(s.paciente_id) as { nombre: string };
    const profesional = (db.prepare('SELECT nombre FROM profesional WHERE id = ?').get(profesionalId) as { nombre: string }).nombre;
    const sina = await srv.dep.integraciones.sina.registrarCita({ id: cita.id, profesionalId, inicio: cita.inicio, fin: cita.fin });
    const mycare = await srv.dep.integraciones.mycare.registrarCitaConfirmada({
      origen: 'SOLICITUD', id: s.id, pacienteNombre: p.nombre, pacienteTelefono: srv.cif.descifrar(s.telefono_contacto) ?? '',
      profesional, especialidad: null, fecha: cita.inicio,
    });
    db.prepare('UPDATE cita SET sina_ref = ?, mycare_ref = ? WHERE id = ?').run(sina.referencia, mycare.referencia, cita.id);
    db.prepare('UPDATE solicitud_cita SET mycare_ref = ? WHERE id = ?').run(mycare.referencia, s.id);
    prepararHipotesis(srv, cita.id);
    await avisarCita(srv, cita.id, 'CITA_CONFIRMADA');
    return { citaId: cita.id, inicio: cita.inicio, fin: cita.fin, mycareRef: mycare.referencia };
  });

  // ---------- Cambiar y cancelar ----------

  const cancelar = async (id: number, por: string) => {
    const c = leerCita(db, id);
    cancelarCita(srv, id, por);
    const ref = (db.prepare('SELECT sina_ref FROM cita WHERE id = ?').get(id) as { sina_ref: string | null }).sina_ref;
    if (ref) await srv.dep.integraciones.sina.anularCita(ref);
    await avisarCita(srv, id, 'CITA_CANCELADA');
    return { id, estado: 'CANCELADA', inicio: c.inicio };
  };
  const cambiar = async (id: number, inicio: string) => {
    cambiarCita(srv, id, inicio);
    const c = leerCita(db, id);
    await srv.dep.integraciones.sina.registrarCita({ id, profesionalId: c.profesional_id, inicio: c.inicio, fin: c.fin });
    await avisarCita(srv, id, 'CITA_CAMBIADA');
    return { id, inicio: c.inicio, fin: c.fin };
  };
  const Cambio = z.object({ inicio: Instante });

  // Gestor / ADMIN: cualquier cita.
  r.ruta('POST', '/api/gestor/citas/:id/cancelar', GESTION, (ctx) => cancelar(Number(ctx.params[0]), 'GESTOR'));
  r.ruta('POST', '/api/gestor/citas/:id/cambiar', GESTION, async (ctx) => cambiar(Number(ctx.params[0]), validar(Cambio, await ctx.cuerpo()).inicio));
  r.ruta('PATCH', '/api/gestor/citas/:id', GESTION, async (ctx) => {
    const { enlaceVideo } = validar(z.object({ enlaceVideo: EnlaceVideo.nullable() }), await ctx.cuerpo());
    leerCita(db, Number(ctx.params[0]));
    db.prepare('UPDATE cita SET enlace_video = ? WHERE id = ?').run(enlaceVideo, Number(ctx.params[0]));
    return { id: Number(ctx.params[0]), enlaceVideo };
  });

  // Médico: solo sus citas.
  const deMedico = (ctx: Ctx) => {
    const c = leerCita(db, Number(ctx.params[0]));
    if (c.profesional_id !== ctx.staff!.profesionalId) {
      srv.registrarDenegado(ctx, 'CITA', c.id, 'Cita de otro profesional');
      throw new ErrorHttp(403, 'No es una cita tuya');
    }
    return c.id;
  };
  r.ruta('POST', '/api/medico/citas/:id/cancelar', ['MEDICO'], (ctx) => cancelar(deMedico(ctx), 'MEDICO'));
  r.ruta('POST', '/api/medico/citas/:id/cambiar', ['MEDICO'], async (ctx) => cambiar(deMedico(ctx), validar(Cambio, await ctx.cuerpo()).inicio));

  // Paciente: solo las citas de su cuenta, y antes de que empiecen.
  const dePaciente = (ctx: Ctx) => {
    const c = db.prepare('SELECT id, inicio, profesional_id FROM cita WHERE id = ? AND cuenta_id = ?').get(Number(ctx.params[0]), ctx.paciente!.cuentaId) as
      | { id: number; inicio: string; profesional_id: number } | undefined;
    if (!c) throw new ErrorHttp(404, 'Cita no encontrada');
    if (c.inicio <= ctx.ahora.toISOString()) throw new ErrorHttp(409, 'La cita ya ha empezado; llama al hospital');
    return c;
  };
  r.ruta('POST', '/api/cuenta/citas/:id/cancelar', 'paciente', (ctx) => cancelar(dePaciente(ctx).id, 'PACIENTE'));
  r.ruta('POST', '/api/cuenta/citas/:id/cambiar', 'paciente', async (ctx) => cambiar(dePaciente(ctx).id, validar(Cambio, await ctx.cuerpo()).inicio));
  r.ruta('GET', '/api/cuenta/citas/:id/huecos', 'paciente', (ctx) => {
    const c = dePaciente(ctx);
    return huecosLibres(db, c.profesional_id, ctx.ahora, new Date(ctx.ahora.getTime() + 30 * 24 * 3600 * 1000), ctx.ahora);
  });
}
