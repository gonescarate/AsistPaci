import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import datos from '../../memorial-datos.json';
import { sembrarDatosReales, sembrarFicticios } from '../../server/db/seed';
import { bdConDatos, contar } from '../ayuda';

describe('Seed con los datos reales del Memorial (§1)', () => {
  const db = bdConDatos();

  it('carga los datos del hospital', () => {
    const h = db.prepare('SELECT * FROM hospital').get() as Record<string, string>;
    assert.equal(h.nombre_app, 'MPC Hospital');
    assert.equal(h.lema, 'Curar con ciencia. Cuidar con alma.');
    assert.equal(h.telefono, '913 548 990');
    assert.equal(h.direccion, 'P.º de la Casa de Campo, 5, 28223 Pozuelo de Alarcón, Madrid');
    assert.equal(h.emergencias, '112');
  });

  it('carga los 136 profesionales; los 4 sin especialidad quedan inactivos', () => {
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional'), 136);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional WHERE especialidad_id IS NULL'), 4);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional WHERE especialidad_id IS NULL AND activo = 1'), 0);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional WHERE activo = 1'), 132);
  });

  it('todos los profesionales quedan con pendienteConfirmar hasta que el hospital complete sus datos', () => {
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional WHERE pendiente_confirmar = 1'), 136);
  });

  it('el número de profesionales por especialidad coincide con la web', () => {
    for (const e of datos.especialidades) {
      const n = contar(
        db,
        'SELECT COUNT(*) AS n FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id WHERE e.nombre = ?',
        e.nombre,
      );
      assert.equal(n, e.profesionales, e.nombre);
    }
  });

  it('enlaza la subespecialidad de la web', () => {
    const r = db
      .prepare(
        `SELECT s.nombre FROM profesional p JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.nombre = 'Dr. Carlos Alberto Encinas Ullán'`,
      )
      .get() as { nombre: string };
    assert.equal(r.nombre, 'Rodilla');
  });

  it('los pacientes y los huecos son ficticios', () => {
    assert.ok(contar(db, 'SELECT COUNT(*) AS n FROM paciente') > 0);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM paciente WHERE ficticio = 0'), 0);
    assert.ok(contar(db, 'SELECT COUNT(*) AS n FROM hueco') > 0);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM hueco WHERE ficticio = 0'), 0);
  });

  it('no genera huecos para especialidades que no se piden desde la app', () => {
    const n = contar(
      db,
      `SELECT COUNT(*) AS n FROM hueco h JOIN profesional p ON p.id = h.profesional_id
       JOIN especialidad e ON e.id = p.especialidad_id WHERE e.acceso_desde_app = 'NO_RECOMENDABLE'`,
    );
    assert.equal(n, 0);
  });

  it('se puede repetir sin duplicar', () => {
    sembrarDatosReales(db);
    sembrarFicticios(db, { desde: new Date('2027-01-11T00:00:00Z'), dias: 5 });
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM profesional'), 136);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM center'), 12);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM staff_user'), 0, 'el seed ya no crea personal de demo (bloque 2)');
  });
});

describe('Seed de Centers (§2)', () => {
  const db = bdConDatos();

  it('carga los 12 Centers, incluida Pediatría', () => {
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM center'), 12);
    assert.equal(contar(db, "SELECT COUNT(*) AS n FROM center WHERE nombre = 'Pediatría'"), 1);
  });

  it('cada especialidad pertenece a su Center', () => {
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM especialidad WHERE center_id IS NULL'), 0);
    const r = db
      .prepare("SELECT c.nombre FROM especialidad e JOIN center c ON c.id = e.center_id WHERE e.nombre = 'Cardiología'")
      .get() as { nombre: string };
    assert.equal(r.nombre, 'Cardiovascular Center');
  });
});

describe('Seed de reglas de derivación (§3)', () => {
  const db = bdConDatos();
  const acceso = (n: string) =>
    (db.prepare('SELECT acceso_desde_app AS a FROM especialidad WHERE nombre = ?').get(n) as { a: string }).a;

  it('guarda el tipo de acceso de cada especialidad', () => {
    assert.equal(acceso('Cardiología'), 'DIRECTO');
    assert.equal(acceso('Neurocirugía'), 'CON_INFORME_PREVIO');
    assert.equal(acceso('Urgencias'), 'NO_RECOMENDABLE');
  });

  it('incluye la Unidad de Trastornos de la Memoria en Neurología', () => {
    assert.equal(
      contar(
        db,
        `SELECT COUNT(*) AS n FROM subespecialidad s JOIN especialidad e ON e.id = s.especialidad_id
         WHERE e.nombre = 'Neurología' AND s.nombre = 'Unidad de Trastornos de la Memoria'`,
      ),
      1,
    );
  });
});

describe('Seed de pendientes (§11)', () => {
  const db = bdConDatos();

  it('Reproducción Asistida y Genética Clínica no se muestran hasta que el hospital lo confirme', () => {
    const r = db
      .prepare("SELECT activa, pendiente_confirmar FROM especialidad WHERE nombre IN ('Reproducción Asistida', 'Genética Clínica')")
      .all() as { activa: number; pendiente_confirmar: number }[];
    assert.equal(r.length, 2);
    assert.ok(r.every((e) => e.activa === 0 && e.pendiente_confirmar === 1));
  });

  it('carga la lista de temas pendientes con el hospital', () => {
    assert.equal(contar(db, "SELECT COUNT(*) AS n FROM pendiente_hospital WHERE estado = 'PENDIENTE'"), 7);
  });
});
