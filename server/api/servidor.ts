// API del servidor de MPC Hospital. Cada bloque indica el punto del MEMORIAL.md que cubre.
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { z } from 'zod';
import { HOSPITAL } from '../../src/logica/hospital';
import { edadEnMeses, parsearFechaNacimiento, responsableObligatorio } from '../../src/logica/menores';
import { ordenarPorPrioridad, puedeCambiarEstado, type EstadoSolicitud, type ModoReserva } from '../../src/logica/reserva';
import { responderChat } from '../asistente/chat';
import type { Asistente } from '../asistente/tipos';
import type { BD } from '../db/conexion';
import { hashToken } from '../db/seed';
import type { Integraciones } from '../integrations';
import { HuecoNoDisponible } from '../integrations/sina/tipos';
import { ErrorHttp, leerJson, responder, responderCors, validar } from './http';

export interface Dependencias {
  db: BD;
  modoReserva: ModoReserva;
  asistente: Asistente;
  integraciones: Integraciones;
  carpetaSubidas: string;
}

type Rol = 'ADMIN' | 'GESTOR';
type Manejador = (ctx: { req: IncomingMessage; params: string[]; cuerpo: () => Promise<unknown> }) => Promise<unknown> | unknown;

// ---------- Esquemas ----------

const Telefono = z.string().trim().regex(/^\+?[0-9 ]{9,15}$/, 'teléfono no válido');
const Idioma = z.enum(['es', 'en']).default('es');

const Paciente = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: Telefono.optional(),
  email: z.string().email().optional(),
  fechaNacimiento: z.string().optional(),
  idioma: Idioma,
});

const Responsable = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: Telefono,
  relacion: z.enum(['PADRE_MADRE', 'TUTOR', 'FAMILIAR_A_CARGO']),
});

const Pago = {
  tipoPago: z.enum(['PRIVADO', 'POLIZA_REEMBOLSO']),
  aseguradora: z.string().trim().max(120).optional(),
};

// RGPD: sin aceptar la política de privacidad no se guardan datos de salud.
const Consentimiento = {
  aceptaPrivacidad: z.literal(true, { error: 'Debes aceptar la política de privacidad' }),
};

const NuevaSolicitud = z.object({
  paciente: Paciente,
  responsable: Responsable.optional(),
  profesionalId: z.number().int().optional(),
  especialidadId: z.number().int().optional(),
  preferenciaDias: z.string().trim().max(200).optional(),
  preferenciaHorario: z.enum(['MANANA', 'TARDE', 'INDIFERENTE']).default('INDIFERENTE'),
  modalidad: z.enum(['PRESENCIAL', 'VIDEOLLAMADA', 'INDIFERENTE']).default('INDIFERENTE'),
  resumenTriaje: z.string().max(4000).optional(),
  prioridad: z.number().int().min(1).max(4).default(3),
  leLlamamos: z.boolean().default(false),
  ...Pago,
  ...Consentimiento,
});

const NuevaCita = z.object({
  paciente: Paciente,
  responsable: Responsable.optional(),
  huecoId: z.number().int(),
  resumenTriaje: z.string().max(4000).optional(),
  ...Pago,
  ...Consentimiento,
});

const CambioEstado = z.object({
  estado: z.enum(['PENDIENTE', 'CONTACTADO', 'CONFIRMADA', 'DESCARTADA']),
  nota: z.string().max(2000).optional(),
});

const MIMES_DOCUMENTO = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_BYTES_DOCUMENTO = 10 * 1024 * 1024;

const NuevaConsulta = z.object({
  tipo: z.enum(['CHEQUEO', 'VIAJERO', 'SEGUNDA_OPINION', 'INTERNACIONAL']),
  paciente: Paciente,
  responsable: Responsable.optional(),
  motivo: z.string().trim().max(4000).optional(),
  pais: z.string().trim().max(80).optional(),
  destinoViaje: z.string().trim().max(200).optional(),
  fechaViaje: z.string().trim().max(40).optional(),
  idiomaInformes: z.enum(['es', 'en']).optional(),
  documentos: z
    .array(z.object({ nombre: z.string().trim().min(1).max(200), mime: z.string(), base64: z.string().min(1) }))
    .max(10)
    .default([]),
  ...Consentimiento,
});

