// Sesiones con token de acceso corto y token de renovación. En la base de datos solo se guardan sus hashes.
import { randomBytes } from 'node:crypto';
import type { BD } from '../db/conexion';
import type { Cifrador } from '../seguridad/cifrado';

export const DURACION_ACCESO_MS = 15 * 60 * 1000;
export const DURACION_RENOVACION_MS = 30 * 24 * 3600 * 1000;
// Personal: la sesión caduca tras 30 minutos sin actividad.
export const INACTIVIDAD_STAFF_MS = 30 * 60 * 1000;

export type TipoSesion = 'PACIENTE' | 'STAFF';

export interface Tokens {
  acceso: string;
  accesoExpira: string;
  renovacion: string | null;
}

export interface SesionValida {
  id: number;
  tipo: TipoSesion;
  cuentaId: number | null;
  staffId: number | null;
}

const token = () => randomBytes(32).toString('base64url');
const en = (ahora: Date, ms: number) => new Date(ahora.getTime() + ms).toISOString();

export function crearSesion(db: BD, cif: Cifrador, tipo: TipoSesion, id: number, ahora: Date): Tokens {
  const acceso = token();
  // El personal no tiene token de renovación: su sesión se mantiene mientras haya actividad.
  const renovacion = tipo === 'PACIENTE' ? token() : null;
  const accesoExpira = en(ahora, tipo === 'PACIENTE' ? DURACION_ACCESO_MS : INACTIVIDAD_STAFF_MS);
  db.prepare(
    `INSERT INTO sesion (tipo, cuenta_id, staff_id, acceso_hash, acceso_expira, renovacion_hash, renovacion_expira, ultima_actividad, creada_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    tipo, tipo === 'PACIENTE' ? id : null, tipo === 'STAFF' ? id : null, cif.hash(acceso), accesoExpira,
    renovacion ? cif.hash(renovacion) : null, renovacion ? en(ahora, DURACION_RENOVACION_MS) : null,
    ahora.toISOString(), ahora.toISOString(),
  );
  return { acceso, accesoExpira, renovacion };
}

export function validarAcceso(db: BD, cif: Cifrador, acceso: string, ahora: Date): SesionValida | null {
  const s = db
    .prepare('SELECT id, tipo, cuenta_id, staff_id, acceso_expira, ultima_actividad FROM sesion WHERE acceso_hash = ? AND cerrada_en IS NULL')
    .get(cif.hash(acceso)) as { id: number; tipo: TipoSesion; cuenta_id: number | null; staff_id: number | null; acceso_expira: string; ultima_actividad: string } | undefined;
  if (!s) return null;
  const iso = ahora.toISOString();
  if (s.tipo === 'PACIENTE') {
    if (s.acceso_expira < iso) return null;
  } else {
    // Personal: caduca por inactividad; cada petición válida alarga la sesión.
    if (new Date(s.ultima_actividad).getTime() + INACTIVIDAD_STAFF_MS < ahora.getTime()) {
      db.prepare('UPDATE sesion SET cerrada_en = ? WHERE id = ?').run(iso, s.id);
      return null;
    }
  }
  db.prepare('UPDATE sesion SET ultima_actividad = ? WHERE id = ?').run(iso, s.id);
  return { id: s.id, tipo: s.tipo, cuentaId: s.cuenta_id, staffId: s.staff_id };
}

// Cambia la pareja de tokens (rotación): el token de renovación usado deja de valer.
export function renovarSesion(db: BD, cif: Cifrador, renovacion: string, ahora: Date): (Tokens & { cuentaId: number }) | null {
  const s = db
    .prepare("SELECT id, cuenta_id, renovacion_expira FROM sesion WHERE renovacion_hash = ? AND cerrada_en IS NULL AND tipo = 'PACIENTE'")
    .get(cif.hash(renovacion)) as { id: number; cuenta_id: number; renovacion_expira: string } | undefined;
  if (!s || s.renovacion_expira < ahora.toISOString()) return null;
  const acceso = token();
  const nuevaRenovacion = token();
  const accesoExpira = en(ahora, DURACION_ACCESO_MS);
  db.prepare(
    'UPDATE sesion SET acceso_hash = ?, acceso_expira = ?, renovacion_hash = ?, renovacion_expira = ?, ultima_actividad = ? WHERE id = ?',
  ).run(cif.hash(acceso), accesoExpira, cif.hash(nuevaRenovacion), en(ahora, DURACION_RENOVACION_MS), ahora.toISOString(), s.id);
  return { acceso, accesoExpira, renovacion: nuevaRenovacion, cuentaId: s.cuenta_id };
}

export function cerrarSesion(db: BD, sesionId: number, ahora: Date) {
  db.prepare('UPDATE sesion SET cerrada_en = ? WHERE id = ? AND cerrada_en IS NULL').run(ahora.toISOString(), sesionId);
}

export function cerrarTodas(db: BD, tipo: TipoSesion, id: number, ahora: Date) {
  const col = tipo === 'PACIENTE' ? 'cuenta_id' : 'staff_id';
  db.prepare(`UPDATE sesion SET cerrada_en = ? WHERE tipo = ? AND ${col} = ? AND cerrada_en IS NULL`).run(ahora.toISOString(), tipo, id);
}
