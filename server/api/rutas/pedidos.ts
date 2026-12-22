// Solicitudes de cita (§6), consultas sin síntomas (§5), reserva directa (AGENDA) y seguimiento.
// Pedir cita, consultas y reservas exigen sesión; "Le llamamos" también funciona sin cuenta.
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { avisarCita, crearCita } from '../../servicios/agenda';
import { prepararHipotesis } from '../../servicios/medico';
import { especialidadesEnPiloto, profesionalesEnPiloto } from '../../servicios/piloto';
import { conversacionAccesible } from './chat';
import {
  crearPacienteSinCuenta, exigirConsentimientos, perfilDeCuenta, resumenDeConversacion, TELEFONO, titularDeCuenta, type Perfil,
} from '../../servicios/pacientes';
import type { Ctx, Enrutador } from '../enrutador';
import { ErrorHttp, validar } from '../http';
import type { Servicios } from '../servicios';
import { enlacesMyCare } from './publicas';

const PacienteSinCuenta = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: TELEFONO.optional(),
  email: z.string().email().optional(),
  fechaNacimiento: z.string().optional(),
  idioma: z.enum(['es', 'en']).default('es'),
});

const Responsable = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: TELEFONO,
  relacion: z.enum(['PADRE_MADRE', 'TUTOR', 'FAMILIAR_A_CARGO']),
});

const Pago = {
  tipoPago: z.enum(['PRIVADO', 'POLIZA_REEMBOLSO']).optional(),
  aseguradora: z.string().trim().max(120).optional(),
};

const NuevaSolicitud = z.object({
  pacienteId: z.number().int().optional(),
  paciente: PacienteSinCuenta.optional(),
  responsable: Responsable.optional(),
  profesionalId: z.number().int().optional(),
  especialidadId: z.number().int().optional(),
  preferenciaDias: z.string().trim().max(200).optional(),
  preferenciaHorario: z.enum(['MANANA', 'TARDE', 'INDIFERENTE']).default('INDIFERENTE'),
  modalidad: z.enum(['PRESENCIAL', 'VIDEOLLAMADA', 'INDIFERENTE']).default('INDIFERENTE'),
  resumenTriaje: z.string().max(4000).optional(),
  prioridad: z.number().int().min(1).max(4).default(3),
  conversacionId: z.number().int().optional(),
  // Conversación hecha sin cuenta: su clave (bloque 6, "Hablar con una persona" a mitad del chat).
  clave: z.string().max(100).optional(),
  origen: z.enum(['HABLAR_PERSONA']).optional(),
  leLlamamos: z.boolean().default(false),
  aceptaPrivacidad: z.boolean().optional(),
  ...Pago,
});

const NuevaCita = z.object({
  pacienteId: z.number().int().optional(),
  profesionalId: z.number().int(),
  inicio: z.string().datetime(),
  conversacionId: z.number().int().optional(),
  resumenTriaje: z.string().max(4000).optional(),
  aceptaPrivacidad: z.boolean().optional(),
  ...Pago,
});

const MIMES_DOCUMENTO = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_BYTES_DOCUMENTO = 10 * 1024 * 1024;
// Bloque 7: en total, como mucho 40 MB de informes por envío (en base64 ocupan un tercio más).
const MAX_BYTES_TOTAL = 40 * 1024 * 1024;
const LIMITE_PETICION_DOCUMENTOS = 56 * 1024 * 1024;

