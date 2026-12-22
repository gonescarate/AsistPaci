// BLOQUE 2 — Acceso del personal (email + contraseña + código por email) y gestión del personal por el ADMIN.
import { z } from 'zod';
import { crearCodigo, normalizarEmail, verificarCodigo } from '../../auth/codigos';
import { claveSegura, hashClave, verificarClave } from '../../auth/claves';
import { cerrarSesion, cerrarTodas, crearSesion } from '../../auth/sesiones';
import { crearPersonal, invitar } from '../../servicios/personal';
import type { Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const Email = z.string().trim().email().max(200);
const TODOS: ('ADMIN' | 'GESTOR' | 'MEDICO')[] = ['ADMIN', 'GESTOR', 'MEDICO'];

export function rutasPersonal(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  // Paso 1: email y contraseña. Si son correctos se envía un código al email (doble factor).
  r.ruta('POST', '/api/staff/entrar', 'publico', async (ctx) => {
    const { email, clave } = validar(z.object({ email: Email, clave: z.string().min(1).max(200) }), await ctx.cuerpo());
    const e = normalizarEmail(email);
    if (!srv.limites.loginStaff.permitir(`e:${e}`) || !srv.limites.loginStaff.permitir(`ip:${ctx.ip}`)) {
      throw new ErrorHttp(429, 'Demasiados intentos. Espera unos minutos.');
    }
    const u = db.prepare('SELECT id, password_hash, activo FROM staff_user WHERE email = ?').get(e) as
      | { id: number; password_hash: string | null; activo: number } | undefined;
    // Misma respuesta y mismo coste si el email no existe, para no revelar quién trabaja aquí.
    const valida = verificarClave(clave, u?.password_hash ?? hashClave('no-existe-0'));
    if (!u || !valida || u.activo !== 1) throw new ErrorHttp(401, 'Email o contraseña incorrectos');
    const codigo = crearCodigo(db, srv.cif, e, 'STAFF', ctx.ahora);
    await srv.enviarEmail(e, 'es', { tipo: 'CODIGO_STAFF', codigo });
    return { codigoEnviado: true };
  });

  // Paso 2: código del email → sesión (caduca tras 30 min sin actividad).
  r.ruta('POST', '/api/staff/verificar', 'publico', async (ctx) => {
    const { email, codigo } = validar(z.object({ email: Email, codigo: z.string().trim().regex(/^\d{6}$/) }), await ctx.cuerpo());
    const e = normalizarEmail(email);
    const resultado = verificarCodigo(db, srv.cif, e, codigo, 'STAFF', ctx.ahora);
    if (resultado !== 'OK') throw new ErrorHttp(401, resultado === 'CADUCADO' ? 'El código ha caducado' : 'Código no válido');
    const u = db.prepare('SELECT id, nombre, rol, profesional_id AS profesionalId FROM staff_user WHERE email = ? AND activo = 1').get(e) as
      | { id: number; nombre: string; rol: string; profesionalId: number | null } | undefined;
    if (!u) throw new ErrorHttp(401, 'Cuenta no activa');
    const t = crearSesion(db, srv.cif, 'STAFF', u.id, ctx.ahora);
    return { acceso: t.acceso, nombre: u.nombre, rol: u.rol, profesionalId: u.profesionalId };
  });

  r.ruta('GET', '/api/staff/yo', TODOS, (ctx) =>
    db.prepare('SELECT id, nombre, email, rol, profesional_id AS profesionalId FROM staff_user WHERE id = ?').get(ctx.staff!.staffId));

  r.ruta('POST', '/api/staff/salir', TODOS, (ctx) => {
    cerrarSesion(db, ctx.staff!.sesionId, ctx.ahora);
    return { ok: true };
  });

  // Crear la contraseña con el enlace de invitación.
  r.ruta('POST', '/api/staff/invitacion', 'publico', async (ctx) => {
    const { token, clave } = validar(z.object({ token: z.string().min(20).max(100), clave: z.string().max(200) }), await ctx.cuerpo());
    if (!claveSegura(clave)) throw new ErrorHttp(400, 'La contraseña debe tener al menos 12 caracteres, con letras y números');
    const inv = db.prepare('SELECT id, staff_id, expira_en FROM invitacion_staff WHERE token_hash = ? AND usada_en IS NULL')
      .get(srv.cif.hash(`inv:${token}`)) as { id: number; staff_id: number; expira_en: string } | undefined;
    if (!inv || inv.expira_en < ctx.ahora.toISOString()) throw new ErrorHttp(410, 'La invitación ha caducado. Pide otra al administrador.');
    srv.enTransaccion(() => {
      db.prepare('UPDATE staff_user SET password_hash = ? WHERE id = ?').run(hashClave(clave), inv.staff_id);
      db.prepare('UPDATE invitacion_staff SET usada_en = ? WHERE id = ?').run(ctx.ahora.toISOString(), inv.id);
    });
    const u = db.prepare('SELECT email FROM staff_user WHERE id = ?').get(inv.staff_id) as { email: string };
    return { ok: true, email: u.email };
  });

  // ---------- Gestión del personal (ADMIN) ----------

  r.ruta('GET', '/api/admin/personal', ['ADMIN'], () =>
    (db.prepare(
      `SELECT s.id, s.nombre, s.email, s.rol, s.activo, s.profesional_id AS profesionalId, p.nombre AS profesional,
         (s.password_hash IS NOT NULL) AS conClave
       FROM staff_user s LEFT JOIN profesional p ON p.id = s.profesional_id
       WHERE s.email NOT LIKE '%@desactivado.invalid' ORDER BY s.rol, s.nombre`,
    ).all() as { activo: number; conClave: number }[]).map((s) => ({ ...s, activo: s.activo === 1, conClave: s.conClave === 1 })));

  r.ruta('POST', '/api/admin/personal', ['ADMIN'], async (ctx) => {
    const p = validar(z.object({
      nombre: z.string().trim().min(2).max(120), email: Email, rol: z.enum(['ADMIN', 'GESTOR', 'MEDICO']), profesionalId: z.number().int().optional(),
    }), await ctx.cuerpo());
    const id = crearPersonal(srv, p);
    const enlace = await invitar(srv, id);
    return { id, invitacionEnviada: true, ...(srv.dep.config.entorno !== 'produccion' ? { enlace } : {}) };
  });

  r.ruta('POST', '/api/admin/personal/:id/invitar', ['ADMIN'], async (ctx) => {
    const id = Number(ctx.params[0]);
    if (!db.prepare('SELECT 1 FROM staff_user WHERE id = ?').get(id)) throw new ErrorHttp(404, 'No encontrado');
    const enlace = await invitar(srv, id);
    return { invitacionEnviada: true, ...(srv.dep.config.entorno !== 'produccion' ? { enlace } : {}) };
  });

  r.ruta('PATCH', '/api/admin/personal/:id', ['ADMIN'], async (ctx) => {
    const { activo } = validar(z.object({ activo: z.boolean() }), await ctx.cuerpo());
    const id = Number(ctx.params[0]);
    if (id === ctx.staff!.staffId && !activo) throw new ErrorHttp(400, 'No puedes desactivarte a ti mismo');
    const res = db.prepare('UPDATE staff_user SET activo = ? WHERE id = ?').run(activo ? 1 : 0, id);
    if (res.changes === 0) throw new ErrorHttp(404, 'No encontrado');
    if (!activo) cerrarTodas(db, 'STAFF', id, ctx.ahora);
    return { id, activo };
  });
}
