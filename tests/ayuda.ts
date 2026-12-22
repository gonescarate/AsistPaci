// Utilidades comunes de los tests: base de datos en memoria migrada y con datos.
import { abrirBD, migrar, type BD } from '../server/db/conexion';
import { sembrarDatosReales, sembrarFicticios } from '../server/db/seed';

export function bdVacia(hasta?: string): BD {
  const db = abrirBD(':memory:');
  migrar(db, undefined, hasta);
  return db;
}

export function bdConDatos(): BD {
  const db = bdVacia();
  sembrarDatosReales(db);
  sembrarFicticios(db, { desde: new Date('2027-01-11T00:00:00Z'), dias: 5 });
  return db;
}

export function columnas(db: BD, tabla: string): string[] {
  return (db.prepare(`PRAGMA table_info(${tabla})`).all() as { name: string }[]).map((c) => c.name);
}

export function tablas(db: BD): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    (t) => t.name,
  );
}

export function contar(db: BD, sql: string, ...params: (string | number)[]): number {
  return (db.prepare(sql).get(...params) as { n: number }).n;
}
