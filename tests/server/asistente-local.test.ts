import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cargarCatalogo, responderChat } from '../../server/asistente/chat';
import { AsistenteConRespaldo, AsistenteLocal } from '../../server/asistente/local';
import type { Asistente, MensajeChat } from '../../server/asistente/tipos';
import { bdConDatos, trasSeguimiento } from '../ayuda';

const db = bdConDatos();
const catalogo = cargarCatalogo(db);
const local = new AsistenteLocal();
const yo = { paraQuien: 'YO' as const };
const pac = (...t: string[]): MensajeChat[] => t.map((texto) => ({ rol: 'paciente', texto }));

describe('Asistente básico sin IA', () => {
  it('responde a un "hola" con un saludo coherente, sin ofrecer cita', async () => {
    const r = await local.proponer(pac('hola'), yo, catalogo);
    assert.match(r.mensaje, /Hola, soy el asistente de salud de MPC Hospital/);
    assert.equal(r.recomendarCita, false);
    const en = await local.proponer(pac('Hello!'), yo, catalogo);
    assert.match(en.mensaje, /Hello, I'm the MPC Hospital health assistant/);
  });

  it('con poca información pregunta antes de recomendar', async () => {
    const r = await local.proponer(pac('me duele la rodilla'), yo, catalogo);
    assert.equal(r.recomendarCita, false);
    assert.match(r.mensaje, /Desde cuándo/);
  });

  it('con detalle recomienda la especialidad adecuada', async () => {
    const r = await local.proponer(pac('me duele la rodilla', 'desde hace dos semanas, al bajar escaleras'), yo, catalogo);
    assert.equal(r.especialidad, 'Traumatología y Cirugía Ortopédica');
    assert.equal(r.recomendarCita, true);
    const piel = await local.proponer(pac('Tengo un lunar que ha cambiado de color desde hace un mes'), yo, catalogo);
    assert.equal(piel.especialidad, 'Dermatología y Venereología');
    const en = await local.proponer(pac('I have had a cough for three weeks'), yo, catalogo);
    assert.equal(en.especialidad, 'Neumología');
    assert.match(en.mensaje, /consultation with Neumología/);
  });

  it('si no reconoce nada tras dos mensajes, orienta a Medicina Interna', async () => {
    const r = await local.proponer(pac('no me encuentro bien', 'no sé explicarlo'), yo, catalogo);
    assert.equal(r.especialidad, 'Medicina Interna');
  });

  it('responde a "qué es…" con información general y tema de salud', async () => {
    const r = await local.proponer(pac('¿Qué es la fibrilación auricular?'), yo, catalogo);
    assert.equal(r.temaSalud, 'fibrilacion auricular');
    assert.equal(r.recomendarCita, false);
  });
});

describe('Respaldo cuando la IA no está disponible', () => {
  const rota: Asistente = { async proponer() { throw new Error('sin clave'); } };

  it('si Claude falla, responde el asistente básico en vez de dar error', async () => {
    const r = await responderChat(db, new AsistenteConRespaldo(rota), pac('hola'), yo);
    assert.equal(r.origen, 'basico');
    assert.match(r.mensaje, /Hola/);
  });

  it('sin clave también funciona el flujo completo con médicos', async () => {
    const primero = await responderChat(db, new AsistenteConRespaldo(null), pac('Me duele el hombro desde hace un mes al levantar el brazo'), yo);
    assert.equal(primero.recomendacion, null, 'antes, las preguntas de la plantilla de Traumatología');
    assert.match(primero.mensaje, /¿Qué lado/);
    const r = await responderChat(db, new AsistenteConRespaldo(null), trasSeguimiento('Me duele el hombro desde hace un mes al levantar el brazo'), yo);
    assert.equal(r.recomendacion?.especialidad, 'Traumatología y Cirugía Ortopédica');
    assert.equal(r.recomendacion?.subespecialidad, 'Hombro y Codo');
    assert.deepEqual(r.recomendacion?.profesionales.map((p) => p.nombre), ['Dr. Raúl Barco Laakso']);
  });

  it('las reglas de derivación también se aplican al asistente básico (cáncer sin informe → Medicina Interna)', async () => {
    const r = await responderChat(db, new AsistenteConRespaldo(null), trasSeguimiento('Tengo miedo de tener un cáncer, desde hace semanas estoy cansado'), yo);
    assert.equal(r.recomendacion?.especialidad, 'Medicina Interna');
  });

  it('cuando la IA responde, el origen es "ia"', async () => {
    const ia: Asistente = { async proponer(m, c, cat) { return local.proponer(m, c, cat); } };
    const r = await responderChat(db, new AsistenteConRespaldo(ia), pac('hola'), yo);
    assert.equal(r.origen, 'ia');
  });
});