// El contenido tiene que ser de verdad del tipo declarado (firma de los primeros bytes).
export function tipoReal(datos: Buffer): string | null {
  if (datos.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff) return 'image/jpeg';
  if (datos.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

const NuevaConsulta = z.object({
  tipo: z.enum(['CHEQUEO', 'VIAJERO', 'SEGUNDA_OPINION', 'INTERNACIONAL']),
  pacienteId: z.number().int().optional(),
  motivo: z.string().trim().max(4000).optional(),
  pais: z.string().trim().max(80).optional(),
  destinoViaje: z.string().trim().max(200).optional(),
  fechaViaje: z.string().trim().max(40).optional(),
  idiomaInformes: z.enum(['es', 'en']).optional(),
  documentos: z
    .array(z.object({ nombre: z.string().trim().min(1).max(200), mime: z.string(), base64: z.string().min(1) }))
    .max(10)
    .default([]),
  aceptaPrivacidad: z.boolean().optional(),
});

const EQUIPO_DESTINO: Record<z.infer<typeof NuevaConsulta>['tipo'], string> = {
  CHEQUEO: 'Preventive & Longevity Center · Chequeos médicos',
  VIAJERO: 'Unidad del Viajero Internacional',
  SEGUNDA_OPINION: 'Gestores Personales de Salud',
  INTERNACIONAL: 'Equipo de Pacientes Internacionales',
};

// Perfil para el que se pide (por defecto, el titular) y teléfono de contacto (siempre el del titular).
function perfilYContacto(srv: Servicios, ctx: Ctx, pacienteId: number | undefined): { perfil: Perfil; telefono: string; email: string; idioma: 'es' | 'en' } {
  const cuentaId = ctx.paciente!.cuentaId;
  const titular = titularDeCuenta(srv, cuentaId);
  if (!titular || !titular.telefono) throw new ErrorHttp(400, 'Completa primero tus datos en «Mi cuenta»');
  const perfil = pacienteId === undefined ? titular : perfilDeCuenta(srv, cuentaId, pacienteId);
  const cuenta = srv.db.prepare('SELECT email, idioma FROM cuenta WHERE id = ?').get(cuentaId) as { email: string; idioma: 'es' | 'en' };
  return { perfil, telefono: titular.telefono, email: cuenta.email, idioma: cuenta.idioma };
}

// Bloque 8: durante el piloto, lo que no participa se pide por teléfono o con "Le llamamos".
const FUERA_DE_PILOTO = 'En esta primera fase esta cita no se pide desde la app. Pulsa «Hablar con una persona» o llama al 913 548 990.';

export function especialidadReservable(srv: Servicios, profesionalId?: number, especialidadId?: number): { profesionalId: number | null; especialidadId: number } {
  if (profesionalId !== undefined) {
    const p = srv.db
      .prepare(
        `SELECT p.id, e.id AS esp, e.acceso_desde_app AS acceso FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
         WHERE p.id = ? AND p.activo = 1 AND e.activa = 1`,
      )
      .get(profesionalId) as { id: number; esp: number; acceso: string } | undefined;
    if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
    if (p.acceso === 'NO_RECOMENDABLE') throw new ErrorHttp(400, 'Esta especialidad no se pide como cita desde la app');
    const piloto = profesionalesEnPiloto(srv.db);
    if (piloto && !piloto.has(p.id)) throw new ErrorHttp(409, FUERA_DE_PILOTO);
    return { profesionalId: p.id, especialidadId: p.esp };
  }
  const e = srv.db
    .prepare('SELECT id, acceso_desde_app AS acceso FROM especialidad WHERE id = ? AND activa = 1')
    .get(especialidadId ?? -1) as { id: number; acceso: string } | undefined;
  if (!e) throw new ErrorHttp(404, 'Especialidad no encontrada');
  if (e.acceso === 'NO_RECOMENDABLE') throw new ErrorHttp(400, 'Esta especialidad no se pide como cita desde la app');
  const piloto = especialidadesEnPiloto(srv.db);
  if (piloto && !piloto.has(e.id)) throw new ErrorHttp(409, FUERA_DE_PILOTO);
  return { profesionalId: null, especialidadId: e.id };
}

export function rutasPedidos(r: Enrutador, srv: Servicios) {
  const { db, cif } = srv;

  r.ruta('POST', '/api/solicitudes', 'pacienteOpcional', async (ctx) => {
    const s = validar(NuevaSolicitud, await ctx.cuerpo());
    const codigoSeguimiento = randomUUID();
    const insertar = (v: {
      pacienteId: number; cuentaId: number | null; profesionalId: number | null; especialidadId: number | null; telefono: string;
      idioma: string; tipoPago: string; aseguradora: string | null; resumen: string | null; conversacionId: number | null;
    }) => Number(db.prepare(
      `INSERT INTO solicitud_cita (paciente_id, cuenta_id, profesional_id, especialidad_id, preferencia_dias, preferencia_horario,
         modalidad, resumen_triaje, prioridad, le_llamamos, telefono_contacto, tipo_pago, aseguradora, idioma,
         consentimiento_en, codigo_seguimiento, conversacion_id, creada_en, actualizada_en, origen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      v.pacienteId, v.cuentaId, v.profesionalId, v.especialidadId, s.preferenciaDias ?? null, s.preferenciaHorario, s.modalidad,
      v.resumen, s.prioridad, s.leLlamamos ? 1 : 0, cif.cifrar(v.telefono), v.tipoPago, v.aseguradora, v.idioma,
      ctx.ahora.toISOString(), codigoSeguimiento, v.conversacionId, ctx.ahora.toISOString(), ctx.ahora.toISOString(), s.origen ?? null,
    ).lastInsertRowid);

    // "Hablar con una persona" a mitad del chat: con su permiso, se añade lo que ya contó para no tener que repetirlo.
    const conChat = (motivo: string | null): { resumen: string | null; conversacionId: number | null } => {
      if (s.conversacionId === undefined) return { resumen: motivo, conversacionId: null };
      const c = conversacionAccesible(srv, ctx, s.conversacionId, s.clave);
      const yaContado = resumenDeConversacion(db, c.id);
      return { resumen: [motivo, yaContado && `Lo que ya contó en el chat: ${yaContado}`].filter(Boolean).join('\n\n') || null, conversacionId: c.id };
    };

    if (!ctx.paciente) {
      // Sin cuenta solo se puede pedir que nos llamen.
      if (!s.leLlamamos) throw new ErrorHttp(401, 'Inicia sesión para pedir cita');
      if (!s.paciente) throw new ErrorHttp(400, 'Faltan tus datos de contacto');
      if (s.aceptaPrivacidad !== true) throw new ErrorHttp(400, 'Debes aceptar la política de privacidad');
      const id = srv.enTransaccion(() => {
        const p = crearPacienteSinCuenta(srv, s.paciente!, s.responsable);
        return insertar({ pacienteId: p.id, cuentaId: null, profesionalId: null, especialidadId: null, telefono: p.telefono,
          idioma: s.paciente!.idioma, tipoPago: 'PRIVADO', aseguradora: null, ...conChat(s.resumenTriaje ?? null) });
      });
      return { id, estado: 'PENDIENTE', codigoSeguimiento, myCare: enlacesMyCare(srv) };
    }

    const cuentaId = ctx.paciente.cuentaId;
    const { perfil, telefono, email, idioma } = perfilYContacto(srv, ctx, s.pacienteId);
    exigirConsentimientos(srv, cuentaId, s.aceptaPrivacidad);
    if (srv.dep.modoReserva === 'AGENDA' && !s.leLlamamos) throw new ErrorHttp(409, 'En modo AGENDA la cita se reserva directamente en un hueco');
    const destino = s.leLlamamos && s.profesionalId === undefined && s.especialidadId === undefined
      ? { profesionalId: null, especialidadId: null }
      : s.profesionalId !== undefined || s.especialidadId !== undefined
        ? especialidadReservable(srv, s.profesionalId, s.especialidadId)
        : (() => { throw new ErrorHttp(400, 'Indica un profesional o una especialidad'); })();
    let resumen = s.resumenTriaje ?? null;
    if (s.conversacionId !== undefined) {
      const c = db.prepare('SELECT resumen_triaje FROM conversacion WHERE id = ? AND cuenta_id = ?').get(s.conversacionId, cuentaId) as
        | { resumen_triaje: string | null } | undefined;
      if (!c) throw new ErrorHttp(404, 'Conversación no encontrada');
      resumen = s.leLlamamos ? conChat(resumen).resumen : resumen ?? c.resumen_triaje;
    }
    const tipoPago = s.tipoPago ?? perfil.tipoPago ?? 'PRIVADO';
    const id = insertar({
      pacienteId: perfil.id, cuentaId, ...destino, telefono, idioma: perfil.idioma, tipoPago,
      aseguradora: tipoPago === 'POLIZA_REEMBOLSO' ? s.aseguradora ?? perfil.aseguradora ?? null : null,
      resumen, conversacionId: s.conversacionId ?? null,
    });
    srv.notificar(cuentaId, 'SOLICITUD_RECIBIDA', idioma === 'en' ? 'We have received your request' : 'Hemos recibido tu solicitud', '/cuenta/pedidos');
    await srv.enviarEmail(email, idioma, { tipo: 'SOLICITUD_RECIBIDA' });
    return { id, estado: 'PENDIENTE', codigoSeguimiento, myCare: enlacesMyCare(srv) };
  });

  // §6 · Modo AGENDA: reserva directa en los huecos del calendario del médico.
  r.ruta('GET', '/api/profesionales/:id/huecos', 'publico', async ({ params, query, ahora }) => {
    if (srv.dep.modoReserva !== 'AGENDA') throw new ErrorHttp(409, 'La reserva directa no está activa (MODO_RESERVA=SOLICITUD)');
    const id = Number(params[0]);
    especialidadReservable(srv, id);
    const desde = query.get('desde') ? new Date(query.get('desde')!) : ahora;
    const hasta = query.get('hasta') ? new Date(query.get('hasta')!) : new Date(ahora.getTime() + 30 * 24 * 3600 * 1000);
    if (isNaN(desde.getTime()) || isNaN(hasta.getTime()) || hasta.getTime() - desde.getTime() > 92 * 24 * 3600 * 1000) {
      throw new ErrorHttp(400, 'Rango de fechas no válido (máximo 3 meses)');
    }
    return srv.dep.integraciones.sina.huecosLibres(id, desde, hasta);
  });

  r.ruta('POST', '/api/citas', 'paciente', async (ctx) => {
    if (srv.dep.modoReserva !== 'AGENDA') throw new ErrorHttp(409, 'La reserva directa no está activa (MODO_RESERVA=SOLICITUD)');
    const c = validar(NuevaCita, await ctx.cuerpo());
    const cuentaId = ctx.paciente!.cuentaId;
    const { perfil, telefono } = perfilYContacto(srv, ctx, c.pacienteId);
    exigirConsentimientos(srv, cuentaId, c.aceptaPrivacidad);
    especialidadReservable(srv, c.profesionalId);
    const codigoSeguimiento = randomUUID();
    const tipoPago = c.tipoPago ?? perfil.tipoPago ?? 'PRIVADO';
    const cita = crearCita(srv, {
      profesionalId: c.profesionalId, inicio: c.inicio, pacienteId: perfil.id, cuentaId, resumenTriaje: c.resumenTriaje ?? null, tipoPago,
      aseguradora: tipoPago === 'POLIZA_REEMBOLSO' ? c.aseguradora ?? perfil.aseguradora ?? null : null,
      consentimientoEn: ctx.ahora.toISOString(), codigoSeguimiento,
    });
    const profesional = (db.prepare('SELECT nombre FROM profesional WHERE id = ?').get(c.profesionalId) as { nombre: string }).nombre;
    const { referencia: sinaRef } = await srv.dep.integraciones.sina.registrarCita({ id: cita.id, profesionalId: c.profesionalId, inicio: cita.inicio, fin: cita.fin });
    const { referencia } = await srv.dep.integraciones.mycare.registrarCitaConfirmada({
      origen: 'CITA', id: cita.id, pacienteNombre: perfil.nombre, pacienteTelefono: telefono, profesional, especialidad: null, fecha: cita.inicio,
    });
    db.prepare('UPDATE cita SET sina_ref = ?, mycare_ref = ? WHERE id = ?').run(sinaRef, referencia, cita.id);
    if (c.conversacionId !== undefined && db.prepare('SELECT 1 FROM conversacion WHERE id = ? AND cuenta_id = ?').get(c.conversacionId, cuentaId)) {
      db.prepare('UPDATE cita SET conversacion_id = ? WHERE id = ?').run(c.conversacionId, cita.id);
      prepararHipotesis(srv, cita.id);
    }
    await avisarCita(srv, cita.id, 'CITA_CONFIRMADA');
    return { id: cita.id, inicio: cita.inicio, profesional, codigoSeguimiento, myCare: enlacesMyCare(srv) };
  });

  // §5 · Consultas sin síntomas, con subida de informes.
  r.ruta('POST', '/api/consultas', 'paciente', async (ctx) => {
    const c = validar(NuevaConsulta, await ctx.cuerpo());
    const cuentaId = ctx.paciente!.cuentaId;
    const { perfil } = perfilYContacto(srv, ctx, c.pacienteId);
    exigirConsentimientos(srv, cuentaId, c.aceptaPrivacidad);
    if (c.tipo === 'SEGUNDA_OPINION' && c.documentos.length === 0) throw new ErrorHttp(400, 'Para una segunda opinión adjunta al menos un informe');
    if (c.tipo === 'INTERNACIONAL' && !c.pais) throw new ErrorHttp(400, 'Indica tu país de residencia');
    if (c.documentos.length > 0 && (c.tipo === 'INTERNACIONAL' || c.tipo === 'SEGUNDA_OPINION') && !c.idiomaInformes) {
      throw new ErrorHttp(400, 'Indica si los informes están en español o en inglés');
    }
    const archivos = c.documentos.map((d) => {
      if (!MIMES_DOCUMENTO.includes(d.mime)) throw new ErrorHttp(400, `Formato no admitido: ${d.nombre} (PDF, JPG o PNG)`);
      const datos = Buffer.from(d.base64, 'base64');
      if (datos.length === 0 || datos.length > MAX_BYTES_DOCUMENTO) throw new ErrorHttp(400, `${d.nombre}: máximo 10 MB`);
      if (tipoReal(datos) !== d.mime) throw new ErrorHttp(400, `${d.nombre}: el contenido no es un ${d.mime === 'application/pdf' ? 'PDF' : d.mime === 'image/png' ? 'PNG' : 'JPG'} válido`);
      return { ...d, datos };
    });
    if (archivos.reduce((t, a) => t + a.datos.length, 0) > MAX_BYTES_TOTAL) throw new ErrorHttp(400, 'En total, como mucho 40 MB de informes por envío');
    const equipo = EQUIPO_DESTINO[c.tipo];
    const codigoSeguimiento = randomUUID();
    const id = srv.enTransaccion(() => {
      const consultaId = Number(db.prepare(
        `INSERT INTO consulta_especial (tipo, paciente_id, cuenta_id, motivo, pais, destino_viaje, fecha_viaje, idioma_informes, equipo_destino,
           consentimiento_en, codigo_seguimiento, creada_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(c.tipo, perfil.id, cuentaId, c.motivo ?? null, c.pais ?? null, c.destinoViaje ?? null, c.fechaViaje ?? null,
        c.idiomaInformes ?? null, equipo, ctx.ahora.toISOString(), codigoSeguimiento, ctx.ahora.toISOString()).lastInsertRowid);
      const carpeta = join(srv.dep.carpetaSubidas, String(consultaId));
      if (archivos.length) mkdirSync(carpeta, { recursive: true });
      archivos.forEach((a, i) => {
        const ruta = join(carpeta, `${i + 1}_${a.nombre.replace(/[^\w.-]+/g, '_').slice(0, 80)}`);
        writeFileSync(ruta, a.datos);
        db.prepare('INSERT INTO documento (consulta_id, cuenta_id, paciente_id, nombre, mime, tamano_bytes, ruta, subido_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(consultaId, cuentaId, perfil.id, a.nombre, a.mime, a.datos.length, ruta, ctx.ahora.toISOString());
      });
      return consultaId;
    });
    return { id, equipoDestino: equipo, documentos: archivos.length, codigoSeguimiento };
  }, { limiteCuerpo: LIMITE_PETICION_DOCUMENTOS });

  // Estado de lo pedido a partir de códigos de seguimiento (lista del dispositivo, también sin cuenta).
  r.ruta('GET', '/api/seguimiento', 'publico', ({ query }) => {
    const codigos = (query.get('codigos') ?? '').split(',').map((c) => c.trim()).filter((c) => /^[0-9a-f-]{36}$/.test(c)).slice(0, 50);
    if (codigos.length === 0) return [];
    const marcas = codigos.map(() => '?').join(',');
    const filas = [
      ...db.prepare(
        `SELECT s.codigo_seguimiento AS codigo, 'SOLICITUD' AS tipo, s.estado, s.le_llamamos AS leLlamamos, s.creada_en AS creadaEn,
           pr.nombre AS profesional, e.nombre AS especialidad, NULL AS fecha
         FROM solicitud_cita s LEFT JOIN profesional pr ON pr.id = s.profesional_id LEFT JOIN especialidad e ON e.id = s.especialidad_id
         WHERE s.codigo_seguimiento IN (${marcas})`,
      ).all(...codigos),
      ...db.prepare(
        `SELECT c.codigo_seguimiento AS codigo, 'CITA' AS tipo, c.estado, 0 AS leLlamamos, c.creada_en AS creadaEn,
           pr.nombre AS profesional, NULL AS especialidad, c.inicio AS fecha
         FROM cita c JOIN profesional pr ON pr.id = c.profesional_id
         WHERE c.codigo_seguimiento IN (${marcas})`,
      ).all(...codigos),
      ...db.prepare(
        `SELECT codigo_seguimiento AS codigo, 'CONSULTA_' || tipo AS tipo, estado, 0 AS leLlamamos, creada_en AS creadaEn,
           NULL AS profesional, equipo_destino AS especialidad, NULL AS fecha
         FROM consulta_especial WHERE codigo_seguimiento IN (${marcas})`,
      ).all(...codigos),
    ] as { leLlamamos: number; creadaEn: string }[];
    return filas.map((f) => ({ ...f, leLlamamos: f.leLlamamos === 1 })).sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
  });
}
