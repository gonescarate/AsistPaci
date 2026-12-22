// Abre la base de datos SQLite y aplica las migraciones pendientes, en orden y una sola vez cada una.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type BD = DatabaseSync;

export const CARPETA_MIGRACIONES = join(__dirname, 'migraciones');

export function abrirBD(ruta: string): BD {
  if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

export function listarMigraciones(carpeta = CARPETA_MIGRACIONES): string[] {
  return readdirSync(carpeta)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();
}

export function migracionesAplicadas(db: BD): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    aplicada_en TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  return (db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: string }[]).map(
    (r) => r.version,
  );
}

// Aplica las migraciones que falten. Cada una va en su propia transacción: si falla, no deja nada a medias.
export function migrar(db: BD, carpeta = CARPETA_MIGRACIONES, hasta?: string): string[] {
  const hechas = new Set(migracionesAplicadas(db));
  const nuevas: string[] = [];
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const archivo of listarMigraciones(carpeta)) {
      if (hasta && archivo > hasta) break;
      if (hechas.has(archivo)) continue;
      db.exec('BEGIN');
      try {
        db.exec(readFileSync(join(carpeta, archivo), 'utf8'));
        db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(archivo);
        db.exec('COMMIT');
        nuevas.push(archivo);
      } catch (e) {
        db.exec('ROLLBACK');
        throw new Error(`Falló la migración ${archivo}: ${(e as Error).message}`);
      }
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  return nuevas;
}
