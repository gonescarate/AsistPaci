import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { contar, idDe, levantar, llamar, pacienteListo, tokenStaff } from '../ayuda';

const ANONIMO = { nombre: 'Paciente Ficticio', telefono: '600111222' };

describe('API · datos del hospital y centros (§1, §2)', () => {
  const s = levantar();

  it('GET /api/config devuelve los datos reales y el modo de reserva', async () => {
    const { estado, datos } = await llamar(s.base, 'GET', '/api/config');
    assert.equal(estado, 200);
    assert.equal(datos.modoReserva, 'SOLICITUD');
    assert.equal(datos.hospital.nombreApp, 'MPC Hospital');
    assert.equal(datos.hospital.telefono, '913 548 990');
    assert.equal(datos.myCare.web, 'https://mycare.bluehc.es');
  });

  it('GET /api/centros agrupa las especialidades activas por Center', async () => {
    const { datos } = await llamar(s.base, 'GET', '/api/centros');
    assert.equal(datos.length, 12);
    const cardio = datos.find((c: any) => c.nombre === 'Cardiovascular Center');
    assert.deepEqual(cardio.especialidades.map((e: any) => e.nombre).sort(), ['Angiología y Cirugía Vascular', 'Cardiología', 'Cirugía Cardíaca']);
    const todas = datos.flatMap((c: any) => c.especialidades);
    assert.ok(!todas.some((e: any) => e.nombre === 'Reproducción Asistida'), 'pendiente de confirmar');
    assert.equal(todas.find((e: any) => e.nombre === 'Urgencias').reservable, false);
  });

  it('especialidad → profesionales activos, con subespecialidad', async () => {
    const { datos } = await llamar(s.base, 'GET', `/api/especialidades/${idDe(s.db, 'especialidad', 'Otorrinolaringología')}`);
    assert.equal(datos.profesionales.length, 10);
    assert.ok(datos.subespecialidades.includes('Rinología, Laringología y Voz'));
  });

  it('GET /api/profesionales lista los activos para el buscador', async () => {
    const { datos } = await llamar(s.base, 'GET', '/api/profesionales');
    // 132 activos menos los 3 de Reproducción Asistida (2) y Genética Clínica (1), pendientes de confirmar.
    assert.equal(datos.length, 129);
  });

  it('un profesional muestra los datos pendientes de confirmar; uno sin especialidad no se muestra', async () => {
    const { datos } = await llamar(s.base, 'GET', `/api/profesionales/${idDe(s.db, 'profesional', 'Dra. Estela Bejerano Hoyo')}`);
    assert.equal(datos.especialidad, 'Pediatría');
    assert.equal(datos.pendienteConfirmar, true);
    assert.equal((await llamar(s.base, 'GET', `/api/profesionales/${idDe(s.db, 'profesional', 'Dr. Manuel García Munar')}`)).estado, 404);
  });

  it('cabeceras de seguridad en todas las respuestas', async () => {
    const { cabeceras } = await llamar(s.base, 'GET', '/api/config');
    assert.equal(cabeceras.get('x-content-type-options'), 'nosniff');
    assert.equal(cabeceras.get('x-frame-options'), 'DENY');
    assert.equal(cabeceras.get('cache-control'), 'no-store');
  });

  it('CORS solo para los orígenes permitidos', async () => {
    const bueno = await llamar(s.base, 'GET', '/api/config', undefined, undefined, { Origin: 'http://localhost:8081' });
    assert.equal(bueno.cabeceras.get('access-control-allow-origin'), 'http://localhost:8081');
    const malo = await llamar(s.base, 'GET', '/api/config', undefined, undefined, { Origin: 'https://otra-web.example' });
    assert.equal(malo.cabeceras.get('access-control-allow-origin'), null);
  });
});

describe('API · chat (§1, §3)', () => {
  const s = levantar();

  it('una emergencia responde con el 112 sin esperar a la IA', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'No puedo respirar' }], contexto: { paraQuien: 'YO' } });
    assert.equal(datos.urgencia.nivel, 'EMERGENCIA_112');
    assert.match(datos.mensaje, /112/);
  });

  it('una conversación normal devuelve la respuesta y queda guardada', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' } });
    assert.equal(datos.mensaje, 'Cuéntame un poco más, por favor.');
    assert.ok(datos.conversacionId);
    assert.ok(datos.clave);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM mensaje WHERE conversacion_id = ?', datos.conversacionId), 2);
  });

  it('sin la clave no se puede continuar la conversación de otro', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' } });
    const ajena = await llamar(s.base, 'POST', '/api/chat', {
      mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' }, conversacionId: datos.conversacionId, clave: 'inventada-1234567890',
    });
    assert.equal(ajena.estado, 404);
  });

  it('valida la petición', async () => {
    assert.equal((await llamar(s.base, 'POST', '/api/chat', { mensajes: [], contexto: { paraQuien: 'YO' } })).estado, 400);
  });
});

