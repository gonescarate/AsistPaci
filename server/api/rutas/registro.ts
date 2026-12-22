// BLOQUE 7 — Registro de accesos para ADMIN: quién abrió qué ficha, conversación o documento, y cada acceso denegado.
import { z } from 'zod';
import type { Enrutador } from '../enrutador';
import { validar } from '../http';
import type { Servicios } from '../servicios';

const Filtros = z.object({
  desde: z.string().date().optional(),
  hasta: z.string().date().optional(),
  rol: z.enum(['ADMIN', 'GESTOR', 'MEDICO', 'PACIENTE']).optional(),
  accion: z.string().regex(/^[A-Z_]{3,30}$/).optional(),
  staffId: z.coerce.number().int().positive().optional(),
  pacienteId: z.coerce.number().int().positive().optional(),
  soloDenegados: z.enum(['1', 'true']).optional(),
  limite: z.coerce.number().int().min(1).max(1000).default(300),
});

export function rutasRegistro(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('GET', '/api/admin/registro', ['ADMIN'], (ctx) => {
    const f = validar(Filtros, Object.fromEntries(ctx.query));
    const donde: string[] = [];
    const valores: (string | number)[] = [];
    if (f.desde) { donde.push('r.creado_en >= ?'); valores.push(`${f.desde}T00:00:00.000Z`); }
    if (f.hasta) { donde.push('r.creado_en < ?'); valores.push(new Date(new Date(`${f.hasta}T00:00:00Z`).getTime() + 86_400_000).toISOString()); }
    if (f.rol) { donde.push('r.rol = ?'); valores.push(f.rol); }
    if (f.accion) { donde.push('r.accion = ?'); valores.push(f.accion); }
    if (f.staffId) { donde.push('r.staff_id = ?'); valores.push(f.staffId); }
    if (f.pacienteId) { donde.push('r.paciente_id = ?'); valores.push(f.pacienteId); }
    if (f.soloDenegados) donde.push('r.permitido = 0');
    const filas = db.prepare(
      `SELECT r.id, r.creado_en AS creadoEn, r.rol, r.accion, r.entidad, r.entidad_id AS entidadId, r.paciente_id AS pacienteId,
         r.permitido, r.motivo, r.ruta, r.ip, r.staff_id AS staffId, s.nombre AS persona, s.email, pa.nombre AS paciente
       FROM registro_acceso r LEFT JOIN staff_user s ON s.id = r.staff_id LEFT JOIN paciente pa ON pa.id = r.paciente_id
       ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''} ORDER BY r.id DESC LIMIT ?`,
    ).all(...valores, f.limite) as { permitido: number }[];
    return filas.map((x) => ({ ...x, permitido: x.permitido === 1 }));
  });
}
