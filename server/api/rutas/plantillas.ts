// BLOQUE 5 — Plantillas de resumen (ADMIN) y cuestionario previo del paciente tras confirmar la cita.
import { z } from 'zod';
import { cargarPlantillas, PreguntaSchema } from '../../servicios/plantillas';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const Edicion = z.object({
  preguntas: z.array(PreguntaSchema).min(1).max(12).optional(),
  // Marcar como validada exige decir quién la validó (un médico del hospital).
  validada: z.boolean().optional(),
  validadaPor: z.string().trim().min(3).max(120).optional(),
}).refine((e) => !e.validada || e.validadaPor, { message: 'Indica qué médico la ha validado' });

const Respuestas = z.object({ respuestas: z.record(z.string(), z.string().trim().max(1000)) });

export function rutasPlantillas(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('GET', '/api/admin/plantillas', ['ADMIN'], () => cargarPlantillas(db));

  r.ruta('PUT', '/api/admin/plantillas/:id', ['ADMIN'], async (ctx) => {
    const id = Number(ctx.params[0]);
    const actual = cargarPlantillas(db).find((p) => p.id === id);
    if (!actual) throw new ErrorHttp(404, 'Plantilla no encontrada');
    const e = validar(Edicion, await ctx.cuerpo());
    if (e.preguntas && new Set(e.preguntas.map((p) => p.clave)).size !== e.preguntas.length) throw new ErrorHttp(400, 'Hay dos preguntas con la misma clave');
    const preguntas = e.preguntas ?? actual.preguntas;
    const cambianPreguntas = Boolean(e.preguntas) && JSON.stringify(e.preguntas) !== JSON.stringify(actual.preguntas);
    // Si cambian las preguntas, vuelve a quedar pendiente de validación médica (salvo que se valide en la misma edición).
    const validada = e.validada ?? (cambianPreguntas ? false : actual.validada);
    db.prepare('UPDATE plantilla_resumen SET preguntas = ?, validada = ?, validada_por = ?, actualizada_en = ?, actualizada_por = ? WHERE id = ?')
      .run(JSON.stringify(preguntas), validada ? 1 : 0, validada ? e.validadaPor ?? actual.validadaPor : null, ctx.ahora.toISOString(), ctx.staff!.staffId, id);
    return cargarPlantillas(db).find((p) => p.id === id);
  });

  // Cita del paciente con plantilla de su especialidad.
  const citaConPlantilla = (ctx: Ctx) => {
    const c = db.prepare(
      `SELECT c.id, c.inicio, c.estado, pr.especialidad_id, e.nombre AS especialidad, pa.nombre AS paciente
       FROM cita c JOIN profesional pr ON pr.id = c.profesional_id JOIN especialidad e ON e.id = pr.especialidad_id
       JOIN paciente pa ON pa.id = c.paciente_id WHERE c.id = ? AND c.cuenta_id = ?`,
    ).get(Number(ctx.params[0]), ctx.paciente!.cuentaId) as
      | { id: number; inicio: string; estado: string; especialidad_id: number; especialidad: string; paciente: string } | undefined;
    if (!c) throw new ErrorHttp(404, 'Cita no encontrada');
    const plantilla = cargarPlantillas(db).find((p) => p.especialidadId === c.especialidad_id);
    if (!plantilla) throw new ErrorHttp(404, 'Esta especialidad no tiene cuestionario previo');
    return { c, plantilla };
  };

  r.ruta('GET', '/api/cuenta/citas/:id/cuestionario', 'paciente', (ctx) => {
    const { c, plantilla } = citaConPlantilla(ctx);
    const idioma = (db.prepare('SELECT idioma FROM cuenta WHERE id = ?').get(ctx.paciente!.cuentaId) as { idioma: string }).idioma;
    const hecho = db.prepare('SELECT respuestas, completado_en FROM cuestionario_previo WHERE cita_id = ?').get(c.id) as
      | { respuestas: string; completado_en: string } | undefined;
    return {
      citaId: c.id, inicio: c.inicio, especialidad: c.especialidad, paciente: c.paciente,
      preguntas: plantilla.preguntas.map((p) => ({ clave: p.clave, texto: idioma === 'en' ? p.en : p.es })),
      respuestas: hecho ? JSON.parse(hecho.respuestas) as Record<string, string> : null,
      completadoEn: hecho?.completado_en ?? null,
      editable: c.estado === 'PROGRAMADA' && c.inicio > ctx.ahora.toISOString(),
    };
  });

  r.ruta('PUT', '/api/cuenta/citas/:id/cuestionario', 'paciente', async (ctx) => {
    const { c, plantilla } = citaConPlantilla(ctx);
    if (c.estado !== 'PROGRAMADA' || c.inicio <= ctx.ahora.toISOString()) throw new ErrorHttp(409, 'La cita ya no admite cambios en el cuestionario');
    const { respuestas } = validar(Respuestas, await ctx.cuerpo());
    const claves = new Set(plantilla.preguntas.map((p) => p.clave));
    const limpias = Object.fromEntries(Object.entries(respuestas).filter(([k, v]) => claves.has(k) && v));
    if (Object.keys(limpias).length === 0) throw new ErrorHttp(400, 'Responde al menos una pregunta');
    db.prepare(
      `INSERT INTO cuestionario_previo (cita_id, plantilla_id, respuestas, completado_en) VALUES (?, ?, ?, ?)
       ON CONFLICT(cita_id) DO UPDATE SET respuestas = excluded.respuestas, completado_en = excluded.completado_en`,
    ).run(c.id, plantilla.id, JSON.stringify(limpias), ctx.ahora.toISOString());
    return { citaId: c.id, respondidas: Object.keys(limpias).length };
  });
}