describe('API · modo SOLICITUD y bandeja de gestores (§6, §8, §4)', () => {
  const s = levantar();
  const cardiologa = () => idDe(s.db, 'profesional', 'Dra. Covadonga Fernández-Golfín');

  it('pedir cita sin sesión no se permite', async () => {
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: ANONIMO, profesionalId: cardiologa(), aceptaPrivacidad: true });
    assert.equal(r.estado, 401);
  });

  it('crea una solicitud PENDIENTE con preferencias, triaje y pago, y avisa por email', async () => {
    const { token } = await pacienteListo(s, 'solicitud@ejemplo.test');
    const { estado, datos } = await llamar(s.base, 'POST', '/api/solicitudes', {
      profesionalId: cardiologa(), preferenciaDias: 'lunes o martes', preferenciaHorario: 'MANANA', modalidad: 'PRESENCIAL',
      resumenTriaje: 'Palpitaciones ocasionales', prioridad: 2, tipoPago: 'POLIZA_REEMBOLSO', aseguradora: 'Aseguradora Ejemplo',
    }, token);
    assert.equal(estado, 200);
    assert.equal(datos.estado, 'PENDIENTE');
    const fila = s.db.prepare('SELECT * FROM solicitud_cita WHERE id = ?').get(datos.id) as Record<string, unknown>;
    assert.equal(fila.tipo_pago, 'POLIZA_REEMBOLSO');
    assert.equal(fila.aseguradora, 'Aseguradora Ejemplo');
    assert.equal(fila.prioridad, 2);
    assert.ok(fila.cuenta_id);
    assert.ok(String(fila.telefono_contacto).startsWith('v1:'), 'el teléfono se guarda cifrado');
    assert.equal(s.email.enviados.at(-1)?.asunto, 'Hemos recibido tu solicitud');
  });

  it('"Le llamamos" funciona sin cuenta, aceptando la privacidad', async () => {
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { paciente: ANONIMO, leLlamamos: true })).estado, 400);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { paciente: ANONIMO, leLlamamos: true, aceptaPrivacidad: true })).estado, 200);
  });

  it('sin médico ni especialidad (y sin "Le llamamos") se rechaza', async () => {
    const { token } = await pacienteListo(s, 'sinmedico@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', {}, token)).estado, 400);
  });

  it('no se puede pedir una especialidad NO_RECOMENDABLE', async () => {
    const { token } = await pacienteListo(s, 'imagen@ejemplo.test');
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Diagnóstico por Imagen') }, token);
    assert.equal(r.estado, 400);
  });

  it('se puede pedir por especialidad aunque no tenga médicos publicados (Chequeos médicos)', async () => {
    const { token } = await pacienteListo(s, 'chequeo@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Chequeos médicos') }, token)).estado, 200);
  });

  it('cita para un hijo menor: el responsable es el titular de la cuenta', async () => {
    const { token } = await pacienteListo(s, 'madre@ejemplo.test');
    const hijo = await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Niño', apellidos: 'Ficticio', fechaNacimiento: '01/06/2019', relacion: 'PADRE_MADRE' }, token);
    assert.equal(hijo.estado, 200);
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { pacienteId: hijo.datos.id, especialidadId: idDe(s.db, 'especialidad', 'Pediatría') }, token);
    assert.equal(r.estado, 200);
    const p = s.db.prepare(
      `SELECT pa.relacion_responsable AS rel, re.nombre AS resp FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id
       JOIN paciente re ON re.id = pa.responsable_id WHERE s.id = ?`,
    ).get(r.datos.id) as { rel: string; resp: string };
    assert.deepEqual({ ...p }, { rel: 'PADRE_MADRE', resp: 'Paciente' });
  });

  it('la reserva directa está desactivada en modo SOLICITUD', async () => {
    assert.equal((await llamar(s.base, 'GET', `/api/profesionales/${cardiologa()}/huecos`)).estado, 409);
  });

  it('la bandeja exige rol GESTOR o ADMIN', async () => {
    assert.equal((await llamar(s.base, 'GET', '/api/gestor/solicitudes')).estado, 401);
    assert.equal((await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, 'token-falso')).estado, 401);
    assert.equal((await llamar(s.base, 'GET', '/api/admin/pendientes', undefined, await tokenStaff(s, 'GESTOR'))).estado, 403);
  });

  it('la bandeja ordena por prioridad y muestra el teléfono descifrado', async () => {
    const { token } = await pacienteListo(s, 'preferente@ejemplo.test', { telefono: '600999888' });
    await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: cardiologa(), prioridad: 1, resumenTriaje: 'preferente' }, token);
    const { estado, datos } = await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, await tokenStaff(s, 'GESTOR'));
    assert.equal(estado, 200);
    assert.equal(datos[0].prioridad, 1);
    assert.equal(datos[0].telefono, '600999888');
    const prioridades = datos.map((d: any) => d.prioridad);
    assert.deepEqual(prioridades, [...prioridades].sort((a: number, b: number) => a - b));
  });

  it('estados: PENDIENTE → CONTACTADO → CONFIRMADA; al confirmar se registra en MyCare', async () => {
    const { token } = await pacienteListo(s, 'estados@ejemplo.test');
    const { datos: nueva } = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: cardiologa() }, token);
    const ruta = `/api/gestor/solicitudes/${nueva.id}`;
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'CONFIRMADA' }, await tokenStaff(s, 'GESTOR'))).estado, 409);
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'CONTACTADO', nota: 'Llamado' }, await tokenStaff(s, 'GESTOR'))).estado, 200);
    const ok = await llamar(s.base, 'PATCH', ruta, { estado: 'CONFIRMADA' }, await tokenStaff(s, 'GESTOR'));
    assert.equal(ok.estado, 200);
    assert.equal(ok.datos.mycareRef, `MOCK-MYCARE-SOLICITUD-${nueva.id}`);
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'DESCARTADA' }, await tokenStaff(s, 'GESTOR'))).estado, 409);
  });
});

