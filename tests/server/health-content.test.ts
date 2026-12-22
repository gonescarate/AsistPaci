import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ejemplo from '../../server/scripts/health-content.ejemplo.json';
import { importarFichas } from '../../server/scripts/importar-health-content';
import { bdConDatos, contar } from '../ayuda';

describe('Importación de fichas de Nexus Health (§9)', () => {
  it('importa el archivo de ejemplo', () => {
    const db = bdConDatos();
    assert.deepEqual(importarFichas(db, ejemplo), { importadas: 1, errores: [] });
  });

  it('relaciona la ficha con su especialidad y no duplica al reimportar', () => {
    const db = bdConDatos();
    const ficha = {
      titulo: 'Fibrilación auricular', tipo: 'ENFERMEDAD', url: 'https://www.memorialpubliocordon.com/nexus-health/ejemplo-fa/',
      especialidad: 'Cardiología', palabrasClave: ['arritmia'],
    };
    importarFichas(db, [ficha]);
    importarFichas(db, [{ ...ficha, resumen: 'actualizado' }]);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM health_content'), 1);
    const r = db
      .prepare('SELECT e.nombre AS esp, h.resumen FROM health_content h JOIN especialidad e ON e.id = h.especialidad_id')
      .get() as { esp: string; resumen: string };
    assert.deepEqual({ ...r }, { esp: 'Cardiología', resumen: 'actualizado' });
  });

  it('rechaza URLs de otros dominios, tipos desconocidos y especialidades inexistentes', () => {
    const db = bdConDatos();
    const { importadas, errores } = importarFichas(db, [
      { titulo: 'Otra web', tipo: 'ENFERMEDAD', url: 'https://otra-web.com/ficha' },
      { titulo: 'Tipo raro', tipo: 'VIDEO', url: 'https://www.memorialpubliocordon.com/x' },
      { titulo: 'Sin especialidad', tipo: 'PRUEBA', url: 'https://www.memorialpubliocordon.com/y', especialidad: 'Astrología' },
    ]);
    assert.equal(importadas, 0);
    assert.equal(errores.length, 3);
  });
});
