// BLOQUE 11 — Copias de seguridad cifradas: se crean con el servidor en marcha, no dejan nada legible y se restauran.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { abrirBD, migrar } from '../../server/db/conexion';
import { crearCopia, descifrar, restaurarCopia } from '../../server/scripts/copia-seguridad';

describe('Copias de seguridad cifradas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mpc-copias-'));
  const rutaBd = join(dir, 'datos', 'mpc.db');
  const subidas = join(dir, 'datos', 'subidas');
  const clave = randomBytes(32);
  const db = abrirBD(rutaBd);
  migrar(db);
  db.prepare("INSERT INTO paciente (nombre, telefono, ficticio, creado_en) VALUES ('Nombre Ficticio Secreto', '600999888', 1, '2027-01-01')").run();
  mkdirSync(join(subidas, '7'), { recursive: true });
  writeFileSync(join(subidas, '7', '1_informe.pdf'), '%PDF-1.4 informe ficticio secreto');
  let copia = '';

  it('crea la copia con la base de datos abierta y nada queda en claro', () => {
    copia = crearCopia(rutaBd, subidas, join(dir, 'copias'), clave);
    const bd = readFileSync(join(copia, 'bd.enc'));
    assert.ok(!bd.includes(Buffer.from('Nombre Ficticio Secreto')));
    assert.ok(!bd.includes(Buffer.from('SQLite format')));
    const informe = readFileSync(join(copia, 'subidas', '7', '1_informe.pdf.enc'));
    assert.ok(!informe.includes(Buffer.from('informe ficticio secreto')));
    assert.ok(!readdirSync(copia).includes('bd.tmp'), 'no deja la copia temporal sin cifrar');
  });

  it('se restaura en una ruta nueva y los datos son los mismos', () => {
    const nuevaBd = join(dir, 'restaurada', 'mpc.db');
    const nuevasSubidas = join(dir, 'restaurada', 'subidas');
    restaurarCopia(copia, nuevaBd, nuevasSubidas, clave);
    const r = abrirBD(nuevaBd);
    assert.equal((r.prepare("SELECT telefono FROM paciente WHERE nombre = 'Nombre Ficticio Secreto'").get() as { telefono: string }).telefono, '600999888');
    r.close();
    assert.equal(readFileSync(join(nuevasSubidas, '7', '1_informe.pdf'), 'utf8'), '%PDF-1.4 informe ficticio secreto');
  });

  it('con otra clave no se puede leer, y no pisa una base de datos que ya existe', () => {
    assert.throws(() => descifrar(readFileSync(join(copia, 'bd.enc')), randomBytes(32)));
    assert.throws(() => restaurarCopia(copia, rutaBd, subidas, clave), /Ya existe/);
  });
});
