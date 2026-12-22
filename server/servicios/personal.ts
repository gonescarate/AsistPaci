// Alta del personal e invitaciones para crear la contraseña.
import { randomBytes } from 'node:crypto';
import type { Rol } from '../api/enrutador';
import { ErrorHttp } from '../api/http';
import type { Servicios } from '../api/servicios';
import { normalizarEmail } from '../auth/codigos';

export const DURACION_INVITACION_MS = 72 * 3600 * 1000;

export interface NuevoPersonal { nombre: string; email: string; rol: Rol; profesionalId?: number | null }

export function crearPersonal(srv: Servicios, p: NuevoPersonal): number {
  const email = normalizarEmail(p.email);
  if (srv.db.prepare('SELECT 1 FROM staff_user WHERE email = ?').get(email)) throw new ErrorHttp(409, 'Ya existe una persona con ese email');
  if (p.rol === 'MEDICO') {
    if (!p.profesionalId) throw new ErrorHttp(400, 'Un médico debe estar enlazado a su ficha de profesional');
    if (!srv.db.prepare('SELECT 1 FROM profesional WHERE id = ?').get(p.profesionalId)) throw new ErrorHttp(404, 'Profesional no encontrado');
    if (srv.db.prepare('SELECT 1 FROM staff_user WHERE profesional_id = ?').get(p.profesionalId)) {
      throw new ErrorHttp(409, 'Ese profesional ya tiene una cuenta');
    }
  }
  return Number(srv.db.prepare('INSERT INTO staff_user (nombre, email, rol, profesional_id, activo, creado_en) VALUES (?, ?, ?, ?, 1, ?)')
    .run(p.nombre, email, p.rol, p.rol === 'MEDICO' ? p.profesionalId! : null, srv.ahora().toISOString()).lastInsertRowid);
}

// Crea una invitación y devuelve el enlace para crear la contraseña.
export function crearInvitacion(srv: Servicios, staffId: number): string {
  const token = randomBytes(32).toString('base64url');
  const ahora = srv.ahora();
  srv.db.prepare('UPDATE invitacion_staff SET usada_en = ? WHERE staff_id = ? AND usada_en IS NULL').run(ahora.toISOString(), staffId);
  srv.db.prepare('INSERT INTO invitacion_staff (staff_id, token_hash, expira_en, creada_en) VALUES (?, ?, ?, ?)')
    .run(staffId, srv.cif.hash(`inv:${token}`), new Date(ahora.getTime() + DURACION_INVITACION_MS).toISOString(), ahora.toISOString());
  return `${srv.dep.config.urlApp}/staff/invitacion?token=${token}`;
}

export async function invitar(srv: Servicios, staffId: number): Promise<string> {
  const p = srv.db.prepare('SELECT email, rol FROM staff_user WHERE id = ?').get(staffId) as { email: string; rol: string };
  const enlace = crearInvitacion(srv, staffId);
  const rol = { ADMIN: 'administrador/a', GESTOR: 'Gestor/a Personal de Salud', MEDICO: 'médico/a' }[p.rol] ?? p.rol;
  await srv.enviarEmail(p.email, 'es', { tipo: 'INVITACION_STAFF', enlace, rol });
  return enlace;
}
