// BLOQUE 9 — Panel de resultados para dirección (ADMIN) y valoración del asistente por el paciente.
import { z } from 'zod';
import { calcularResultados, resultadosCsv } from '../../servicios/resultados';
import { conversacionAccesible } from './chat';
import { Respuesta, type Ctx, type Enrutador } from '../enrutador';
import { validar } from '../http';
import type { Servicios } from '../servicios';

const Filtro = z.object({
  desde: z.string().date().optional(),
  hasta: z.string().date().optional(),
  agrupacion: z.enum(['dia', 'semana']).default('dia'),
});

export function rutasResultados(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  // Por defecto, los últimos 30 días.
  const filtro = (ctx: Ctx) => {
    const f = validar(Filtro, Object.fromEntries(ctx.query));
    const hoy = ctx.ahora.toISOString().slice(0, 10);
    const hace30 = new Date(ctx.ahora.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
    return { desde: f.desde ?? hace30, hasta: f.hasta ?? hoy, agrupacion: f.agrupacion };
  };

  r.ruta('GET', '/api/admin/resultados', ['ADMIN'], (ctx) => calcularResultados(db, filtro(ctx)));

  r.ruta('GET', '/api/admin/resultados.csv', ['ADMIN'], (ctx) => {
    const f = filtro(ctx);
    return new Respuesta(200, resultadosCsv(calcularResultados(db, f)), {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="resultados-${f.desde}-a-${f.hasta}.csv"`,
    });
  });

  // "¿Te ha ayudado el asistente?" (1 a 5). Con o sin cuenta (con la clave de la conversación).
  r.ruta('POST', '/api/conversaciones/:id/valoracion', 'pacienteOpcional', async (ctx) => {
    const { puntuacion, clave } = validar(z.object({ puntuacion: z.number().int().min(1).max(5), clave: z.string().max(100).optional() }), await ctx.cuerpo());
    const c = conversacionAccesible(srv, ctx, Number(ctx.params[0]), clave);
    db.prepare(
      `INSERT INTO valoracion_paciente (conversacion_id, puntuacion, creada_en) VALUES (?, ?, ?)
       ON CONFLICT(conversacion_id) DO UPDATE SET puntuacion = excluded.puntuacion, creada_en = excluded.creada_en`,
    ).run(c.id, puntuacion, ctx.ahora.toISOString());
    return { ok: true };
  });
}
