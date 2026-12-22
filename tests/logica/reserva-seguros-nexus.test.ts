import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HOSPITAL, TEL_EMERGENCIAS, TEL_HOSPITAL, URL_MYCARE_ANDROID, URL_MYCARE_WEB, urlComoLlegar } from '../../src/logica/hospital';
import { buscarContenido, type ContenidoSalud } from '../../src/logica/nexus';
import { leerModoReserva, ordenarPorPrioridad, puedeCambiarEstado } from '../../src/logica/reserva';
import { NOTA_REEMBOLSO, notaPago, OPCIONES_PAGO } from '../../src/logica/seguros';

describe('Datos del hospital (§1)', () => {
  it('nombre, lema, teléfono y enlaces', () => {
    assert.equal(HOSPITAL.nombreApp, 'MPC Hospital');
    assert.equal(HOSPITAL.lema, 'Curar con ciencia. Cuidar con alma.');
    assert.equal(TEL_HOSPITAL, 'tel:913548990');
    assert.equal(TEL_EMERGENCIAS, 'tel:112');
    assert.match(urlComoLlegar(), /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=P\.%C2%BA/);
  });
});

describe('Modo de reserva (§6)', () => {
  it('SOLICITUD por defecto; AGENDA solo si se pide explícitamente', () => {
    assert.equal(leerModoReserva(undefined), 'SOLICITUD');
    assert.equal(leerModoReserva(''), 'SOLICITUD');
    assert.equal(leerModoReserva('cualquiera'), 'SOLICITUD');
    assert.equal(leerModoReserva('agenda'), 'AGENDA');
    assert.equal(leerModoReserva(' AGENDA '), 'AGENDA');
  });

  it('estados: PENDIENTE → CONTACTADO → CONFIRMADA / DESCARTADA', () => {
    assert.ok(puedeCambiarEstado('PENDIENTE', 'CONTACTADO'));
    assert.ok(puedeCambiarEstado('CONTACTADO', 'CONFIRMADA'));
    assert.ok(puedeCambiarEstado('CONTACTADO', 'DESCARTADA'));
    assert.ok(!puedeCambiarEstado('PENDIENTE', 'CONFIRMADA'));
    assert.ok(!puedeCambiarEstado('CONFIRMADA', 'DESCARTADA'));
    assert.ok(!puedeCambiarEstado('DESCARTADA', 'CONTACTADO'));
  });

  it('la bandeja ordena por prioridad del triaje y luego por antigüedad', () => {
    const r = ordenarPorPrioridad([
      { id: 1, prioridad: 3, creadaEn: '2026-12-01' },
      { id: 2, prioridad: 1, creadaEn: '2026-12-03' },
      { id: 3, prioridad: 1, creadaEn: '2026-12-02' },
    ]);
    assert.deepEqual(r.map((s) => s.id), [3, 2, 1]);
  });
});

describe('Seguros y pagos (§8)', () => {
  it('dos opciones y la nota de reembolso', () => {
    assert.deepEqual(OPCIONES_PAGO.map((o) => o.etiqueta), ['Privado', 'Póliza de reembolso (aseguradora)']);
    assert.equal(notaPago('PRIVADO'), null);
    assert.equal(notaPago('POLIZA_REEMBOLSO'), NOTA_REEMBOLSO);
    assert.match(NOTA_REEMBOLSO, /Pagas en el hospital y tu aseguradora te reembolsa según tu póliza/);
    assert.ok(!/€|precio/i.test(NOTA_REEMBOLSO));
  });
});

describe('Nexus Health (§9)', () => {
  const fichas: ContenidoSalud[] = [
    { titulo: 'Fibrilación auricular', tipo: 'ENFERMEDAD', url: 'https://ejemplo/fa', especialidad: 'Cardiología', resumen: '', palabrasClave: ['arritmia', 'atrial fibrillation'] },
    { titulo: 'Resonancia magnética', tipo: 'PRUEBA', url: 'https://ejemplo/rm', especialidad: null, resumen: '', palabrasClave: ['resonancia', 'MRI'] },
  ];
  it('encuentra la ficha por título o palabra clave, sin tildes', () => {
    assert.equal(buscarContenido('fibrilacion auricular', fichas)?.url, 'https://ejemplo/fa');
    assert.equal(buscarContenido('Atrial fibrillation', fichas)?.url, 'https://ejemplo/fa');
    assert.equal(buscarContenido('mri', fichas)?.url, 'https://ejemplo/rm');
    assert.equal(buscarContenido('gripe', fichas), null);
    assert.equal(buscarContenido('', fichas), null);
  });
});

describe('MyCare (§7)', () => {
  it('enlaces a la web y a la app de Android', () => {
    assert.equal(URL_MYCARE_WEB, 'https://mycare.bluehc.es');
    assert.match(URL_MYCARE_ANDROID, /id=com\.mymemorial\.android$/);
  });
});