describe('API · modo AGENDA (§6, §7)', () => {
  const s = levantar('AGENDA');
  const prof = () => idDe(s.db, 'profesional', 'Dr. Javier Casas Limón');

  it('reserva un hueco con sesión, lo bloquea en SINA y lo registra en MyCare', async () => {
    const { token } = await pacienteListo(s, 'agenda@ejemplo.test');
    const hueco = s.db.prepare('SELECT id FROM hueco WHERE profesional_id = ? AND libre = 1 ORDER BY inicio').get(prof()) as { id: number };
    assert.equal((await llamar(s.base, 'POST', '/api/citas', { huecoId: hueco.id })).estado, 401);
    const { estado, datos } = await llamar(s.base, 'POST', '/api/citas', { huecoId: hueco.id, resumenTriaje: 'Cefaleas' }, token);
    assert.equal(estado, 200);
    assert.equal(datos.profesional, 'Dr. Javier Casas Limón');
    const cita = s.db.prepare('SELECT sina_ref, mycare_ref, cuenta_id FROM cita WHERE id = ?').get(datos.id) as Record<string, unknown>;
    assert.equal(cita.sina_ref, `MOCK-SINA-${hueco.id}`);
    assert.equal(cita.mycare_ref, `MOCK-MYCARE-CITA-${datos.id}`);
    assert.ok(cita.cuenta_id);
    assert.equal((await llamar(s.base, 'POST', '/api/citas', { huecoId: hueco.id }, token)).estado, 409);
  });

  it('en modo AGENDA no se crean solicitudes, salvo "Le llamamos"', async () => {
    const { token } = await pacienteListo(s, 'agenda2@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: prof() }, token)).estado, 409);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { leLlamamos: true }, token)).estado, 200);
  });
});

describe('API · consultas sin síntomas (§5)', () => {
  const s = levantar();
  const pdf = Buffer.from('%PDF-1.4 informe ficticio').toString('base64');

  it('requieren sesión', async () => {
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', { tipo: 'CHEQUEO' })).estado, 401);
  });

  it('paciente internacional: guarda los informes ligados a la cuenta', async () => {
    const { token } = await pacienteListo(s, 'international@example.test', { idioma: 'en' });
    const { estado, datos } = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'INTERNACIONAL', pais: 'Reino Unido', motivo: 'Valoración de prótesis de cadera', idiomaInformes: 'en',
      documentos: [{ nombre: 'report.pdf', mime: 'application/pdf', base64: pdf }],
    }, token);
    assert.equal(estado, 200);
    assert.equal(datos.equipoDestino, 'Equipo de Pacientes Internacionales');
    const doc = s.db.prepare('SELECT ruta, cuenta_id FROM documento WHERE consulta_id = ?').get(datos.id) as { ruta: string; cuenta_id: number };
    assert.ok(existsSync(doc.ruta));
    assert.ok(doc.cuenta_id);
    assert.match(readFileSync(doc.ruta, 'utf8'), /informe ficticio/);
  });

  it('segunda opinión sin informes, idioma no admitido o formato no admitido se rechazan', async () => {
    const { token } = await pacienteListo(s, 'segunda@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', { tipo: 'SEGUNDA_OPINION' }, token)).estado, 400);
    const base = { tipo: 'SEGUNDA_OPINION', documentos: [{ nombre: 'a.pdf', mime: 'application/pdf', base64: pdf }] };
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', { ...base, idiomaInformes: 'fr' }, token)).estado, 400);
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', base, token)).estado, 400);
    const exe = { ...base, idiomaInformes: 'es', documentos: [{ nombre: 'x.exe', mime: 'application/x-msdownload', base64: pdf }] };
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', exe, token)).estado, 400);
  });

  it('chequeo médico y viajero internacional sin documentos', async () => {
    const { token } = await pacienteListo(s, 'viajero@ejemplo.test');
    const c = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'CHEQUEO', motivo: 'Chequeo anual' }, token);
    assert.equal(c.datos.equipoDestino, 'Preventive & Longevity Center · Chequeos médicos');
    const v = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'VIAJERO', destinoViaje: 'Tailandia', fechaViaje: 'marzo 2027' }, token);
    assert.equal(v.datos.equipoDestino, 'Unidad del Viajero Internacional');
  });
});

