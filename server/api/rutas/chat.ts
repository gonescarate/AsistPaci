// Chat con el asistente (MEMORIAL.md §3, §4, §9, §10). La conversación se guarda: con cuenta queda ligada a ella;
// sin cuenta, el dispositivo guarda una clave secreta y puede vincularla después al iniciar sesión.
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { responderChat } from '../../asistente/chat';
import { perfilDeCuenta } from '../../servicios/pacientes';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

const Chat = z.object({
  mensajes: z
    .array(z.object({ rol: z.enum(['paciente', 'asistente']), texto: z.string().trim().min(1).max(3000) }))
    .min(1)
    .max(120),
  contexto: z.object({
    paraQuien: z.enum(['YO', 'OTRA_PERSONA']),
    edadMeses: z.number().int().min(0).max(1500).optional(),
    relacion: z.enum(['PADRE_MADRE', 'TUTOR', 'FAMILIAR_A_CARGO']).optional(),
  }),
  conversacionId: z.number().int().optional(),
  clave: z.string().max(100).optional(),
  pacienteId: z.number().int().optional(),
});

interface FilaConversacion { id: number; cuenta_id: number | null; clave_hash: string }

// Devuelve la conversación si quien pregunta tiene derecho a verla; si no, 404 (sin revelar que existe).
export function conversacionAccesible(srv: Servicios, ctx: Ctx, id: number, clave?: string): FilaConversacion {
  const c = srv.db.prepare('SELECT id, cuenta_id, clave_hash FROM conversacion WHERE id = ?').get(id) as FilaConversacion | undefined;
  const propia = c && ((c.cuenta_id !== null && c.cuenta_id === ctx.paciente?.cuentaId) || (clave && srv.cif.igualHash(`conv:${clave}`, c.clave_hash)));
  if (!c || !propia) throw new ErrorHttp(404, 'Conversación no encontrada');
  return c;
}

export function rutasChat(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('POST', '/api/chat', 'pacienteOpcional', async (ctx) => {
    const entrada = validar(Chat, await ctx.cuerpo());
    if (!srv.limites.chatIp.permitir(ctx.ip) || (ctx.paciente && !srv.limites.chatCuenta.permitir(String(ctx.paciente.cuentaId)))) {
      throw new ErrorHttp(429, 'Has enviado muchos mensajes seguidos. Espera unos minutos o llama al 913 548 990.');
    }
    let contexto = entrada.contexto;
    // Con cuenta, la edad y la relación salen del perfil elegido, no de lo que mande la app.
    if (entrada.pacienteId !== undefined) {
      if (!ctx.paciente) throw new ErrorHttp(401, 'Inicia sesión para continuar');
      const p = perfilDeCuenta(srv, ctx.paciente.cuentaId, entrada.pacienteId);
      contexto = { paraQuien: p.titular ? 'YO' : 'OTRA_PERSONA', edadMeses: p.edadMeses ?? undefined, relacion: (p.relacion as typeof contexto.relacion) ?? undefined };
    }

    const iso = ctx.ahora.toISOString();
    let clave: string | null = null;
    let conv: FilaConversacion;
    if (entrada.conversacionId !== undefined) {
      conv = conversacionAccesible(srv, ctx, entrada.conversacionId, entrada.clave);
    } else {
      clave = randomBytes(24).toString('base64url');
      const id = Number(db.prepare(
        'INSERT INTO conversacion (cuenta_id, paciente_id, clave_hash, creada_en, actualizada_en) VALUES (?, ?, ?, ?, ?)',
      ).run(ctx.paciente?.cuentaId ?? null, entrada.pacienteId ?? null, srv.cif.hash(`conv:${clave}`), iso, iso).lastInsertRowid);
      conv = { id, cuenta_id: ctx.paciente?.cuentaId ?? null, clave_hash: '' };
    }

    // Guarda los mensajes nuevos (la app envía la conversación completa).
    const guardados = (db.prepare('SELECT COUNT(*) AS n FROM mensaje WHERE conversacion_id = ?').get(conv.id) as { n: number }).n;
    const insertar = db.prepare('INSERT INTO mensaje (conversacion_id, rol, texto, creado_en) VALUES (?, ?, ?, ?)');
    for (const m of entrada.mensajes.slice(guardados)) insertar.run(conv.id, m.rol, m.texto, iso);

    const { interno, ...respuesta } = await responderChat(db, srv.dep.asistente, entrada.mensajes, contexto);
    insertar.run(conv.id, 'asistente', respuesta.mensaje, new Date(ctx.ahora.getTime() + 1).toISOString());
    db.prepare(
      `UPDATE conversacion SET actualizada_en = ?, urgencia = COALESCE(?, urgencia), especialidad_sugerida = COALESCE(?, especialidad_sugerida),
         resumen_triaje = COALESCE(?, resumen_triaje), paciente_id = COALESCE(?, paciente_id),
         hipotesis = COALESCE(?, hipotesis), motivo_derivacion = COALESCE(?, motivo_derivacion) WHERE id = ?`,
    ).run(iso, respuesta.urgencia?.nivel ?? null, respuesta.recomendacion?.especialidad ?? null,
      respuesta.recomendacion?.resumenTriaje ?? null, entrada.pacienteId ?? null,
      interno?.hipotesis.length ? JSON.stringify(interno.hipotesis) : null, interno?.motivoDerivacion ?? null, conv.id);

    return { ...respuesta, conversacionId: conv.id, ...(clave ? { clave } : {}) };
  });

  // Tras iniciar sesión, la conversación hecha sin cuenta pasa a la cuenta (no se pierde lo que contó).
  r.ruta('POST', '/api/conversaciones/:id/vincular', 'paciente', async (ctx) => {
    const { clave } = validar(z.object({ clave: z.string().min(10).max(100) }), await ctx.cuerpo());
    const c = conversacionAccesible(srv, ctx, Number(ctx.params[0]), clave);
    if (c.cuenta_id !== null && c.cuenta_id !== ctx.paciente!.cuentaId) throw new ErrorHttp(404, 'Conversación no encontrada');
    db.prepare('UPDATE conversacion SET cuenta_id = ? WHERE id = ?').run(ctx.paciente!.cuentaId, c.id);
    return { ok: true };
  });
}
