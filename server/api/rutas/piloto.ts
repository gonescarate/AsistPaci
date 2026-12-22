// BLOQUE 8 — ADMIN marca qué Centers, especialidades y profesionales participan en el piloto y lo activa.
import { z } from 'zod';
import { activarPiloto, estadoPiloto } from '../../servicios/piloto';
import type { Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

// null = "como su Center / su especialidad".
const TriEstado = z.object({ enPiloto: z.boolean().nullable() });

export function rutasPiloto(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('GET', '/api/admin/piloto', ['ADMIN'], () => estadoPiloto(db));

  r.ruta('PUT', '/api/admin/piloto', ['ADMIN'], async (ctx) => {
    const { activo } = validar(z.object({ activo: z.boolean() }), await ctx.cuerpo());
    activarPiloto(db, activo, ctx.ahora);
    return estadoPiloto(db);
  });

  r.ruta('PATCH', '/api/admin/piloto/centers/:id', ['ADMIN'], async (ctx) => {
    const { enPiloto } = validar(z.object({ enPiloto: z.boolean() }), await ctx.cuerpo());
    if (db.prepare('UPDATE center SET en_piloto = ? WHERE id = ?').run(enPiloto ? 1 : 0, Number(ctx.params[0])).changes === 0) {
      throw new ErrorHttp(404, 'Center no encontrado');
    }
    return { ok: true };
  });

  for (const [ruta, tabla, nombre] of [['especialidades', 'especialidad', 'Especialidad'], ['profesionales', 'profesional', 'Profesional']] as const) {
    r.ruta('PATCH', `/api/admin/piloto/${ruta}/:id`, ['ADMIN'], async (ctx) => {
      const { enPiloto } = validar(TriEstado, await ctx.cuerpo());
      const valor = enPiloto === null ? null : enPiloto ? 1 : 0;
      if (db.prepare(`UPDATE ${tabla} SET en_piloto = ? WHERE id = ?`).run(valor, Number(ctx.params[0])).changes === 0) {
        throw new ErrorHttp(404, `${nombre} no encontrado`);
      }
      return { ok: true };
    });
  }
}
