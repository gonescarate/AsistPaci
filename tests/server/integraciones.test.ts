import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crearIntegraciones } from '../../server/integrations';
import { MyCareMock } from '../../server/integrations/mycare/mock';
import { SinaMock } from '../../server/integrations/sina/mock';
import { bdConDatos, idDe } from '../ayuda';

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
  it('ofrece los huecos de la agenda local, registra y anula citas', async () => {
    const db = bdConDatos();
    const ahora = new Date('2027-01-11T06:00:00Z'); // lunes
    const sina = new SinaMock(db, () => ahora);
    const prof = idDe(db, 'profesional', 'Dr. Javier Casas Limón');
    const huecos = await sina.huecosLibres(prof, ahora, new Date('2027-01-12T00:00:00Z'));
    assert.ok(huecos.length > 0);
    assert.ok(huecos.every((h) => h.inicio > ahora.toISOString()));
    assert.equal((await sina.registrarCita({ id: 5, profesionalId: prof, inicio: huecos[0].inicio, fin: huecos[0].fin })).referencia, 'MOCK-SINA-5');
    await sina.anularCita('MOCK-SINA-5');
    assert.deepEqual(sina.anuladas, ['MOCK-SINA-5']);
  });

  it('crearIntegraciones devuelve los mocks mientras no haya acceso a las API reales', () => {
    const i = crearIntegraciones(bdConDatos());
    assert.ok(i.mycare instanceof MyCareMock);
    assert.ok(i.sina instanceof SinaMock);
  });
});
