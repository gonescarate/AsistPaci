// BLOQUE 5 — Resumen pre-consulta por especialidad: plantillas, preguntas de seguimiento, resumen y cuestionario previo.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { responderChat } from '../../server/asistente/chat';
import { AsistenteLocal } from '../../server/asistente/local';
import type { Asistente, MensajeChat } from '../../server/asistente/tipos';
import { cargarPlantillas } from '../../server/servicios/plantillas';
import { bdConDatos, levantar, llamar, pacienteListo, tokenStaff } from '../ayuda';

// Asistente simulado: siempre propone la especialidad indicada (para probar solo el trabajo de la plantilla).
function simulado(especialidad: string): Asistente {
  return {
    async proponer() {
      return {
        mensaje: `Te propongo una consulta de ${especialidad}.`, recomendarCita: true, especialidad, subespecialidad: null,
        tieneInformePrevio: false, segundaOpinion: false, justificacionMenor: null, prioridad: 3, resumenTriaje: 'Resumen simulado', temaSalud: null,
      };
    },
  };
}

const CASOS = [
  {
    especialidad: 'Traumatología y Cirugía Ortopédica', motivo: 'Me duele la rodilla',
    respuesta: 'Me caí jugando al fútbol y me torcí la rodilla derecha. No puedo apoyar bien. Está hinchada. Nunca había tenido lesiones ahí.',
  },
  {
    especialidad: 'Medicina Interna', motivo: 'No me encuentro bien',
    respuesta: 'Estoy cansado desde hace tres semanas. También he tenido fiebre por las noches. Tengo diabetes. Tomo metformina.',
  },
  {
    especialidad: 'Dermatología y Venereología', motivo: 'Tengo un lunar que me preocupa',
    respuesta: 'Está en la espalda desde hace años. Ha crecido y se ha oscurecido. A veces me pica. Tengo fotos de cómo era antes.',
  },
];

describe('Plantillas de resumen por especialidad', () => {
  const db = bdConDatos();

  it('existen las tres plantillas iniciales, pendientes de validación médica', () => {
    const p = cargarPlantillas(db);
    assert.deepEqual(p.map((x) => x.especialidad).sort(), CASOS.map((c) => c.especialidad).sort());
    assert.ok(p.every((x) => !x.validada && x.preguntas.length >= 4));
  });

  for (const caso of CASOS) {
    it(`${caso.especialidad}: primero las preguntas de seguimiento y después un resumen completo`, async () => {
      const plantilla = cargarPlantillas(db).find((p) => p.especialidad === caso.especialidad)!;
      const primero: MensajeChat[] = [{ rol: 'paciente', texto: caso.motivo }];
      const r1 = await responderChat(db, simulado(caso.especialidad), primero, { paraQuien: 'YO' });
      assert.equal(r1.recomendacion, null, 'aún no propone cita');
      for (const p of plantilla.preguntas) assert.ok(r1.mensaje.includes(p.es), `pregunta: ${p.es}`);

      const conversacion: MensajeChat[] = [...primero, { rol: 'asistente', texto: r1.mensaje }, { rol: 'paciente', texto: caso.respuesta }];
      const r2 = await responderChat(db, simulado(caso.especialidad), conversacion, { paraQuien: 'YO' });
      assert.equal(r2.recomendacion?.especialidad, caso.especialidad);
      const resumen = r2.recomendacion!.resumenTriaje;
      assert.match(resumen, new RegExp(`^Motivo: ${caso.motivo}`));
      assert.ok(!resumen.includes('No consta'), `resumen incompleto:\n${resumen}`);
      assert.equal(resumen.split('\n').filter((l) => l.startsWith('- ')).length, plantilla.preguntas.length);
      assert.match(resumen, /pendiente de validación médica/);
    });
  }

  it('si el paciente ya lo ha contado todo, no se le vuelve a preguntar', async () => {
    const r = await responderChat(db, simulado(CASOS[0].especialidad), [{ rol: 'paciente', texto: CASOS[0].respuesta }], { paraQuien: 'YO' });
    assert.ok(r.recomendacion);
  });

  it('las preguntas solo se hacen una vez: si no contesta, se propone la cita igualmente con "No consta"', async () => {
    const r1 = await responderChat(db, simulado(CASOS[1].especialidad), [{ rol: 'paciente', texto: 'Estoy mal' }], { paraQuien: 'YO' });
    const r2 = await responderChat(db, simulado(CASOS[1].especialidad), [
      { rol: 'paciente', texto: 'Estoy mal' }, { rol: 'asistente', texto: r1.mensaje }, { rol: 'paciente', texto: 'Prefiero contárselo al médico' },
    ], { paraQuien: 'YO' });
    assert.ok(r2.recomendacion);
    assert.match(r2.recomendacion!.resumenTriaje, /No consta/);
  });

  it('en inglés las preguntas salen en inglés', async () => {
    const r = await responderChat(db, simulado(CASOS[2].especialidad), [{ rol: 'paciente', texto: 'Hello, I have a mole that worries me' }], { paraQuien: 'YO' });
    assert.match(r.mensaje, /So that your doctor is well prepared/);
    assert.match(r.mensaje, /Does it itch/);
  });

  it('el asistente básico (sin IA) también usa la plantilla', async () => {
    const r = await responderChat(db, new AsistenteLocal(), [{ rol: 'paciente', texto: 'Me duele mucho la rodilla desde hace una semana al subir escaleras' }], { paraQuien: 'YO' });
    assert.equal(r.recomendacion, null);
    assert.match(r.mensaje, /¿Qué lado/);
  });

  it('Claude recibe las preguntas de cada plantilla en sus instrucciones', async () => {
    const { instruccionesSistema } = await import('../../server/asistente/instrucciones');
    const { cargarCatalogo } = await import('../../server/asistente/chat');
    const texto = instruccionesSistema(cargarCatalogo(db));
    assert.match(texto, /Dermatología y Venereología .*preguntas para el resumen: .*¿Le pica/);
  });
});

