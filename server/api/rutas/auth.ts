// Entrada de pacientes con email y código de 6 dígitos (sin contraseña), renovación y cierre de sesión.
import { z } from 'zod';
import { crearCodigo, normalizarEmail, verificarCodigo } from '../../auth/codigos';
import { cerrarSesion, cerrarTodas, crearSesion, DURACION_RENOVACION_MS, renovarSesion, type Tokens } from '../../auth/sesiones';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const COOKIE = 'mpc_renovacion';
const Email = z.string().trim().email().max(200);

// En la web el token de renovación va en una cookie httpOnly; en el móvil se devuelve para guardarlo en el almacén seguro.
function entregarTokens(ctx: Ctx, srv: Servicios, t: Tokens) {
  if (ctx.req.headers['x-cliente'] === 'web' && t.renovacion) {
    const segura = srv.dep.config.entorno === 'produccion' ? '; Secure' : '';
    ctx.ponerCookie(`${COOKIE}=${t.renovacion}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=${DURACION_RENOVACION_MS / 1000}${segura}`);
    return { acceso: t.acceso, accesoExpira: t.accesoExpira };
  }
  return t;
}

function borrarCookie(ctx: Ctx) {
  ctx.ponerCookie(`${COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0`);
}

export function rutasAuth(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('POST', '/api/auth/codigo', 'publico', async (ctx) => {
    const { email, idioma } = validar(z.object({ email: Email, idioma: z.enum(['es', 'en']).default('es') }), await ctx.cuerpo());
    const e = normalizarEmail(email);
    if (!srv.limites.codigoEmail.permitir(e) || !srv.limites.codigoIp.permitir(ctx.ip)) {
      throw new ErrorHttp(429, 'Has pedido demasiados códigos. Espera unos minutos e inténtalo de nuevo.');
    }
    const codigo = crearCodigo(db, srv.cif, e, 'PACIENTE', ctx.ahora);
    const cuenta = db.prepare('SELECT idioma FROM cuenta WHERE email = ? AND eliminada_en IS NULL').get(e) as { idioma: 'es' | 'en' } | undefined;
    await srv.enviarEmail(e, cuenta?.idioma ?? idioma, { tipo: 'CODIGO', codigo });
    // Misma respuesta exista o no la cuenta: no se revela quién está registrado.
    return { enviado: true };
  });

  r.ruta('POST', '/api/auth/verificar', 'publico', async (ctx) => {
    const { email, codigo, idioma } = validar(
      z.object({ email: Email, codigo: z.string().trim().regex(/^\d{6}$/, 'el código tiene 6 cifras'), idioma: z.enum(['es', 'en']).default('es') }),
      await ctx.cuerpo(),
    );
    const e = normalizarEmail(email);
    const resultado = verificarCodigo(db, srv.cif, e, codigo, 'PACIENTE', ctx.ahora);
    const mensajes: Record<string, string> = {
      INCORRECTO: 'El código no es correcto',
      CADUCADO: 'El código ha caducado. Pide uno nuevo.',
      AGOTADO: 'Has superado los intentos. Pide un código nuevo.',
      INEXISTENTE: 'Pide primero un código',
    };
    if (resultado !== 'OK') throw new ErrorHttp(resultado === 'INCORRECTO' ? 401 : 410, mensajes[resultado]);
    let cuenta = db.prepare('SELECT id FROM cuenta WHERE email = ? AND eliminada_en IS NULL').get(e) as { id: number } | undefined;
    const nueva = !cuenta;
    if (!cuenta) {
      cuenta = { id: Number(db.prepare('INSERT INTO cuenta (email, idioma, creada_en) VALUES (?, ?, ?)').run(e, idioma, ctx.ahora.toISOString()).lastInsertRowid) };
    }
    const tokens = crearSesion(db, srv.cif, 'PACIENTE', cuenta.id, ctx.ahora);
    return { ...entregarTokens(ctx, srv, tokens), cuentaNueva: nueva };
  });

  r.ruta('POST', '/api/auth/renovar', 'publico', async (ctx) => {
    const cuerpo = validar(z.object({ renovacion: z.string().optional() }), await ctx.cuerpo());
    const token = cuerpo.renovacion ?? ctx.cookies[COOKIE];
    if (!token) throw new ErrorHttp(401, 'Tu sesión ha terminado. Vuelve a entrar.');
    const t = renovarSesion(db, srv.cif, token, ctx.ahora);
    if (!t) {
      borrarCookie(ctx);
      throw new ErrorHttp(401, 'Tu sesión ha terminado. Vuelve a entrar.');
    }
    return entregarTokens(ctx, srv, t);
  });

  r.ruta('POST', '/api/auth/salir', 'paciente', (ctx) => {
    cerrarSesion(db, ctx.paciente!.sesionId, ctx.ahora);
    borrarCookie(ctx);
    return { ok: true };
  });

  r.ruta('POST', '/api/auth/salir-todo', 'paciente', (ctx) => {
    cerrarTodas(db, 'PACIENTE', ctx.paciente!.cuentaId, ctx.ahora);
    borrarCookie(ctx);
    return { ok: true };
  });
}
