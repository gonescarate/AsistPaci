// BLOQUE 6 — "Hablar con una persona": la solicitud de llamada a mitad del chat lleva lo ya contado (con permiso).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { levantar, llamar, pacienteListo, tokenStaff } from '../ayuda';

const CONTACTO = { nombre: 'Persona Ficticia', telefono: '600123123', idioma: 'es' as const };

describe('API · Hablar con una persona', () => {
  const s = levantar();

  async function chatSinCuenta(texto: string) {
    const r = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto }], contexto: { paraQuien: 'YO' } });
    return { conversacionId: r.datos.conversacionId as number, clave: r.datos.clave as string };
  }
  const resumenDe = (id: number) => (s.db.prepare('SELECT resumen_triaje, origen, conversacion_id FROM solicitud_cita WHERE id = ?').get(id) as
    { resumen_triaje: string | null; origen: string | null; conversacion_id: number | null });

  it('sin cuenta, a mitad del chat y con permiso: la llamada incluye lo que ya contó y se marca su origen', async () => {
    const chat = await chatSinCuenta('Llevo dos semanas con un dolor de cabeza que no se me quita');
    const r = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: CONTACTO, leLlamamos: true, aceptaPrivacidad: true, origen: 'HABLAR_PERSONA', resumenTriaje: 'Prefiero hablar con alguien',
      conversacionId: chat.conversacionId, clave: chat.clave,
    });
    assert.equal(r.estado, 200);
    const fila = resumenDe(r.datos.id);
    assert.match(fila.resumen_triaje!, /^Prefiero hablar con alguien/);
    assert.match(fila.resumen_triaje!, /Lo que ya contó en el chat: .*dolor de cabeza/);
    assert.equal(fila.origen, 'HABLAR_PERSONA');
    assert.equal(fila.conversacion_id, chat.conversacionId);
    const bandeja = await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, await tokenStaff(s, 'GESTOR'));
    assert.match(bandeja.datos.find((x: any) => x.id === r.datos.id).resumenTriaje, /dolor de cabeza/, 'el gestor lo ve al llamar');
  });

  it('sin permiso (no envía la conversación) no se añade nada del chat', async () => {
    await chatSinCuenta('Me duele el estómago');
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: CONTACTO, leLlamamos: true, aceptaPrivacidad: true, origen: 'HABLAR_PERSONA' });
    assert.equal(resumenDe(r.datos.id).resumen_triaje, null);
  });

  it('con una clave que no es la suya no puede adjuntar una conversación ajena', async () => {
    const chat = await chatSinCuenta('Tengo tos');
    const r = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: CONTACTO, leLlamamos: true, aceptaPrivacidad: true, conversacionId: chat.conversacionId, clave: 'clave-falsa',
    });
    assert.equal(r.estado, 404);
  });

  it('con cuenta: también se añade lo contado en su conversación', async () => {
    const p = await pacienteListo(s, 'persona@ejemplo.test');
    const chat = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Me mareo al levantarme' }], contexto: { paraQuien: 'YO' } }, p.token);
    const r = await llamar(s.base, 'POST', '/api/solicitudes', {
      leLlamamos: true, aceptaPrivacidad: true, origen: 'HABLAR_PERSONA', conversacionId: chat.datos.conversacionId,
    }, p.token);
    assert.equal(r.estado, 200);
    assert.match(resumenDe(r.datos.id).resumen_triaje!, /Me mareo al levantarme/);
  });

  it('origen solo admite valores conocidos', async () => {
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: CONTACTO, leLlamamos: true, aceptaPrivacidad: true, origen: 'OTRO' });
    assert.equal(r.estado, 400);
  });
});
