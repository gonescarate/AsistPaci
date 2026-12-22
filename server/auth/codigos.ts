// Códigos de 6 dígitos enviados por email. Caducan a los 10 minutos, admiten 5 intentos y solo se guarda su hash.
import { randomInt } from 'node:crypto';
import type { BD } from '../db/conexion';
import type { Cifrador } from '../seguridad/cifrado';

export const CADUCIDAD_CODIGO_MS = 10 * 60 * 1000;
export const MAX_INTENTOS = 5;

export type Proposito = 'PACIENTE' | 'STAFF';
export type ResultadoCodigo = 'OK' | 'INCORRECTO' | 'CADUCADO' | 'AGOTADO' | 'INEXISTENTE';

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Crea un código nuevo (anula los anteriores) y lo devuelve en claro para enviarlo por email.
export function crearCodigo(db: BD, cif: Cifrador, email: string, proposito: Proposito, ahora: Date): string {
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const e = normalizarEmail(email);
  db.prepare("UPDATE codigo_acceso SET usado_en = ? WHERE email = ? AND proposito = ? AND usado_en IS NULL")
    .run(ahora.toISOString(), e, proposito);
  db.prepare('INSERT INTO codigo_acceso (email, proposito, codigo_hash, expira_en, creado_en) VALUES (?, ?, ?, ?, ?)')
    .run(e, proposito, cif.hash(`${e}:${codigo}`), new Date(ahora.getTime() + CADUCIDAD_CODIGO_MS).toISOString(), ahora.toISOString());
  return codigo;
}

export function verificarCodigo(db: BD, cif: Cifrador, email: string, codigo: string, proposito: Proposito, ahora: Date): ResultadoCodigo {
  const e = normalizarEmail(email);
  const fila = db
    .prepare('SELECT id, codigo_hash, expira_en, intentos FROM codigo_acceso WHERE email = ? AND proposito = ? AND usado_en IS NULL ORDER BY id DESC LIMIT 1')
    .get(e, proposito) as { id: number; codigo_hash: string; expira_en: string; intentos: number } | undefined;
  if (!fila) return 'INEXISTENTE';
  if (fila.intentos >= MAX_INTENTOS) return 'AGOTADO';
  if (fila.expira_en < ahora.toISOString()) return 'CADUCADO';
  if (!cif.igualHash(`${e}:${codigo.trim()}`, fila.codigo_hash)) {
    db.prepare('UPDATE codigo_acceso SET intentos = intentos + 1 WHERE id = ?').run(fila.id);
    return fila.intentos + 1 >= MAX_INTENTOS ? 'AGOTADO' : 'INCORRECTO';
  }
  db.prepare('UPDATE codigo_acceso SET usado_en = ? WHERE id = ?').run(ahora.toISOString(), fila.id);
  return 'OK';
}
