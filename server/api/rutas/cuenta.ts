// "Mi cuenta": datos, familiares, consentimientos, pedidos, conversaciones, documentos, avisos,
// descargar mis datos y eliminar la cuenta. Todo filtrado por la cuenta de la sesión.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import {
  consentimientosActivos, eliminarCuenta, exportarCuenta, FamiliarSchema, guardarFamiliar, guardarTitular, PerfilSchema,
  perfilesDeCuenta, quitarFamiliar, registrarConsentimiento, VERSION_CONSENTIMIENTOS,
} from '../../servicios/pacientes';
import { Respuesta, type Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';

export function rutasCuenta(r: Enrutador, srv: Servicios) {
  const { db } = srv;
  const cuentaDe = (ctx: { paciente: { cuentaId: number } | null }) => ctx.paciente!.cuentaId;

  r.ruta('GET', '/api/cuenta', 'paciente', (ctx) => {
    const id = cuentaDe(ctx);
    const c = db.prepare('SELECT email, idioma FROM cuenta WHERE id = ?').get(id) as { email: string; idioma: string };
    const noLeidas = (db.prepare('SELECT COUNT(*) AS n FROM notificacion WHERE cuenta_id = ? AND leida_en IS NULL').get(id) as { n: number }).n;
    return { ...c, perfiles: perfilesDeCuenta(srv, id), consentimientos: consentimientosActivos(srv, id), versionConsentimientos: VERSION_CONSENTIMIENTOS, avisosSinLeer: noLeidas };
  });

  r.ruta('PUT', '/api/cuenta/perfil', 'paciente', async (ctx) => guardarTitular(srv, cuentaDe(ctx), validar(PerfilSchema, await ctx.cuerpo())));

  r.ruta('POST', '/api/cuenta/familiares', 'paciente', async (ctx) => guardarFamiliar(srv, cuentaDe(ctx), validar(FamiliarSchema, await ctx.cuerpo())));
  r.ruta('PUT', '/api/cuenta/familiares/:id', 'paciente', async (ctx) =>
    guardarFamiliar(srv, cuentaDe(ctx), validar(FamiliarSchema, await ctx.cuerpo()), Number(ctx.params[0])));
  r.ruta('DELETE', '/api/cuenta/familiares/:id', 'paciente', (ctx) => {
    quitarFamiliar(srv, cuentaDe(ctx), Number(ctx.params[0]));
    return { ok: true };
  });

  r.ruta('POST', '/api/cuenta/consentimientos', 'paciente', async (ctx) => {
    const { tipo, aceptar } = validar(z.object({ tipo: z.enum(['PRIVACIDAD', 'DATOS_SALUD', 'MEJORA_IA']), aceptar: z.boolean() }), await ctx.cuerpo());
    registrarConsentimiento(srv, cuentaDe(ctx), tipo, aceptar);
    return { consentimientos: consentimientosActivos(srv, cuentaDe(ctx)) };
  });

  // Mis citas y solicitudes (de la cuenta y sus familiares).
  r.ruta('GET', '/api/cuenta/pedidos', 'paciente', (ctx) => {
    const id = cuentaDe(ctx);
    const solicitudes = db.prepare(
      `SELECT 'SOLICITUD' AS tipo, s.id, s.estado, s.le_llamamos AS leLlamamos, s.creada_en AS creadaEn, pa.nombre AS paciente,
         pr.nombre AS profesional, e.nombre AS especialidad, NULL AS fecha, NULL AS enlaceVideo, s.codigo_seguimiento AS codigo
       FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
       LEFT JOIN profesional pr ON pr.id = s.profesional_id LEFT JOIN especialidad e ON e.id = s.especialidad_id
       WHERE s.cuenta_id = ?`,
    ).all(id);
    const consultas = db.prepare(
      `SELECT 'CONSULTA_' || c.tipo AS tipo, c.id, c.estado, 0 AS leLlamamos, c.creada_en AS creadaEn, pa.nombre AS paciente,
         NULL AS profesional, c.equipo_destino AS especialidad, NULL AS fecha, NULL AS enlaceVideo, c.codigo_seguimiento AS codigo
       FROM consulta_especial c JOIN paciente pa ON pa.id = c.paciente_id WHERE c.cuenta_id = ?`,
    ).all(id);
    const citas = db.prepare(
      `SELECT 'CITA' AS tipo, c.id, c.estado, 0 AS leLlamamos, c.creada_en AS creadaEn, pa.nombre AS paciente,
         pr.nombre AS profesional, e.nombre AS especialidad, c.inicio AS fecha, c.enlace_video AS enlaceVideo, c.codigo_seguimiento AS codigo,
         c.modalidad,
         CASE WHEN EXISTS (SELECT 1 FROM cuestionario_previo q WHERE q.cita_id = c.id) THEN 'COMPLETADO'
              WHEN EXISTS (SELECT 1 FROM plantilla_resumen t WHERE t.especialidad_id = pr.especialidad_id) THEN 'PENDIENTE' END AS cuestionario
       FROM cita c JOIN paciente pa ON pa.id = c.paciente_id JOIN profesional pr ON pr.id = c.profesional_id
       LEFT JOIN especialidad e ON e.id = pr.especialidad_id WHERE c.cuenta_id = ?`,
    ).all(id);
    // Las solicitudes ya confirmadas se muestran como su cita.
    const conCita = new Set((db.prepare('SELECT solicitud_id FROM cita WHERE cuenta_id = ? AND solicitud_id IS NOT NULL').all(id) as { solicitud_id: number }[])
      .map((c) => c.solicitud_id));
    return ([...(solicitudes as { id: number }[]).filter((s) => !conCita.has(s.id)), ...consultas, ...citas] as { leLlamamos: number; creadaEn: string }[])
      .map((f) => ({ ...f, leLlamamos: f.leLlamamos === 1 }))
      .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
  });

  r.ruta('GET', '/api/cuenta/conversaciones', 'paciente', (ctx) =>
    db.prepare(
      `SELECT c.id, c.creada_en AS creadaEn, c.especialidad_sugerida AS especialidad, c.urgencia,
         (SELECT texto FROM mensaje m WHERE m.conversacion_id = c.id AND m.rol = 'paciente' ORDER BY m.id LIMIT 1) AS primerMensaje
       FROM conversacion c WHERE c.cuenta_id = ? ORDER BY c.actualizada_en DESC`,
    ).all(cuentaDe(ctx)));

  r.ruta('GET', '/api/cuenta/conversaciones/:id', 'paciente', (ctx) => {
    const c = db.prepare('SELECT id, creada_en AS creadaEn, especialidad_sugerida AS especialidad FROM conversacion WHERE id = ? AND cuenta_id = ?')
      .get(Number(ctx.params[0]), cuentaDe(ctx));
    if (!c) throw new ErrorHttp(404, 'Conversación no encontrada');
    return { ...(c as object), mensajes: db.prepare('SELECT rol, texto, creado_en AS creadoEn FROM mensaje WHERE conversacion_id = ? ORDER BY id').all(Number(ctx.params[0])) };
  });

  r.ruta('GET', '/api/cuenta/documentos', 'paciente', (ctx) =>
    db.prepare(
      `SELECT d.id, d.nombre, d.mime, d.tamano_bytes AS tamano, d.subido_en AS subidoEn, pa.nombre AS paciente
       FROM documento d LEFT JOIN paciente pa ON pa.id = d.paciente_id WHERE d.cuenta_id = ? AND d.ruta <> '' ORDER BY d.id DESC`,
    ).all(cuentaDe(ctx)));

  r.ruta('GET', '/api/cuenta/documentos/:id', 'paciente', (ctx) => {
    const d = db.prepare("SELECT nombre, mime, ruta FROM documento WHERE id = ? AND cuenta_id = ? AND ruta <> ''")
      .get(Number(ctx.params[0]), cuentaDe(ctx)) as { nombre: string; mime: string; ruta: string } | undefined;
    if (!d) throw new ErrorHttp(404, 'Documento no encontrado');
    return new Respuesta(200, readFileSync(d.ruta), {
      'Content-Type': d.mime, 'Content-Disposition': `attachment; filename="${encodeURIComponent(d.nombre)}"`,
    });
  });

  // Enlace de descarga de un solo uso para un documento o para "descargar mis datos".
  r.ruta('POST', '/api/cuenta/descargas', 'paciente', async (ctx) => {
    const { documentoId } = validar(z.object({ documentoId: z.number().int().optional() }), await ctx.cuerpo());
    const cuentaId = cuentaDe(ctx);
    let item: { nombre: string; mime: string; contenido: () => Buffer };
    if (documentoId !== undefined) {
      const d = db.prepare("SELECT nombre, mime, ruta FROM documento WHERE id = ? AND cuenta_id = ? AND ruta <> ''").get(documentoId, cuentaId) as
        | { nombre: string; mime: string; ruta: string } | undefined;
      if (!d) throw new ErrorHttp(404, 'Documento no encontrado');
      item = { nombre: d.nombre, mime: d.mime, contenido: () => readFileSync(d.ruta) };
    } else {
      item = { nombre: 'mis-datos-mpc-hospital.json', mime: 'application/json; charset=utf-8',
        contenido: () => Buffer.from(JSON.stringify(exportarCuenta(srv, cuentaId), null, 2)) };
    }
    const token = randomBytes(24).toString('base64url');
    srv.descargas.set(token, { ...item, expira: ctx.ahora.getTime() + 60_000 });
    return { url: `/api/descargas/${token}` };
  });

  r.ruta('GET', '/api/descargas/:token', 'publico', (ctx) => {
    const d = srv.descargas.get(ctx.params[0]);
    srv.descargas.delete(ctx.params[0]);
    if (!d || d.expira < ctx.ahora.getTime()) throw new ErrorHttp(404, 'El enlace ha caducado');
    return new Respuesta(200, d.contenido(), { 'Content-Type': d.mime, 'Content-Disposition': `attachment; filename="${encodeURIComponent(d.nombre)}"` });
  });

  r.ruta('GET', '/api/cuenta/notificaciones', 'paciente', (ctx) =>
    db.prepare('SELECT id, tipo, titulo, enlace, creada_en AS creadaEn, leida_en AS leidaEn FROM notificacion WHERE cuenta_id = ? ORDER BY id DESC LIMIT 100')
      .all(cuentaDe(ctx)));

  r.ruta('POST', '/api/cuenta/notificaciones/leidas', 'paciente', (ctx) => {
    db.prepare('UPDATE notificacion SET leida_en = ? WHERE cuenta_id = ? AND leida_en IS NULL').run(ctx.ahora.toISOString(), cuentaDe(ctx));
    return { ok: true };
  });

  r.ruta('GET', '/api/cuenta/exportar', 'paciente', (ctx) =>
    new Respuesta(200, JSON.stringify(exportarCuenta(srv, cuentaDe(ctx)), null, 2), {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mis-datos-mpc-hospital.json"',
    }));

  r.ruta('DELETE', '/api/cuenta', 'paciente', async (ctx) => {
    validar(z.object({ confirmar: z.literal('ELIMINAR') }), await ctx.cuerpo());
    eliminarCuenta(srv, cuentaDe(ctx));
    return { ok: true };
  });
}