const EQUIPO_DESTINO: Record<z.infer<typeof NuevaConsulta>['tipo'], string> = {
  CHEQUEO: 'Preventive & Longevity Center · Chequeos médicos',
  VIAJERO: 'Unidad del Viajero Internacional',
  SEGUNDA_OPINION: 'Gestores Personales de Salud',
  INTERNACIONAL: 'Equipo de Pacientes Internacionales',
};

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
});

const CambioProfesional = z.object({
  idiomas: z.array(z.string().trim().min(2).max(5)).min(1).optional(),
  videollamada: z.boolean().optional(),
  duracionConsultaMin: z.number().int().min(5).max(240).optional(),
  agendaOnline: z.boolean().optional(),
  especialidad: z.string().optional(),
  confirmar: z.boolean().optional(),
});

// ---------- Servidor ----------

export function crearServidor(dep: Dependencias) {
  const { db } = dep;
  const rutas: { metodo: string; patron: RegExp; rol?: Rol[]; fn: Manejador }[] = [];
  const ruta = (metodo: string, patron: string, fn: Manejador, rol?: Rol[]) =>
    rutas.push({ metodo, patron: new RegExp(`^${patron.replace(/:\w+/g, '(\\d+|[\\w-]+)')}$`), rol, fn });

  function staff(req: IncomingMessage, roles: Rol[]): { id: number; rol: Rol } {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new ErrorHttp(401, 'Falta el token de acceso');
    const u = db.prepare('SELECT id, rol FROM staff_user WHERE token_hash = ?').get(hashToken(token)) as
      | { id: number; rol: Rol }
      | undefined;
    if (!u) throw new ErrorHttp(401, 'Token no válido');
    if (!roles.includes(u.rol)) throw new ErrorHttp(403, 'No tienes permiso para esta sección');
    return u;
  }

  // Comprueba los datos del paciente. Un menor siempre necesita responsable (§4). Devuelve el teléfono de contacto.
  function validarPaciente(p: z.infer<typeof Paciente>, r?: z.infer<typeof Responsable>): string {
    let edad: number | undefined;
    if (p.fechaNacimiento) {
      const f = parsearFechaNacimiento(p.fechaNacimiento);
      if (!f) throw new ErrorHttp(400, 'Fecha de nacimiento no válida');
      edad = edadEnMeses(f);
      p.fechaNacimiento = f.toISOString().slice(0, 10);
    }
    if (responsableObligatorio(edad) && !r) {
      throw new ErrorHttp(400, 'Para un menor de 18 años hace falta el padre, la madre o el tutor como responsable');
    }
    const telefono = r?.telefono ?? p.telefono;
    if (!telefono) throw new ErrorHttp(400, 'Hace falta un teléfono de contacto');
    return telefono;
  }

  // Crea el paciente (y su responsable si lo hay), como "Mi círculo" en MyCare.
  function crearPaciente(p: z.infer<typeof Paciente>, r?: z.infer<typeof Responsable>): { id: number; telefono: string } {
    const telefono = validarPaciente(p, r);
    let responsableId: number | null = null;
    if (r) {
      responsableId = Number(
        db.prepare('INSERT INTO paciente (nombre, telefono, idioma) VALUES (?, ?, ?)').run(r.nombre, r.telefono, p.idioma).lastInsertRowid,
      );
    }
    const id = Number(
      db
        .prepare(
          `INSERT INTO paciente (nombre, telefono, email, fecha_nacimiento, idioma, responsable_id, relacion_responsable)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(p.nombre, p.telefono ?? null, p.email ?? null, p.fechaNacimiento ?? null, p.idioma, responsableId, r?.relacion ?? null)
        .lastInsertRowid,
    );
    return { id, telefono };
  }

  function enTransaccion<T>(fn: () => T): T {
    db.exec('BEGIN');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  function enlacesMyCare() {
    return { web: dep.integraciones.mycare.enlaceGestion('web'), android: dep.integraciones.mycare.enlaceGestion('android') };
  }

  // §1 · Configuración y datos del hospital
  ruta('GET', '/api/config', () => {
    const h = db.prepare('SELECT * FROM hospital WHERE id = 1').get() as Record<string, string> | undefined;
    return {
      modoReserva: dep.modoReserva,
      hospital: h
        ? { nombre: h.nombre, nombreApp: h.nombre_app, lema: h.lema, direccion: h.direccion, telefono: h.telefono,
            telefonoNota: h.telefono_nota, urgencias: h.urgencias, emergencias: h.emergencias }
        : HOSPITAL,
      myCare: enlacesMyCare(),
    };
  });

  // §2 · Centros y especialidades
  ruta('GET', '/api/centros', () => {
    const filas = db
      .prepare(
        `SELECT c.id AS centerId, c.nombre AS center, e.id, e.nombre, e.acceso_desde_app AS acceso,
           (SELECT COUNT(*) FROM profesional p WHERE p.especialidad_id = e.id AND p.activo = 1) AS profesionales
         FROM center c JOIN especialidad e ON e.center_id = c.id WHERE e.activa = 1 ORDER BY c.orden, e.nombre`,
      )
      .all() as { centerId: number; center: string; id: number; nombre: string; acceso: string; profesionales: number }[];
    const centros = new Map<number, { id: number; nombre: string; especialidades: unknown[] }>();
    for (const f of filas) {
      if (!centros.has(f.centerId)) centros.set(f.centerId, { id: f.centerId, nombre: f.center, especialidades: [] });
      centros.get(f.centerId)!.especialidades.push({
        id: f.id, nombre: f.nombre, acceso: f.acceso, profesionales: f.profesionales, reservable: f.acceso !== 'NO_RECOMENDABLE',
      });
    }
    return [...centros.values()];
  });

  ruta('GET', '/api/especialidades/:id', ({ params }) => {
    const e = db
      .prepare(
        `SELECT e.id, e.nombre, e.acceso_desde_app AS acceso, c.nombre AS center FROM especialidad e
         JOIN center c ON c.id = e.center_id WHERE e.id = ? AND e.activa = 1`,
      )
      .get(Number(params[0])) as { id: number; nombre: string; acceso: string; center: string } | undefined;
    if (!e) throw new ErrorHttp(404, 'Especialidad no encontrada');
    const profesionales = db
      .prepare(
        `SELECT p.id, p.nombre, s.nombre AS subespecialidad FROM profesional p
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.especialidad_id = ? AND p.activo = 1 ORDER BY s.nombre, p.nombre`,
      )
      .all(e.id);
    const subespecialidades = (db.prepare('SELECT nombre FROM subespecialidad WHERE especialidad_id = ? ORDER BY nombre').all(e.id) as {
      nombre: string;
    }[]).map((s) => s.nombre);
    return { ...e, reservable: e.acceso !== 'NO_RECOMENDABLE', subespecialidades, profesionales };
  });

  // Todos los profesionales activos, para el buscador de la app.
  ruta('GET', '/api/profesionales', () =>
    db
      .prepare(
        `SELECT p.id, p.nombre, e.id AS especialidadId, e.nombre AS especialidad, s.nombre AS subespecialidad
         FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.activo = 1 AND e.activa = 1 ORDER BY p.nombre`,
      )
      .all(),
  );

  ruta('GET', '/api/profesionales/:id', ({ params }) => {
    const p = db
      .prepare(
        `SELECT p.id, p.nombre, p.idiomas, p.videollamada, p.duracion_consulta_min, p.pendiente_confirmar,
           e.id AS especialidadId, e.nombre AS especialidad, e.acceso_desde_app AS acceso, c.nombre AS center,
           s.nombre AS subespecialidad
         FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id JOIN center c ON c.id = e.center_id
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.id = ? AND p.activo = 1 AND e.activa = 1`,
      )
      .get(Number(params[0])) as Record<string, unknown> | undefined;
    if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
    return {
      id: p.id, nombre: p.nombre, especialidadId: p.especialidadId, especialidad: p.especialidad, center: p.center,
      subespecialidad: p.subespecialidad, reservable: p.acceso !== 'NO_RECOMENDABLE',
      idiomas: JSON.parse(p.idiomas as string), videollamada: p.videollamada === 1,
      duracionConsultaMin: p.duracion_consulta_min, pendienteConfirmar: p.pendiente_confirmar === 1,
    };
  });

  // §3, §4, §9, §10 · Chat con el asistente
  ruta('POST', '/api/chat', async ({ cuerpo }) => {
    const { mensajes, contexto } = validar(Chat, await cuerpo());
    return responderChat(db, dep.asistente, mensajes, contexto);
  });

  // §6 · Modo SOLICITUD: el paciente pide cita y un Gestor Personal de Salud le llama
  function especialidadReservable(profesionalId?: number, especialidadId?: number): { profesionalId: number | null; especialidadId: number } {
    if (profesionalId !== undefined) {
      const p = db
        .prepare(
          `SELECT p.id, e.id AS esp, e.acceso_desde_app AS acceso FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
           WHERE p.id = ? AND p.activo = 1 AND e.activa = 1`,
        )
        .get(profesionalId) as { id: number; esp: number; acceso: string } | undefined;
      if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
      if (p.acceso === 'NO_RECOMENDABLE') throw new ErrorHttp(400, 'Esta especialidad no se pide como cita desde la app');
      return { profesionalId: p.id, especialidadId: p.esp };
    }
    const e = db
      .prepare('SELECT id, acceso_desde_app AS acceso FROM especialidad WHERE id = ? AND activa = 1')
      .get(especialidadId ?? -1) as { id: number; acceso: string } | undefined;
    if (!e) throw new ErrorHttp(404, 'Especialidad no encontrada');
    if (e.acceso === 'NO_RECOMENDABLE') throw new ErrorHttp(400, 'Esta especialidad no se pide como cita desde la app');
    return { profesionalId: null, especialidadId: e.id };
  }

  ruta('POST', '/api/solicitudes', async ({ cuerpo }) => {
    const s = validar(NuevaSolicitud, await cuerpo());
    if (dep.modoReserva === 'AGENDA' && !s.leLlamamos) {
      throw new ErrorHttp(409, 'En modo AGENDA la cita se reserva directamente en un hueco');
    }
    const destino =
      s.profesionalId !== undefined || s.especialidadId !== undefined
        ? especialidadReservable(s.profesionalId, s.especialidadId)
        : s.leLlamamos
          ? { profesionalId: null, especialidadId: null }
          : (() => {
              throw new ErrorHttp(400, 'Indica un profesional o una especialidad');
            })();
    const codigoSeguimiento = randomUUID();
    const id = enTransaccion(() => {
      const paciente = crearPaciente(s.paciente, s.responsable);
      return Number(
        db
          .prepare(
            `INSERT INTO solicitud_cita (paciente_id, profesional_id, especialidad_id, preferencia_dias, preferencia_horario,
               modalidad, resumen_triaje, prioridad, le_llamamos, telefono_contacto, tipo_pago, aseguradora, idioma,
               consentimiento_en, codigo_seguimiento)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)`,
          )
          .run(
            paciente.id, destino.profesionalId, destino.especialidadId, s.preferenciaDias ?? null, s.preferenciaHorario,
            s.modalidad, s.resumenTriaje ?? null, s.prioridad, s.leLlamamos ? 1 : 0, paciente.telefono, s.tipoPago,
            s.tipoPago === 'POLIZA_REEMBOLSO' ? s.aseguradora ?? null : null, s.paciente.idioma, codigoSeguimiento,
          ).lastInsertRowid,
      );
    });
    return { id, estado: 'PENDIENTE', codigoSeguimiento, myCare: enlacesMyCare() };
  });

  // §6 · Bandeja de gestores
  ruta(
    'GET',
    '/api/gestor/solicitudes',
    () => {
      const filas = db
        .prepare(
          `SELECT s.id, s.estado, s.prioridad, s.creada_en AS creadaEn, s.le_llamamos AS leLlamamos, s.telefono_contacto AS telefono,
             s.preferencia_dias AS preferenciaDias, s.preferencia_horario AS preferenciaHorario, s.modalidad,
             s.resumen_triaje AS resumenTriaje, s.tipo_pago AS tipoPago, s.aseguradora, s.idioma, s.nota_gestor AS nota,
             pa.nombre AS paciente, pa.fecha_nacimiento AS fechaNacimiento, re.nombre AS responsable,
             pa.relacion_responsable AS relacion, pr.nombre AS profesional, e.nombre AS especialidad
           FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
           LEFT JOIN paciente re ON re.id = pa.responsable_id
           LEFT JOIN profesional pr ON pr.id = s.profesional_id
           LEFT JOIN especialidad e ON e.id = s.especialidad_id
           WHERE s.estado IN ('PENDIENTE', 'CONTACTADO')`,
        )
        .all() as { prioridad: number; creadaEn: string; leLlamamos: number }[];
      return ordenarPorPrioridad(filas).map((f) => ({ ...f, leLlamamos: f.leLlamamos === 1 }));
    },
    ['GESTOR', 'ADMIN'],
  );

  ruta(
    'PATCH',
    '/api/gestor/solicitudes/:id',
    async ({ req, params, cuerpo }) => {
      const u = staff(req, ['GESTOR', 'ADMIN']);
      const { estado, nota } = validar(CambioEstado, await cuerpo());
      const s = db
        .prepare(
          `SELECT s.id, s.estado, s.telefono_contacto, pa.nombre AS paciente, pr.nombre AS profesional, e.nombre AS especialidad
           FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
           LEFT JOIN profesional pr ON pr.id = s.profesional_id LEFT JOIN especialidad e ON e.id = s.especialidad_id
           WHERE s.id = ?`,
        )
        .get(Number(params[0])) as
        | { id: number; estado: EstadoSolicitud; telefono_contacto: string; paciente: string; profesional: string | null; especialidad: string | null }
        | undefined;
      if (!s) throw new ErrorHttp(404, 'Solicitud no encontrada');
      if (!puedeCambiarEstado(s.estado, estado)) throw new ErrorHttp(409, `No se puede pasar de ${s.estado} a ${estado}`);
      let mycareRef: string | null = null;
      if (estado === 'CONFIRMADA') {
        mycareRef = (
          await dep.integraciones.mycare.registrarCitaConfirmada({
            origen: 'SOLICITUD', id: s.id, pacienteNombre: s.paciente, pacienteTelefono: s.telefono_contacto,
            profesional: s.profesional, especialidad: s.especialidad, fecha: null,
          })
        ).referencia;
      }
      db.prepare(
        `UPDATE solicitud_cita SET estado = ?, nota_gestor = COALESCE(?, nota_gestor), gestor_id = ?,
           mycare_ref = COALESCE(?, mycare_ref), actualizada_en = datetime('now') WHERE id = ?`,
      ).run(estado, nota ?? null, u.id, mycareRef, s.id);
      return { id: s.id, estado, mycareRef };
    },
  );

  // §6 · Modo AGENDA: reserva directa de huecos ficticios a través de SINA (mock)
  ruta('GET', '/api/profesionales/:id/huecos', async ({ params }) => {
    if (dep.modoReserva !== 'AGENDA') throw new ErrorHttp(409, 'La reserva directa no está activa (MODO_RESERVA=SOLICITUD)');
    const id = Number(params[0]);
    especialidadReservable(id);
    const desde = new Date().toISOString().slice(0, 19);
    const hasta = new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString().slice(0, 19);
    return dep.integraciones.sina.huecosLibres(id, desde, hasta);
  });

  ruta('POST', '/api/citas', async ({ cuerpo }) => {
    if (dep.modoReserva !== 'AGENDA') throw new ErrorHttp(409, 'La reserva directa no está activa (MODO_RESERVA=SOLICITUD)');
    const c = validar(NuevaCita, await cuerpo());
    const hueco = db
      .prepare('SELECT h.id, h.inicio, h.profesional_id AS profesionalId, p.nombre AS profesional FROM hueco h JOIN profesional p ON p.id = h.profesional_id WHERE h.id = ?')
      .get(c.huecoId) as { id: number; inicio: string; profesionalId: number; profesional: string } | undefined;
    if (!hueco) throw new ErrorHttp(404, 'Hueco no encontrado');
    especialidadReservable(hueco.profesionalId);
    // Se valida al paciente antes de bloquear el hueco en la agenda; la llamada a SINA va fuera de la transacción.
    const telefono = validarPaciente(c.paciente, c.responsable);
    let sinaRef: string;
    try {
      sinaRef = (await dep.integraciones.sina.reservar(hueco.id, { nombre: c.paciente.nombre, telefono })).referencia;
    } catch (e) {
      if (e instanceof HuecoNoDisponible) throw new ErrorHttp(409, 'Ese hueco ya no está disponible');
      throw e;
    }
    const codigoSeguimiento = randomUUID();
    const cita = enTransaccion(() => {
      const paciente = crearPaciente(c.paciente, c.responsable);
      const id = Number(
        db
          .prepare(
            `INSERT INTO cita (paciente_id, hueco_id, resumen_triaje, sina_ref, tipo_pago, aseguradora, consentimiento_en, codigo_seguimiento)
             VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?)`,
          )
          .run(paciente.id, hueco.id, c.resumenTriaje ?? null, sinaRef, c.tipoPago,
            c.tipoPago === 'POLIZA_REEMBOLSO' ? c.aseguradora ?? null : null, codigoSeguimiento).lastInsertRowid,
      );
      return { id, pacienteNombre: c.paciente.nombre, telefono: paciente.telefono };
    });
    const { referencia } = await dep.integraciones.mycare.registrarCitaConfirmada({
      origen: 'CITA', id: cita.id, pacienteNombre: cita.pacienteNombre, pacienteTelefono: cita.telefono,
      profesional: hueco.profesional, especialidad: null, fecha: hueco.inicio,
    });
    db.prepare('UPDATE cita SET mycare_ref = ? WHERE id = ?').run(referencia, cita.id);
    return { id: cita.id, inicio: hueco.inicio, profesional: hueco.profesional, codigoSeguimiento, myCare: enlacesMyCare() };
  });

  // §5 · Consultas sin síntomas, con subida de informes
  ruta('POST', '/api/consultas', async ({ cuerpo }) => {
    const c = validar(NuevaConsulta, await cuerpo());
    if (c.tipo === 'SEGUNDA_OPINION' && c.documentos.length === 0) {
      throw new ErrorHttp(400, 'Para una segunda opinión adjunta al menos un informe');
    }
    if (c.tipo === 'INTERNACIONAL' && !c.pais) throw new ErrorHttp(400, 'Indica tu país de residencia');
    if (c.documentos.length > 0 && (c.tipo === 'INTERNACIONAL' || c.tipo === 'SEGUNDA_OPINION') && !c.idiomaInformes) {
      throw new ErrorHttp(400, 'Indica si los informes están en español o en inglés');
    }
    const archivos = c.documentos.map((d) => {
      if (!MIMES_DOCUMENTO.includes(d.mime)) throw new ErrorHttp(400, `Formato no admitido: ${d.nombre} (PDF, JPG o PNG)`);
      const datos = Buffer.from(d.base64, 'base64');
      if (datos.length === 0 || datos.length > MAX_BYTES_DOCUMENTO) throw new ErrorHttp(400, `${d.nombre}: máximo 10 MB`);
      return { ...d, datos };
    });
    const equipo = EQUIPO_DESTINO[c.tipo];
    const codigoSeguimiento = randomUUID();
    const id = enTransaccion(() => {
      const paciente = crearPaciente(c.paciente, c.responsable);
      const consultaId = Number(
        db
          .prepare(
            `INSERT INTO consulta_especial (tipo, paciente_id, motivo, pais, destino_viaje, fecha_viaje, idioma_informes, equipo_destino,
               consentimiento_en, codigo_seguimiento)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)`,
          )
          .run(c.tipo, paciente.id, c.motivo ?? null, c.pais ?? null, c.destinoViaje ?? null, c.fechaViaje ?? null,
            c.idiomaInformes ?? null, equipo, codigoSeguimiento).lastInsertRowid,
      );
      const carpeta = join(dep.carpetaSubidas, String(consultaId));
      if (archivos.length) mkdirSync(carpeta, { recursive: true });
      archivos.forEach((a, i) => {
        const seguro = `${i + 1}_${a.nombre.replace(/[^\w.-]+/g, '_').slice(0, 80)}`;
        const ruta = join(carpeta, seguro);
        writeFileSync(ruta, a.datos);
        db.prepare('INSERT INTO documento (consulta_id, nombre, mime, tamano_bytes, ruta) VALUES (?, ?, ?, ?, ?)').run(
          consultaId, a.nombre, a.mime, a.datos.length, ruta,
        );
      });
      return consultaId;
    });
    return { id, equipoDestino: equipo, documentos: archivos.length, codigoSeguimiento };
  });

  // "Mis citas": el paciente consulta el estado de lo que pidió con los códigos guardados en su dispositivo.
  // Los códigos son aleatorios e imposibles de adivinar; solo se devuelven datos mínimos, sin nombre ni teléfono.
  ruta('GET', '/api/seguimiento', ({ req }) => {
    const codigos = (new URL(req.url ?? '/', 'http://x').searchParams.get('codigos') ?? '')
      .split(',').map((c) => c.trim()).filter((c) => /^[0-9a-f-]{36}$/.test(c)).slice(0, 50);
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
        `SELECT c.codigo_seguimiento AS codigo, 'CITA' AS tipo, 'CONFIRMADA' AS estado, 0 AS leLlamamos, c.creada_en AS creadaEn,
           pr.nombre AS profesional, NULL AS especialidad, h.inicio AS fecha
         FROM cita c JOIN hueco h ON h.id = c.hueco_id JOIN profesional pr ON pr.id = h.profesional_id
         WHERE c.codigo_seguimiento IN (${marcas})`,
      ).all(...codigos),
      ...db.prepare(
        `SELECT codigo_seguimiento AS codigo, 'CONSULTA_' || tipo AS tipo, estado, 0 AS leLlamamos, creada_en AS creadaEn,
           NULL AS profesional, equipo_destino AS especialidad, NULL AS fecha
         FROM consulta_especial WHERE codigo_seguimiento IN (${marcas})`,
      ).all(...codigos),
    ] as { leLlamamos: number; creadaEn: string }[];
    return filas
      .map((f) => ({ ...f, leLlamamos: f.leLlamamos === 1 }))
      .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
  });

  // §1 y §11 · Panel ADMIN: lo que falta confirmar con el hospital
  ruta(
    'GET',
    '/api/admin/pendientes',
    () => {
      const profesionales = (db
        .prepare(
          `SELECT p.id, p.nombre, e.nombre AS especialidad, p.activo, p.idiomas, p.videollamada,
             p.duracion_consulta_min AS duracionConsultaMin, p.agenda_online AS agendaOnline, p.nota_pendiente AS nota
           FROM profesional p LEFT JOIN especialidad e ON e.id = p.especialidad_id
           WHERE p.pendiente_confirmar = 1 ORDER BY p.especialidad_id IS NOT NULL, p.nombre`,
        )
        .all() as Record<string, unknown>[]).map((p) => ({
        ...p, activo: p.activo === 1, videollamada: p.videollamada === 1, agendaOnline: p.agendaOnline === 1,
        idiomas: JSON.parse(p.idiomas as string), pendienteConfirmar: true,
      }));
      const especialidades = db
        .prepare("SELECT id, nombre, activa FROM especialidad WHERE pendiente_confirmar = 1 ORDER BY nombre")
        .all();
      const temas = db.prepare('SELECT clave, tema, detalle, estado FROM pendiente_hospital ORDER BY id').all();
      return { profesionales, especialidades, temas };
    },
    ['ADMIN'],
  );

  ruta(
    'PATCH',
    '/api/admin/profesionales/:id',
    async ({ params, cuerpo }) => {
      const c = validar(CambioProfesional, await cuerpo());
      const id = Number(params[0]);
      const p = db.prepare('SELECT id, especialidad_id FROM profesional WHERE id = ?').get(id) as
        | { id: number; especialidad_id: number | null }
        | undefined;
      if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
      let especialidadId = p.especialidad_id;
      if (c.especialidad) {
        const e = db.prepare('SELECT id FROM especialidad WHERE nombre = ?').get(c.especialidad) as { id: number } | undefined;
        if (!e) throw new ErrorHttp(400, 'Especialidad desconocida');
        especialidadId = e.id;
      }
      if (c.confirmar && especialidadId === null) throw new ErrorHttp(400, 'Antes de confirmar, asigna una especialidad');
      db.prepare(
        `UPDATE profesional SET
           idiomas = COALESCE(?, idiomas), videollamada = COALESCE(?, videollamada),
           duracion_consulta_min = COALESCE(?, duracion_consulta_min), agenda_online = COALESCE(?, agenda_online),
           especialidad_id = ?, activo = CASE WHEN ? IS NULL THEN 0 ELSE 1 END,
           pendiente_confirmar = CASE WHEN ? = 1 THEN 0 ELSE pendiente_confirmar END
         WHERE id = ?`,
      ).run(
        c.idiomas ? JSON.stringify(c.idiomas) : null,
        c.videollamada === undefined ? null : c.videollamada ? 1 : 0,
        c.duracionConsultaMin ?? null,
        c.agendaOnline === undefined ? null : c.agendaOnline ? 1 : 0,
        especialidadId, especialidadId, c.confirmar ? 1 : 0, id,
      );
      return { id, confirmado: c.confirmar === true };
    },
    ['ADMIN'],
  );

  ruta(
    'PATCH',
    '/api/admin/especialidades/:id',
    async ({ params, cuerpo }) => {
      const { activa } = validar(z.object({ activa: z.boolean() }), await cuerpo());
      const r = db
        .prepare('UPDATE especialidad SET activa = ?, pendiente_confirmar = 0 WHERE id = ?')
        .run(activa ? 1 : 0, Number(params[0]));
      if (r.changes === 0) throw new ErrorHttp(404, 'Especialidad no encontrada');
      return { id: Number(params[0]), activa };
    },
    ['ADMIN'],
  );

  ruta(
    'PATCH',
    '/api/admin/temas/:clave',
    async ({ params, cuerpo }) => {
      const { estado } = validar(z.object({ estado: z.enum(['PENDIENTE', 'RESUELTO']) }), await cuerpo());
      const r = db
        .prepare(
          `UPDATE pendiente_hospital SET estado = ?, resuelto_en = CASE WHEN ? = 'RESUELTO' THEN datetime('now') END WHERE clave = ?`,
        )
        .run(estado, estado, params[0]);
      if (r.changes === 0) throw new ErrorHttp(404, 'Tema no encontrado');
      return { clave: params[0], estado };
    },
    ['ADMIN'],
  );

  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      if (req.method === 'OPTIONS') return responderCors(res);
      const camino = (req.url ?? '/').split('?')[0];
      for (const r of rutas) {
        const m = r.metodo === req.method ? r.patron.exec(camino) : null;
        if (!m) continue;
        if (r.rol) staff(req, r.rol);
        const resultado = await r.fn({ req, params: m.slice(1), cuerpo: () => leerJson(req) });
        return responder(res, 200, resultado);
      }
      responder(res, 404, { error: 'Ruta no encontrada' });
    } catch (e) {
      if (e instanceof ErrorHttp) return responder(res, e.estado, { error: e.message });
      console.error(e);
      responder(res, 500, { error: 'Error interno del servidor' });
    }
  });
}
