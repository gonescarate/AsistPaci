import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crearIntegraciones } from '../../server/integrations';
import { MyCareMock } from '../../server/integrations/mycare/mock';
import { SinaMock } from '../../server/integrations/sina/mock';
import { HuecoNoDisponible } from '../../server/integrations/sina/tipos';
import { bdConDatos } from '../ayuda';

describe('Integración MyCare (mock) (§7)', () => {
  it('da el enlace para gestionar la cita en la web o en la app de Android', () => {
    const m = new MyCareMock();
    assert.equal(m.enlaceGestion('web'), 'https://mycare.bluehc.es');
    assert.equal(m.enlaceGestion('ios'), 'https://mycare.bluehc.es');
    assert.equal(m.enlaceGestion('android'), 'https://play.google.com/store/apps/details?id=com.mymemorial.android');
  });

  it('registra citas confirmadas con una referencia', async () => {
    const m = new MyCareMock();
    const r = await m.registrarCitaConfirmada({
      origen: 'SOLICITUD', id: 7, pacienteNombre: 'P', pacienteTelefono: '600', profesional: null, especialidad: 'Cardiología', fecha: null,
    });
    assert.equal(r.referencia, 'MOCK-MYCARE-SOLICITUD-7');
    assert.equal(m.registradas.length, 1);
  });
});

describe('Integración SINA (mock) (§7)', () => {
  it('lista huecos libres en un rango y los reserva una sola vez', async () => {
    const db = bdConDatos();
    const sina = new SinaMock(db);
    const prof = (db.prepare('SELECT profesional_id AS id FROM hueco LIMIT 1').get() as { id: number }).id;
    const huecos = await sina.huecosLibres(prof, '2027-01-01T00:00:00', '2027-02-01T00:00:00');
    assert.ok(huecos.length > 0);
    assert.ok(huecos.every((h) => h.profesionalId === prof));
    const r = await sina.reservar(huecos[0].id);
    assert.equal(r.referencia, `MOCK-SINA-${huecos[0].id}`);
    await assert.rejects(sina.reservar(huecos[0].id), HuecoNoDisponible);
    const despues = await sina.huecosLibres(prof, '2027-01-01T00:00:00', '2027-02-01T00:00:00');
    assert.equal(despues.length, huecos.length - 1);
  });

  it('crearIntegraciones devuelve los mocks mientras no haya acceso a las API reales', () => {
    const i = crearIntegraciones(bdConDatos());
    assert.ok(i.mycare instanceof MyCareMock);
    assert.ok(i.sina instanceof SinaMock);
  });
});
