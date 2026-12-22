// BLOQUE 4 — App del médico: hoy, mis pacientes, ficha, hipótesis, derivación, notas, documentos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AsistenteLocal } from '../../server/asistente/local';
import { contar, idDe, levantar, llamar, pacienteListo, tokenStaff } from '../ayuda';

describe('API · app del médico', () => {
  const ahora = new Date('2027-01-11T06:00:00Z'); // lunes 07:00 en Madrid
  const s = levantar('SOLICITUD', { reloj: () => ahora, asistente: new AsistenteLocal() });
  const prof = () => idDe(s.db, 'profesional', 'Dra. Covadonga Fernández-Golfín');
  const otroProf = () => idDe(s.db, 'profesional', 'Dr. Javier Casas Limón');

  // Paciente que habla con el asistente, pide cita a la Dra. y el gestor la confirma hoy.
  async function pacienteConCita(email: string) {
    const p = await pacienteListo(s, email);
    const chat = await llamar(s.base, 'POST', '/api/chat', {
      mensajes: [{ rol: 'paciente', texto: 'Tengo palpitaciones y me noto el corazón acelerado desde hace semanas' }], contexto: { paraQuien: 'YO' },
    }, p.token);
    assert.equal(chat.estado, 200);
    assert.equal(chat.datos.interno, undefined, 'las hipótesis nunca llegan al paciente');
    const conversacionId = chat.datos.conversacionId as number;
    // Si el asistente local no ha dejado hipótesis para esta especialidad, se fijan para la prueba.
    s.db.prepare("UPDATE conversacion SET hipotesis = COALESCE(hipotesis, ?), motivo_derivacion = COALESCE(motivo_derivacion, 'Síntomas cardiológicos') WHERE id = ?")
      .run(JSON.stringify(['Posible arritmia benigna', 'Ansiedad']), conversacionId);
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: prof(), resumenTriaje: 'Palpitaciones', conversacionId }, p.token);
    const gestor = await tokenStaff(s, 'GESTOR');
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${sol.datos.id}`, { estado: 'CONTACTADO' }, gestor);
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, gestor);
    const conf = await llamar(s.base, 'POST', `/api/gestor/solicitudes/${sol.datos.id}/confirmar`, { inicio: cal.datos.huecos[0].inicio }, gestor);
    assert.equal(conf.estado, 200);
    return { ...p, citaId: conf.datos.citaId as number, conversacionId };
  }

  it('Hoy: el médico ve sus citas del día con hora, edad, modalidad y motivo', async () => {
    const { pacienteId, citaId } = await pacienteConCita('hoy@ejemplo.test');
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const hoy = await llamar(s.base, 'GET', '/api/medico/hoy', undefined, medico);
    assert.equal(hoy.estado, 200);
    assert.equal(hoy.datos.fecha, '2027-01-11');
    const c = hoy.datos.citas.find((x: any) => x.id === citaId);
    assert.ok(c);
    assert.equal(c.pacienteId, pacienteId);
    assert.equal(c.motivo, 'Palpitaciones');
    assert.equal(typeof c.edadMeses, 'number');
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.ok(!(await llamar(s.base, 'GET', '/api/medico/hoy', undefined, otro)).datos.citas.some((x: any) => x.id === citaId));
  });

  it('Mis pacientes: lista con buscador, solo los suyos', async () => {
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const todos = await llamar(s.base, 'GET', '/api/medico/pacientes', undefined, medico);
    assert.ok(todos.datos.length >= 1);
    const nombre = todos.datos[0].nombre as string;
    const filtrado = await llamar(s.base, 'GET', `/api/medico/pacientes?q=${encodeURIComponent(nombre.slice(0, 3))}`, undefined, medico);
    assert.ok(filtrado.datos.some((p: any) => p.nombre === nombre));
    assert.equal((await llamar(s.base, 'GET', '/api/medico/pacientes?q=zzzz-nadie', undefined, medico)).datos.length, 0);
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.ok(!(await llamar(s.base, 'GET', '/api/medico/pacientes', undefined, otro)).datos.some((p: any) => p.id === todos.datos[0].id));
  });

  it('Ficha: datos, triaje, conversación, hipótesis propuestas y citas; otro médico recibe 403', async () => {
    const { pacienteId, citaId } = await pacienteConCita('ficha@ejemplo.test');
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const f = await llamar(s.base, 'GET', `/api/medico/pacientes/${pacienteId}`, undefined, medico);
    assert.equal(f.estado, 200);
    assert.equal(f.datos.paciente.id, pacienteId);
    assert.ok(f.datos.conversaciones[0].mensajes.length >= 2, 'la conversación completa con el asistente');
    assert.ok(f.datos.conversaciones[0].senalesAlarma);
    assert.ok(f.datos.hipotesis.length >= 1);
    assert.ok(f.datos.hipotesis.every((h: any) => h.estado === 'PROPUESTA' && h.origen === 'IA'));
    assert.ok(f.datos.citas.some((c: any) => c.id === citaId));
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.equal((await llamar(s.base, 'GET', `/api/medico/pacientes/${pacienteId}`, undefined, otro)).estado, 403);
    assert.equal((await llamar(s.base, 'GET', '/api/medico/pacientes/999999', undefined, medico)).estado, 404);
  });

  it('Hipótesis: aprobar (editada), rechazar, solo lo aprobado se envía y llega al paciente con email', async () => {
    const { pacienteId, token } = await pacienteConCita('hipotesis@ejemplo.test');
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const [h1, h2] = (await llamar(s.base, 'GET', `/api/medico/pacientes/${pacienteId}`, undefined, medico)).datos.hipotesis;
    assert.equal((await llamar(s.base, 'POST', `/api/medico/hipotesis/${h1.id}/enviar`, undefined, medico)).estado, 409, 'sin aprobar no se envía');
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.equal((await llamar(s.base, 'PATCH', `/api/medico/hipotesis/${h1.id}`, { accion: 'APROBAR' }, otro)).estado, 403);
    const ap = await llamar(s.base, 'PATCH', `/api/medico/hipotesis/${h1.id}`, { accion: 'APROBAR', texto: 'Probable extrasístole benigna; haremos un Holter.' }, medico);
    assert.equal(ap.datos.estado, 'APROBADA');
    if (h2) assert.equal((await llamar(s.base, 'PATCH', `/api/medico/hipotesis/${h2.id}`, { accion: 'RECHAZAR' }, medico)).datos.estado, 'RECHAZADA');
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta/informacion', undefined, token)).datos.length, 0, 'nada llega antes de enviar');
    const env = await llamar(s.base, 'POST', `/api/medico/hipotesis/${h1.id}/enviar`, undefined, medico);
    assert.equal(env.estado, 200);
    assert.equal((await llamar(s.base, 'POST', `/api/medico/hipotesis/${h1.id}/enviar`, undefined, medico)).estado, 409, 'no se envía dos veces');
    const info = await llamar(s.base, 'GET', '/api/cuenta/informacion', undefined, token);
    assert.deepEqual(info.datos.map((i: any) => i.texto), ['Probable extrasístole benigna; haremos un Holter.']);
    const correo = s.email.enviados.at(-1)!;
    assert.equal(correo.para, 'hipotesis@ejemplo.test');
    assert.ok(!/Holter|extras/i.test(correo.texto), 'el email no lleva datos de salud');
    // Hipótesis escrita por el médico: aprobada desde el principio.
    const propia = await llamar(s.base, 'POST', `/api/medico/pacientes/${pacienteId}/hipotesis`, { texto: 'Descartar hipertiroidismo' }, medico);
    assert.equal((s.db.prepare('SELECT estado FROM hipotesis WHERE id = ?').get(propia.datos.id) as { estado: string }).estado, 'APROBADA');
  });

  it('¿La derivación ha sido correcta? y notas privadas (solo las ve su médico)', async () => {
    const { pacienteId, citaId } = await pacienteConCita('derivacion@ejemplo.test');
    const medico = await tokenStaff(s, 'MEDICO', prof());
    assert.equal((await llamar(s.base, 'PUT', `/api/medico/citas/${citaId}/derivacion`, { correcta: false }, medico)).estado, 400, 'si no es correcta, pide cuál');
    assert.equal((await llamar(s.base, 'PUT', `/api/medico/citas/${citaId}/derivacion`, { correcta: false, especialidadCorrecta: 'Endocrinología' }, medico)).estado, 200);
    assert.equal((await llamar(s.base, 'PUT', `/api/medico/citas/${citaId}/derivacion`, { correcta: true }, medico)).estado, 200, 'se puede corregir');
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM valoracion_derivacion WHERE cita_id = ? AND correcta = 1', citaId), 1);
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.equal((await llamar(s.base, 'PUT', `/api/medico/citas/${citaId}/derivacion`, { correcta: true }, otro)).estado, 403);

    await llamar(s.base, 'POST', `/api/medico/pacientes/${pacienteId}/notas`, { texto: 'Revisar analítica en la próxima visita' }, medico);
    const f = await llamar(s.base, 'GET', `/api/medico/pacientes/${pacienteId}`, undefined, medico);
    assert.equal(f.datos.notas[0].texto, 'Revisar analítica en la próxima visita');
    assert.equal(f.datos.citas[0].derivacionCorrecta, 1);
    assert.equal((await llamar(s.base, 'POST', `/api/medico/pacientes/${pacienteId}/notas`, { texto: 'x' }, otro)).estado, 403);
  });

  it('documentos del paciente: enlace de un solo uso solo para su médico', async () => {
    const { pacienteId, token } = await pacienteConCita('documento@ejemplo.test');
    const pdf = Buffer.from('%PDF-1.4 informe ficticio').toString('base64');
    const cons = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'SEGUNDA_OPINION', motivo: 'Revisión', idiomaInformes: 'es', documentos: [{ nombre: 'informe.pdf', mime: 'application/pdf', base64: pdf }],
    }, token);
    assert.equal(cons.estado, 200);
    const docId = (s.db.prepare('SELECT id FROM documento WHERE consulta_id = ? AND paciente_id = ?').get(cons.datos.id, pacienteId) as { id: number }).id;
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const enlace = await llamar(s.base, 'POST', `/api/medico/documentos/${docId}/enlace`, undefined, medico);
    assert.equal(enlace.estado, 200);
    const r1 = await fetch(s.base + enlace.datos.url);
    assert.match(await r1.text(), /informe ficticio/);
    assert.equal((await fetch(s.base + enlace.datos.url)).status, 404, 'un solo uso');
    const otro = await tokenStaff(s, 'MEDICO', otroProf());
    assert.equal((await llamar(s.base, 'POST', `/api/medico/documentos/${docId}/enlace`, undefined, otro)).estado, 403);
  });

});
