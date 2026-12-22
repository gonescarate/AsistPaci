// Agenda del médico (BLOQUE 3): huecos calculados desde el horario y las ausencias, citas sin solapes,
// cambios y cancelaciones con aviso al paciente, y recordatorio 24 h antes.
import { aHora, fechaLegible, madridAUtc, minutos, sumarDias, utcAMadrid } from '../../src/logica/zonaHoraria';
import { ErrorHttp } from '../api/http';
import type { Servicios } from '../api/servicios';
import type { BD } from '../db/conexion';

export type Modalidad = 'PRESENCIAL' | 'VIDEOLLAMADA';

export interface Hueco { inicio: string; fin: string; modalidad: Modalidad }

export interface Horario { diaSemana: number; horaInicio: string; horaFin: string; modalidad: Modalidad; duracionMin: number }

export function leerHorario(db: BD, profesionalId: number): Horario[] {
  return db.prepare(
    `SELECT dia_semana AS diaSemana, hora_inicio AS horaInicio, hora_fin AS horaFin, modalidad, duracion_min AS duracionMin
     FROM horario WHERE profesional_id = ? ORDER BY dia_semana, hora_inicio`,
  ).all(profesionalId) as unknown as Horario[];
}

export function guardarHorario(db: BD, profesionalId: number, franjas: Horario[]) {
  // Dos franjas del mismo día no pueden solaparse.
  for (const a of franjas) {
    if (a.horaInicio >= a.horaFin) throw new ErrorHttp(400, `Franja no válida: ${a.horaInicio}-${a.horaFin}`);
    for (const b of franjas) {
      if (a !== b && a.diaSemana === b.diaSemana && a.horaInicio < b.horaFin && b.horaInicio < a.horaFin) {
        throw new ErrorHttp(400, 'Hay franjas del mismo día que se solapan');
      }
    }
  }
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM horario WHERE profesional_id = ?').run(profesionalId);
    const ins = db.prepare('INSERT INTO horario (profesional_id, dia_semana, hora_inicio, hora_fin, modalidad, duracion_min) VALUES (?, ?, ?, ?, ?, ?)');
    for (const f of franjas) ins.run(profesionalId, f.diaSemana, f.horaInicio, f.horaFin, f.modalidad, f.duracionMin);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// Huecos libres de un médico entre dos instantes (UTC). Excluye ausencias, citas programadas y lo ya pasado.
export function huecosLibres(db: BD, profesionalId: number, desde: Date, hasta: Date, ahora: Date): Hueco[] {
  const horario = leerHorario(db, profesionalId);
  if (horario.length === 0) return [];
  const ausencias = db.prepare('SELECT desde, hasta FROM ausencia WHERE profesional_id = ? AND hasta > ? AND desde < ?')
    .all(profesionalId, desde.toISOString(), hasta.toISOString()) as { desde: string; hasta: string }[];
  const citas = db.prepare("SELECT inicio, fin FROM cita WHERE profesional_id = ? AND estado = 'PROGRAMADA' AND fin > ? AND inicio < ?")
    .all(profesionalId, desde.toISOString(), hasta.toISOString()) as { inicio: string; fin: string }[];
  const solapa = (a: { inicio: string; fin: string }, b: { inicio: string; fin: string }) => a.inicio < b.fin && b.inicio < a.fin;

  const huecos: Hueco[] = [];
  const vistos = new Set<string>();
  const ultimo = utcAMadrid(hasta).fecha;
  for (let fecha = utcAMadrid(desde).fecha; fecha <= ultimo; fecha = sumarDias(fecha, 1)) {
    const dia = utcAMadrid(madridAUtc(fecha, '12:00')!).diaSemana;
    for (const f of horario.filter((h) => h.diaSemana === dia)) {
      for (let m = minutos(f.horaInicio); m + f.duracionMin <= minutos(f.horaFin); m += f.duracionMin) {
        const ini = madridAUtc(fecha, aHora(m));
        if (!ini) continue; // hora que no existe (cambio de hora de primavera)
        const fin = new Date(ini.getTime() + f.duracionMin * 60000);
        const h = { inicio: ini.toISOString(), fin: fin.toISOString(), modalidad: f.modalidad };
        if (ini < desde || ini >= hasta || ini <= ahora || vistos.has(h.inicio)) continue;
        if (ausencias.some((a) => solapa({ inicio: a.desde, fin: a.hasta }, h)) || citas.some((c) => solapa(c, h))) continue;
        vistos.add(h.inicio);
        huecos.push(h);
      }
    }
  }
  return huecos.sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export interface NuevaCita {
  profesionalId: number;
  inicio: string;
  pacienteId: number;
  cuentaId: number | null;
  solicitudId?: number | null;
  modalidad?: Modalidad;
  resumenTriaje?: string | null;
  tipoPago?: string;
  aseguradora?: string | null;
  enlaceVideo?: string | null;
  consentimientoEn?: string | null;
  codigoSeguimiento?: string | null;
  simulado?: boolean;
}

function huecoExacto(srv: Servicios, profesionalId: number, inicio: string): Hueco {
  const ini = new Date(inicio);
  if (isNaN(ini.getTime())) throw new ErrorHttp(400, 'Hora no válida');
  const h = huecosLibres(srv.db, profesionalId, ini, new Date(ini.getTime() + 60000), srv.ahora()).find((x) => x.inicio === ini.toISOString());
  if (!h) throw new ErrorHttp(409, 'Ese hueco ya no está disponible');
  return h;
}

// Crea la cita si el hueco sigue libre. La comprobación y la escritura van en la misma transacción
// y el índice único impide que dos reservas simultáneas cojan el mismo hueco.
export function crearCita(srv: Servicios, c: NuevaCita): { id: number; inicio: string; fin: string; modalidad: Modalidad } {
  return srv.enTransaccion(() => {
    const h = huecoExacto(srv, c.profesionalId, c.inicio);
    const modalidad = c.modalidad ?? h.modalidad;
    try {
      const id = Number(srv.db.prepare(
        `INSERT INTO cita (paciente_id, cuenta_id, profesional_id, solicitud_id, inicio, fin, modalidad, resumen_triaje, tipo_pago, aseguradora,
           enlace_video, consentimiento_en, codigo_seguimiento, creada_en, simulado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(c.pacienteId, c.cuentaId, c.profesionalId, c.solicitudId ?? null, h.inicio, h.fin, modalidad, c.resumenTriaje ?? null,
        c.tipoPago ?? 'PRIVADO', c.aseguradora ?? null, c.enlaceVideo ?? null, c.consentimientoEn ?? null, c.codigoSeguimiento ?? null,
        srv.ahora().toISOString(), c.simulado ? 1 : 0).lastInsertRowid);
      return { id, inicio: h.inicio, fin: h.fin, modalidad };
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new ErrorHttp(409, 'Ese hueco ya no está disponible');
      throw e;
    }
  });
}

interface FilaCita {
  id: number; estado: string; inicio: string; fin: string; profesional_id: number; cuenta_id: number | null; modalidad: Modalidad;
  enlace_video: string | null; profesional: string;
}

export function leerCita(db: BD, id: number): FilaCita {
  const c = db.prepare(
    `SELECT c.id, c.estado, c.inicio, c.fin, c.profesional_id, c.cuenta_id, c.modalidad, c.enlace_video, p.nombre AS profesional
     FROM cita c JOIN profesional p ON p.id = c.profesional_id WHERE c.id = ?`,
  ).get(id) as FilaCita | undefined;
  if (!c) throw new ErrorHttp(404, 'Cita no encontrada');
  return c;
}

export function cancelarCita(srv: Servicios, id: number, por: string) {
  const c = leerCita(srv.db, id);
  if (c.estado !== 'PROGRAMADA') throw new ErrorHttp(409, 'La cita ya no está programada');
  srv.db.prepare("UPDATE cita SET estado = 'CANCELADA', cancelada_por = ?, cancelada_en = ? WHERE id = ?").run(por, srv.ahora().toISOString(), id);
}

// Mueve la cita a otro hueco libre del mismo médico; el hueco anterior queda libre.
export function cambiarCita(srv: Servicios, id: number, nuevoInicio: string) {
  const c = leerCita(srv.db, id);
  if (c.estado !== 'PROGRAMADA') throw new ErrorHttp(409, 'La cita ya no está programada');
  srv.enTransaccion(() => {
    // Se libera un momento el hueco actual para que no cuente como ocupado al comprobar el nuevo.
    srv.db.prepare("UPDATE cita SET estado = 'CANCELADA' WHERE id = ?").run(id);
    const h = huecoExacto(srv, c.profesional_id, nuevoInicio);
    srv.db.prepare("UPDATE cita SET estado = 'PROGRAMADA', inicio = ?, fin = ?, recordatorio_enviado_en = NULL WHERE id = ?").run(h.inicio, h.fin, id);
  });
}

// Email y aviso en la app al paciente (si tiene cuenta). Sin datos de salud.
export async function avisarCita(srv: Servicios, id: number, tipo: 'CITA_CONFIRMADA' | 'CITA_CAMBIADA' | 'CITA_CANCELADA' | 'RECORDATORIO') {
  const c = leerCita(srv.db, id);
  if (!c.cuenta_id) return;
  const cuenta = srv.db.prepare('SELECT email, idioma FROM cuenta WHERE id = ? AND eliminada_en IS NULL').get(c.cuenta_id) as
    | { email: string; idioma: 'es' | 'en' } | undefined;
  if (!cuenta) return;
  const fecha = fechaLegible(c.inicio, cuenta.idioma);
  await srv.enviarEmail(cuenta.email, cuenta.idioma, { tipo, fecha, profesional: c.profesional, enlaceVideo: c.enlace_video });
  const titulos = {
    es: { CITA_CONFIRMADA: 'Tu cita está confirmada', CITA_CAMBIADA: 'Tu cita ha cambiado', CITA_CANCELADA: 'Tu cita se ha cancelado', RECORDATORIO: 'Tienes cita mañana' },
    en: { CITA_CONFIRMADA: 'Your appointment is confirmed', CITA_CAMBIADA: 'Your appointment has changed', CITA_CANCELADA: 'Your appointment has been cancelled', RECORDATORIO: 'You have an appointment tomorrow' },
  };
  srv.notificar(c.cuenta_id, tipo, titulos[cuenta.idioma][tipo], '/cuenta/pedidos');
}

// Recordatorio por email 24 h antes (lo llama una tarea programada en el servidor). Devuelve cuántos ha enviado.
export async function enviarRecordatorios(srv: Servicios, ahora: Date): Promise<number> {
  const desde = new Date(ahora.getTime() + 23 * 3600 * 1000).toISOString();
  const hasta = new Date(ahora.getTime() + 25 * 3600 * 1000).toISOString();
  const citas = srv.db.prepare(
    "SELECT id FROM cita WHERE estado = 'PROGRAMADA' AND recordatorio_enviado_en IS NULL AND inicio > ? AND inicio <= ? AND cuenta_id IS NOT NULL",
  ).all(desde, hasta) as { id: number }[];
  for (const { id } of citas) {
    srv.db.prepare('UPDATE cita SET recordatorio_enviado_en = ? WHERE id = ?').run(ahora.toISOString(), id);
    await avisarCita(srv, id, 'RECORDATORIO');
  }
  return citas.length;
}
