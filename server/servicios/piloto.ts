// BLOQUE 8 — Piloto acotado: qué Centers, especialidades y profesionales participan.
// Una especialidad participa si está marcada o, si no se ha decidido nada para ella, si su Center participa.
// Un profesional, igual respecto a su especialidad.
import type { BD } from '../db/conexion';

// Expresiones SQL (alias c = center, e = especialidad, p = profesional).
export const SQL_ESPECIALIDAD_EN_PILOTO = 'COALESCE(e.en_piloto, c.en_piloto, 0) = 1';
export const SQL_PROFESIONAL_EN_PILOTO = 'COALESCE(p.en_piloto, e.en_piloto, c.en_piloto, 0) = 1';

// Configuración inicial de ejemplo (TAREA-COMPLETA.md, bloque 8).
export const PILOTO_INICIAL = {
  centers: ['Orthopedic & Trauma Center'],
  especialidades: ['Medicina Interna', 'Dermatología y Venereología'],
};

export function pilotoActivo(db: BD): boolean {
  return (db.prepare("SELECT valor FROM ajuste WHERE clave = 'piloto_activo'").get() as { valor: string } | undefined)?.valor === '1';
}

export function activarPiloto(db: BD, activo: boolean, ahora: Date) {
  db.prepare(
    `INSERT INTO ajuste (clave, valor, actualizado_en) VALUES ('piloto_activo', ?, ?)
     ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en`,
  ).run(activo ? '1' : '0', ahora.toISOString());
}

// Ids de las especialidades que participan (todas si el piloto no está activo).
export function especialidadesEnPiloto(db: BD): Set<number> | null {
  if (!pilotoActivo(db)) return null;
  const filas = db.prepare(
    `SELECT e.id FROM especialidad e JOIN center c ON c.id = e.center_id WHERE ${SQL_ESPECIALIDAD_EN_PILOTO}`,
  ).all() as { id: number }[];
  return new Set(filas.map((f) => f.id));
}

export function profesionalesEnPiloto(db: BD): Set<number> | null {
  if (!pilotoActivo(db)) return null;
  const filas = db.prepare(
    `SELECT p.id FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id JOIN center c ON c.id = e.center_id
     WHERE ${SQL_PROFESIONAL_EN_PILOTO}`,
  ).all() as { id: number }[];
  return new Set(filas.map((f) => f.id));
}

// Carga la configuración de ejemplo una sola vez (no pisa lo que ADMIN haya cambiado). El piloto empieza desactivado.
export function sembrarPiloto(db: BD, ahora = new Date()) {
  if (db.prepare("SELECT 1 FROM ajuste WHERE clave = 'piloto_configurado'").get()) return;
  for (const c of PILOTO_INICIAL.centers) db.prepare('UPDATE center SET en_piloto = 1 WHERE nombre = ?').run(c);
  for (const e of PILOTO_INICIAL.especialidades) db.prepare('UPDATE especialidad SET en_piloto = 1 WHERE nombre = ?').run(e);
  db.prepare("INSERT INTO ajuste (clave, valor, actualizado_en) VALUES ('piloto_configurado', '1', ?)").run(ahora.toISOString());
  db.prepare("INSERT OR IGNORE INTO ajuste (clave, valor, actualizado_en) VALUES ('piloto_activo', '0', ?)").run(ahora.toISOString());
}

export function estadoPiloto(db: BD) {
  const centers = db.prepare('SELECT id, nombre, en_piloto AS enPiloto FROM center ORDER BY orden').all() as { id: number; nombre: string; enPiloto: number }[];
  const especialidades = db.prepare(
    `SELECT e.id, e.nombre, e.center_id AS centerId, e.en_piloto AS enPiloto, ${SQL_ESPECIALIDAD_EN_PILOTO} AS participa
     FROM especialidad e JOIN center c ON c.id = e.center_id WHERE e.activa = 1 ORDER BY e.nombre`,
  ).all() as { id: number; nombre: string; centerId: number; enPiloto: number | null; participa: number }[];
  const profesionales = db.prepare(
    `SELECT p.id, p.nombre, p.especialidad_id AS especialidadId, p.en_piloto AS enPiloto, ${SQL_PROFESIONAL_EN_PILOTO} AS participa
     FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id JOIN center c ON c.id = e.center_id
     WHERE p.activo = 1 ORDER BY p.nombre`,
  ).all() as { id: number; nombre: string; especialidadId: number; enPiloto: number | null; participa: number }[];
  const tri = (v: number | null) => (v === null ? null : v === 1);
  return {
    activo: pilotoActivo(db),
    centers: centers.map((c) => ({ ...c, enPiloto: c.enPiloto === 1 })),
    especialidades: especialidades.map((e) => ({ ...e, enPiloto: tri(e.enPiloto), participa: e.participa === 1 })),
    profesionales: profesionales.map((p) => ({ ...p, enPiloto: tri(p.enPiloto), participa: p.participa === 1 })),
  };
}
