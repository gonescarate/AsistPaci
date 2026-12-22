// BLOQUE 4 — Lógica de las pantallas del médico: edades, vistas día/semana/mes y rejilla del mes.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { edadLegible, lunesDe, moverVista, rangoVista, rejillaMes, tituloVista } from '../../src/logica/medico';

describe('App del médico · calendario', () => {
  it('edad legible en meses para bebés y en años después', () => {
    assert.equal(edadLegible(1), '1 mes');
    assert.equal(edadLegible(18), '18 meses');
    assert.equal(edadLegible(30), '2 años');
    assert.equal(edadLegible(null), 'Edad desconocida');
  });

  it('la semana empieza en lunes, también si la fecha es domingo', () => {
    assert.equal(lunesDe('2027-01-13'), '2027-01-11');
    assert.equal(lunesDe('2027-01-17'), '2027-01-11');
    assert.equal(lunesDe('2027-01-11'), '2027-01-11');
  });

  it('rangos en hora de Madrid (UTC+1 en invierno, UTC+2 en verano)', () => {
    assert.deepEqual(rangoVista('dia', '2027-01-11'), {
      inicio: '2027-01-11', fin: '2027-01-12', desde: '2027-01-10T23:00:00.000Z', hasta: '2027-01-11T23:00:00.000Z',
    });
    const semana = rangoVista('semana', '2027-07-14');
    assert.equal(semana.inicio, '2027-07-12');
    assert.equal(semana.desde, '2027-07-11T22:00:00.000Z');
    const febrero = rangoVista('mes', '2028-02-10');
    assert.equal(febrero.fin, '2028-03-01', 'año bisiesto');
  });

  it('avanzar y retroceder por día, semana y mes (cruzando el año)', () => {
    assert.equal(moverVista('dia', '2027-12-31', 1), '2028-01-01');
    assert.equal(moverVista('semana', '2027-01-11', -1), '2027-01-04');
    assert.equal(moverVista('mes', '2027-01-31', -1), '2026-12-01');
  });

  it('rejilla del mes: semanas completas de 7 casillas empezando en lunes', () => {
    const r = rejillaMes('2027-02-15'); // 1/2/2027 es lunes
    assert.equal(r[0][0], '2027-02-01');
    assert.ok(r.every((s) => s.length === 7));
    assert.equal(r.flat().filter(Boolean).length, 28);
    const marzo = rejillaMes('2027-03-01'); // 1/3/2027 es lunes también; 31 días
    assert.equal(marzo.flat().filter(Boolean).length, 31);
    assert.equal(rejillaMes('2027-08-01')[0].indexOf('2027-08-01'), 6, 'el 1/8/2027 es domingo');
  });

  it('títulos de la vista', () => {
    assert.match(tituloVista('mes', '2027-01-11'), /^Enero/);
    assert.match(tituloVista('semana', '2027-01-13'), /11.*17/);
  });
});