describe('API · panel ADMIN (§1, §11)', () => {
  const s = levantar();

  it('lista profesionales pendientes, especialidades por decidir y temas pendientes', async () => {
    const { estado, datos } = await llamar(s.base, 'GET', '/api/admin/pendientes', undefined, await tokenStaff(s, 'ADMIN'));
    assert.equal(estado, 200);
    assert.equal(datos.profesionales.length, 136);
    assert.equal(datos.profesionales[0].especialidad, null, 'los que no tienen especialidad salen primero');
    assert.deepEqual(datos.especialidades.map((e: any) => e.nombre), ['Genética Clínica', 'Reproducción Asistida']);
    assert.equal(datos.temas.length, 7);
  });

  it('el hospital completa y confirma un profesional; asignar especialidad lo activa', async () => {
    const id = idDe(s.db, 'profesional', 'Dra. Estela Bejerano Hoyo');
    const r = await llamar(s.base, 'PATCH', `/api/admin/profesionales/${id}`, { idiomas: ['es', 'en'], videollamada: true, duracionConsultaMin: 20, confirmar: true }, await tokenStaff(s, 'ADMIN'));
    assert.equal(r.estado, 200);
    const p = s.db.prepare('SELECT idiomas, videollamada, duracion_consulta_min, pendiente_confirmar FROM profesional WHERE id = ?').get(id);
    assert.deepEqual({ ...(p as object) }, { idiomas: '["es","en"]', videollamada: 1, duracion_consulta_min: 20, pendiente_confirmar: 0 });
    const otro = idDe(s.db, 'profesional', 'Dra. Teresa Sánchez Rodríguez');
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/profesionales/${otro}`, { confirmar: true }, await tokenStaff(s, 'ADMIN'))).estado, 400);
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/profesionales/${otro}`, { especialidad: 'Medicina Interna' }, await tokenStaff(s, 'ADMIN'))).estado, 200);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM profesional WHERE id = ? AND activo = 1', otro), 1);
  });

  it('decidir una especialidad pendiente y marcar un tema como resuelto', async () => {
    const id = idDe(s.db, 'especialidad', 'Genética Clínica');
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/especialidades/${id}`, { activa: true }, await tokenStaff(s, 'ADMIN'))).estado, 200);
    assert.equal((await llamar(s.base, 'PATCH', '/api/admin/temas/acceso-api', { estado: 'RESUELTO' }, await tokenStaff(s, 'ADMIN'))).estado, 200);
  });
});

describe('API · seguimiento con códigos (dispositivo)', () => {
  const s = levantar();

  it('el estado se consulta con el código, sin nombre ni teléfono', async () => {
    const a = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: ANONIMO, leLlamamos: true, aceptaPrivacidad: true });
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${a.datos.id}`, { estado: 'CONTACTADO' }, await tokenStaff(s, 'GESTOR'));
    const { datos } = await llamar(s.base, 'GET', `/api/seguimiento?codigos=${a.datos.codigoSeguimiento},inventado`);
    assert.equal(datos.length, 1);
    assert.equal(datos[0].estado, 'CONTACTADO');
    assert.ok(!JSON.stringify(datos).includes(ANONIMO.telefono));
    assert.ok(!JSON.stringify(datos).includes(ANONIMO.nombre));
    assert.deepEqual((await llamar(s.base, 'GET', '/api/seguimiento')).datos, []);
  });
});