describe('API · plantillas (ADMIN) y cuestionario previo (paciente)', () => {
  const s = levantar('SOLICITUD', { reloj: () => new Date('2027-01-11T06:00:00Z') });
  const derma = () => (s.db.prepare(
    `SELECT p.id FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
     WHERE e.nombre = 'Dermatología y Venereología' AND p.activo = 1 AND EXISTS (SELECT 1 FROM horario h WHERE h.profesional_id = p.id) LIMIT 1`,
  ).get() as { id: number }).id;

  it('ADMIN edita una plantilla; al cambiar las preguntas vuelve a quedar pendiente de validación', async () => {
    const admin = await tokenStaff(s, 'ADMIN');
    const lista = await llamar(s.base, 'GET', '/api/admin/plantillas', undefined, admin);
    const p = lista.datos.find((x: any) => x.especialidad === 'Medicina Interna');
    assert.equal((await llamar(s.base, 'PUT', `/api/admin/plantillas/${p.id}`, { validada: true }, admin)).estado, 400, 'hay que decir quién la valida');
    const v = await llamar(s.base, 'PUT', `/api/admin/plantillas/${p.id}`, { validada: true, validadaPor: 'Dra. Ficticia de Prueba' }, admin);
    assert.equal(v.datos.validada, true);
    const preguntas = [...p.preguntas, { clave: 'viajes', es: '¿Ha viajado fuera de España últimamente?', en: 'Have you travelled abroad recently?', patrones: ['viaj', 'travel'] }];
    const e = await llamar(s.base, 'PUT', `/api/admin/plantillas/${p.id}`, { preguntas }, admin);
    assert.equal(e.datos.preguntas.length, p.preguntas.length + 1);
    assert.equal(e.datos.validada, false);
    const repetida = [...preguntas, preguntas[0]];
    assert.equal((await llamar(s.base, 'PUT', `/api/admin/plantillas/${p.id}`, { preguntas: repetida }, admin)).estado, 400);
    assert.equal((await llamar(s.base, 'GET', '/api/admin/plantillas', undefined, await tokenStaff(s, 'GESTOR'))).estado, 403);
  });

  it('tras confirmar la cita, el paciente completa el cuestionario previo y el médico lo ve en la ficha', async () => {
    const p = await pacienteListo(s, 'cuestionario@ejemplo.test');
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: derma(), resumenTriaje: 'Lunar que ha cambiado' }, p.token);
    const gestor = await tokenStaff(s, 'GESTOR');
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${sol.datos.id}`, { estado: 'CONTACTADO' }, gestor);
    const cal = await llamar(s.base, 'GET', `/api/agenda/${derma()}/calendario`, undefined, gestor);
    const { citaId } = (await llamar(s.base, 'POST', `/api/gestor/solicitudes/${sol.datos.id}/confirmar`, { inicio: cal.datos.huecos[0].inicio }, gestor)).datos;

    const pedidos = await llamar(s.base, 'GET', '/api/cuenta/pedidos', undefined, p.token);
    assert.equal(pedidos.datos.find((x: any) => x.tipo === 'CITA' && x.id === citaId).cuestionario, 'PENDIENTE');
    const q = await llamar(s.base, 'GET', `/api/cuenta/citas/${citaId}/cuestionario`, undefined, p.token);
    assert.equal(q.estado, 200);
    assert.equal(q.datos.respuestas, null);
    assert.ok(q.datos.editable);
    assert.equal((await llamar(s.base, 'PUT', `/api/cuenta/citas/${citaId}/cuestionario`, { respuestas: {} }, p.token)).estado, 400);
    const respuestas = { zona: 'Espalda', tiempo: 'Unos dos años', cambios: 'Ha crecido', picor: 'No', inventada: 'se ignora' };
    assert.equal((await llamar(s.base, 'PUT', `/api/cuenta/citas/${citaId}/cuestionario`, { respuestas }, p.token)).datos.respondidas, 4);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta/pedidos', undefined, p.token)).datos.find((x: any) => x.id === citaId && x.tipo === 'CITA').cuestionario, 'COMPLETADO');

    const otro = await pacienteListo(s, 'otro-cuestionario@ejemplo.test');
    assert.equal((await llamar(s.base, 'GET', `/api/cuenta/citas/${citaId}/cuestionario`, undefined, otro.token)).estado, 404);

    const medico = await tokenStaff(s, 'MEDICO', derma());
    const ficha = await llamar(s.base, 'GET', `/api/medico/pacientes/${p.pacienteId}`, undefined, medico);
    const c = ficha.datos.cuestionarios[0];
    assert.equal(c.citaId, citaId);
    assert.deepEqual(c.respuestas.find((r: any) => r.pregunta.startsWith('¿En qué zona')).respuesta, 'Espalda');
    assert.equal(c.respuestas.find((r: any) => r.pregunta.startsWith('¿Tiene fotos')).respuesta, 'Sin respuesta');
  });
});
