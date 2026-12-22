// BLOQUE 1 — Cuentas de paciente.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { CADUCIDAD_CODIGO_MS, crearCodigo, verificarCodigo } from '../../server/auth/codigos';
import { crearSesion, renovarSesion, validarAcceso, DURACION_ACCESO_MS } from '../../server/auth/sesiones';
import { configTest } from '../../server/config';
import { componerEmail } from '../../server/email/plantillas';
import { Cifrador, documentoValido } from '../../server/seguridad/cifrado';
import { Limitador } from '../../server/seguridad/limitador';
import { bdConDatos, contar, entrar, idDe, levantar, llamar, pacienteListo } from '../ayuda';

const cfg = configTest();
const cif = new Cifrador(cfg.claveCifrado, cfg.secreto);
const T0 = new Date('2027-03-01T10:00:00Z');

describe('Códigos de acceso de 6 dígitos', () => {
  const db = bdConDatos();
  db.prepare("INSERT INTO cuenta (email) VALUES ('x@ejemplo.test')").run();

  it('correcto: se acepta una sola vez y solo se guarda el hash', () => {
    const codigo = crearCodigo(db, cif, 'Uno@Ejemplo.test', 'PACIENTE', T0);
    assert.match(codigo, /^\d{6}$/);
    assert.equal(contar(db, 'SELECT COUNT(*) AS n FROM codigo_acceso WHERE codigo_hash = ?', codigo), 0);
    assert.equal(verificarCodigo(db, cif, 'uno@ejemplo.test', codigo, 'PACIENTE', T0), 'OK');
    assert.equal(verificarCodigo(db, cif, 'uno@ejemplo.test', codigo, 'PACIENTE', T0), 'INEXISTENTE');
  });

  it('caducado a los 10 minutos', () => {
    const codigo = crearCodigo(db, cif, 'dos@ejemplo.test', 'PACIENTE', T0);
    const tarde = new Date(T0.getTime() + CADUCIDAD_CODIGO_MS + 1000);
    assert.equal(verificarCodigo(db, cif, 'dos@ejemplo.test', codigo, 'PACIENTE', tarde), 'CADUCADO');
  });

  it('incorrecto y agotado tras 5 intentos (ni siquiera vale después el correcto)', () => {
    const codigo = crearCodigo(db, cif, 'tres@ejemplo.test', 'PACIENTE', T0);
    const malo = codigo === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) assert.equal(verificarCodigo(db, cif, 'tres@ejemplo.test', malo, 'PACIENTE', T0), 'INCORRECTO');
    assert.equal(verificarCodigo(db, cif, 'tres@ejemplo.test', malo, 'PACIENTE', T0), 'AGOTADO');
    assert.equal(verificarCodigo(db, cif, 'tres@ejemplo.test', codigo, 'PACIENTE', T0), 'AGOTADO');
  });

  it('pedir un código nuevo anula el anterior; un código de paciente no vale para el personal', () => {
    const viejo = crearCodigo(db, cif, 'cuatro@ejemplo.test', 'PACIENTE', T0);
    const nuevo = crearCodigo(db, cif, 'cuatro@ejemplo.test', 'PACIENTE', T0);
    assert.equal(verificarCodigo(db, cif, 'cuatro@ejemplo.test', nuevo, 'STAFF', T0), 'INEXISTENTE');
    if (viejo !== nuevo) assert.equal(verificarCodigo(db, cif, 'cuatro@ejemplo.test', viejo, 'PACIENTE', T0), 'INCORRECTO');
    assert.equal(verificarCodigo(db, cif, 'cuatro@ejemplo.test', nuevo, 'PACIENTE', T0), 'OK');
  });
});

describe('Sesiones: acceso corto y renovación', () => {
  const db = bdConDatos();
  const cuentaId = Number(db.prepare("INSERT INTO cuenta (email) VALUES ('s@ejemplo.test')").run().lastInsertRowid);

  it('el acceso caduca a los 15 minutos; la renovación da una pareja nueva y anula la anterior', () => {
    const t = crearSesion(db, cif, 'PACIENTE', cuentaId, T0);
    assert.ok(validarAcceso(db, cif, t.acceso, T0));
    const despues = new Date(T0.getTime() + DURACION_ACCESO_MS + 1000);
    assert.equal(validarAcceso(db, cif, t.acceso, despues), null);
    const r = renovarSesion(db, cif, t.renovacion!, despues)!;
    assert.ok(r);
    assert.ok(validarAcceso(db, cif, r.acceso, despues));
    assert.equal(renovarSesion(db, cif, t.renovacion!, despues), null, 'el token de renovación usado ya no vale');
  });

  it('la renovación caduca a los 30 días', () => {
    const t = crearSesion(db, cif, 'PACIENTE', cuentaId, T0);
    assert.equal(renovarSesion(db, cif, t.renovacion!, new Date(T0.getTime() + 31 * 24 * 3600 * 1000)), null);
  });
});

describe('Límites, cifrado y emails', () => {
  it('el limitador corta a partir del máximo y se recupera al pasar la ventana', () => {
    const l = new Limitador(2, 1000);
    assert.ok(l.permitir('a', 0));
    assert.ok(l.permitir('a', 10));
    assert.equal(l.permitir('a', 20), false);
    assert.ok(l.permitir('b', 20));
    assert.ok(l.permitir('a', 1500));
  });

  it('AES-256-GCM: cifra distinto cada vez, descifra y detecta manipulaciones', () => {
    const a = cif.cifrar('12345678Z');
    assert.notEqual(a, cif.cifrar('12345678Z'));
    assert.equal(cif.descifrar(a), '12345678Z');
    const manipulado = a.slice(0, -4) + (a.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    assert.throws(() => cif.descifrar(manipulado));
    assert.equal(cif.descifrar('600111222'), '600111222', 'valores antiguos sin cifrar se leen tal cual');
  });

  it('valida DNI y NIE con su letra', () => {
    assert.ok(documentoValido('DNI', '12345678Z'));
    assert.ok(!documentoValido('DNI', '12345678A'));
    assert.ok(documentoValido('NIE', 'X1234567L'));
    assert.ok(!documentoValido('NIE', 'X1234567A'));
  });

  it('las plantillas de email no contienen datos de salud y existen en es y en', () => {
    const es = componerEmail('a@b.test', 'es', { tipo: 'INFO_MEDICO' });
    const en = componerEmail('a@b.test', 'en', { tipo: 'INFO_MEDICO' });
    assert.match(es.asunto, /Tu médico/);
    assert.match(en.asunto, /Your doctor/);
    assert.match(es.html, /Memorial/);
    assert.match(es.texto, /913 548 990/);
    const codigo = componerEmail('a@b.test', 'es', { tipo: 'CODIGO', codigo: '123456' });
    assert.match(codigo.html, /123456/);
  });
});

describe('API · entrar con email y código', () => {
  const s = levantar();

  it('flujo completo: pedir código, verificar, cuenta nueva y luego existente', async () => {
    const r1 = await llamar(s.base, 'POST', '/api/auth/codigo', { email: 'Nueva@Ejemplo.test' });
    assert.deepEqual(r1.datos, { enviado: true });
    assert.match(s.email.enviados.at(-1)!.asunto, /Tu código de acceso/);
    const codigo = s.email.ultimoCodigo('nueva@ejemplo.test')!;
    const v = await llamar(s.base, 'POST', '/api/auth/verificar', { email: 'nueva@ejemplo.test', codigo });
    assert.equal(v.estado, 200);
    assert.equal(v.datos.cuentaNueva, true);
    assert.ok(v.datos.acceso && v.datos.renovacion);
    const otra = await entrar(s, 'nueva@ejemplo.test');
    assert.ok(otra.acceso);
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM cuenta WHERE email = 'nueva@ejemplo.test'"), 1);
  });

  it('código incorrecto → 401', async () => {
    await llamar(s.base, 'POST', '/api/auth/codigo', { email: 'mal@ejemplo.test' });
    const correcto = s.email.ultimoCodigo('mal@ejemplo.test')!;
    const r = await llamar(s.base, 'POST', '/api/auth/verificar', { email: 'mal@ejemplo.test', codigo: correcto === '999999' ? '000000' : '999999' });
    assert.equal(r.estado, 401);
  });

  it('límite de códigos por email → 429', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await llamar(s.base, 'POST', '/api/auth/codigo', { email: 'muchos@ejemplo.test' })).estado, 200);
    assert.equal((await llamar(s.base, 'POST', '/api/auth/codigo', { email: 'muchos@ejemplo.test' })).estado, 429);
  });

  it('en web el token de renovación va en cookie httpOnly y no en la respuesta', async () => {
    await llamar(s.base, 'POST', '/api/auth/codigo', { email: 'web@ejemplo.test' });
    const codigo = s.email.ultimoCodigo('web@ejemplo.test')!;
    const r = await llamar(s.base, 'POST', '/api/auth/verificar', { email: 'web@ejemplo.test', codigo }, undefined, { 'X-Cliente': 'web' });
    assert.equal(r.datos.renovacion, undefined);
    const cookie = r.cabeceras.get('set-cookie')!;
    assert.match(cookie, /mpc_renovacion=.+; HttpOnly; SameSite=Lax; Path=\/api\/auth/);
    const renovado = await llamar(s.base, 'POST', '/api/auth/renovar', {}, undefined, { Cookie: cookie.split(';')[0], 'X-Cliente': 'web' });
    assert.equal(renovado.estado, 200);
    assert.ok(renovado.datos.acceso);
  });

  it('renovar, cerrar sesión y cerrar en todos los dispositivos', async () => {
    const a = await entrar(s, 'salir@ejemplo.test');
    const b = await entrar(s, 'salir@ejemplo.test');
    const r = await llamar(s.base, 'POST', '/api/auth/renovar', { renovacion: a.renovacion });
    assert.equal(r.estado, 200);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta', undefined, r.datos.acceso)).estado, 200);
    assert.equal((await llamar(s.base, 'POST', '/api/auth/salir', {}, r.datos.acceso)).estado, 200);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta', undefined, r.datos.acceso)).estado, 401);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta', undefined, b.acceso)).estado, 200);
    await llamar(s.base, 'POST', '/api/auth/salir-todo', {}, b.acceso);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta', undefined, b.acceso)).estado, 401);
    assert.equal((await llamar(s.base, 'POST', '/api/auth/renovar', { renovacion: b.renovacion })).estado, 401);
  });
});

describe('API · perfil, familiares y consentimientos', () => {
  const s = levantar();

  it('el perfil guarda DNI y teléfono cifrados y el hash del DNI para buscar', async () => {
    const { acceso } = await entrar(s, 'perfil@ejemplo.test');
    const r = await llamar(s.base, 'PUT', '/api/cuenta/perfil', {
      nombre: 'Ana', apellidos: 'Ficticia', fechaNacimiento: '15/04/1975', sexo: 'MUJER', telefono: '611222333', idioma: 'es',
      documentoTipo: 'DNI', documento: '12345678-z', alergias: 'Penicilina', medicacion: 'Ninguna', tipoPago: 'POLIZA_REEMBOLSO', aseguradora: 'Ejemplo',
    }, acceso);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.documento, '12345678Z');
    assert.equal(r.datos.telefono, '611222333');
    const fila = s.db.prepare('SELECT telefono, documento_cifrado, documento_hash FROM paciente WHERE id = ?').get(r.datos.id) as Record<string, string>;
    assert.ok(fila.telefono.startsWith('v1:') && !fila.telefono.includes('611222333'));
    assert.ok(fila.documento_cifrado.startsWith('v1:') && !fila.documento_cifrado.includes('12345678'));
    assert.equal(fila.documento_hash, s.srv.cif.hash('doc:12345678Z'));
    assert.equal((await llamar(s.base, 'PUT', '/api/cuenta/perfil', { nombre: 'Ana', fechaNacimiento: '1975-04-15', telefono: '611222333', documentoTipo: 'DNI', documento: '12345678A' }, acceso)).estado, 400);
  });

  it('familiares a cargo: añadir, editar, quitar; un menor no puede tener "familiar a cargo" como responsable', async () => {
    const { token } = await pacienteListo(s, 'familia@ejemplo.test');
    const hija = await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Hija', fechaNacimiento: '2018-02-01', relacion: 'PADRE_MADRE' }, token);
    assert.equal(hija.estado, 200);
    assert.equal(hija.datos.relacion, 'PADRE_MADRE');
    assert.ok(hija.datos.edadMeses < 216);
    assert.equal((await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Sobrino', fechaNacimiento: '2015-02-01', relacion: 'FAMILIAR_A_CARGO' }, token)).estado, 400);
    const abuelo = await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Abuelo', fechaNacimiento: '1940-02-01', relacion: 'FAMILIAR_A_CARGO' }, token);
    assert.equal(abuelo.estado, 200);
    const editado = await llamar(s.base, 'PUT', `/api/cuenta/familiares/${abuelo.datos.id}`, { nombre: 'Abuelo Juan', fechaNacimiento: '1940-02-01', relacion: 'FAMILIAR_A_CARGO' }, token);
    assert.equal(editado.datos.nombre, 'Abuelo Juan');
    assert.equal((await llamar(s.base, 'DELETE', `/api/cuenta/familiares/${abuelo.datos.id}`, undefined, token)).estado, 200);
    const cuenta = await llamar(s.base, 'GET', '/api/cuenta', undefined, token);
    assert.deepEqual(cuenta.datos.perfiles.map((p: any) => p.nombre), ['Paciente', 'Hija']);
  });

  it('consentimientos con versión; se pueden retirar, y sin ellos no se envían datos de salud', async () => {
    const { token } = await pacienteListo(s, 'consiente@ejemplo.test');
    await llamar(s.base, 'POST', '/api/cuenta/consentimientos', { tipo: 'MEJORA_IA', aceptar: true }, token);
    let c = await llamar(s.base, 'GET', '/api/cuenta', undefined, token);
    assert.deepEqual([...c.datos.consentimientos].sort(), ['DATOS_SALUD', 'MEJORA_IA', 'PRIVACIDAD']);
    await llamar(s.base, 'POST', '/api/cuenta/consentimientos', { tipo: 'DATOS_SALUD', aceptar: false }, token);
    c = await llamar(s.base, 'GET', '/api/cuenta', undefined, token);
    assert.ok(!c.datos.consentimientos.includes('DATOS_SALUD'));
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Cardiología') }, token);
    assert.equal(sol.estado, 400);
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM consentimiento WHERE tipo = 'DATOS_SALUD' AND retirado_en IS NOT NULL"), 1);
  });
});

describe('API · el chat se usa sin cuenta y se vincula al iniciar sesión', () => {
  const s = levantar();

  it('la conversación hecha sin cuenta pasa a "Mis conversaciones" al entrar', async () => {
    const chat = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Me duele la rodilla' }], contexto: { paraQuien: 'YO' } });
    const { token } = await pacienteListo(s, 'vincula@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${chat.datos.conversacionId}/vincular`, { clave: 'clave-equivocada-123' }, token)).estado, 404);
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${chat.datos.conversacionId}/vincular`, { clave: chat.datos.clave }, token)).estado, 200);
    const lista = await llamar(s.base, 'GET', '/api/cuenta/conversaciones', undefined, token);
    assert.equal(lista.datos[0].primerMensaje, 'Me duele la rodilla');
    const detalle = await llamar(s.base, 'GET', `/api/cuenta/conversaciones/${chat.datos.conversacionId}`, undefined, token);
    assert.equal(detalle.datos.mensajes.length, 2);
    // Y la solicitud de cita queda unida a esa conversación.
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', {
      especialidadId: idDe(s.db, 'especialidad', 'Traumatología y Cirugía Ortopédica'), conversacionId: chat.datos.conversacionId,
    }, token);
    assert.equal(sol.estado, 200);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM solicitud_cita WHERE id = ? AND conversacion_id = ?', sol.datos.id, chat.datos.conversacionId), 1);
  });

  it('con cuenta, la edad del chat sale del perfil elegido (reglas pediátricas)', async () => {
    const { token } = await pacienteListo(s, 'bebe@ejemplo.test');
    const hoy = new Date();
    const nacimiento = new Date(hoy.getTime() - 40 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const bebe = await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Bebé', fechaNacimiento: nacimiento, relacion: 'PADRE_MADRE' }, token);
    const r = await llamar(s.base, 'POST', '/api/chat', {
      mensajes: [{ rol: 'paciente', texto: 'Tiene fiebre' }], contexto: { paraQuien: 'YO' }, pacienteId: bebe.datos.id,
    }, token);
    assert.equal(r.datos.urgencia?.nivel, 'URGENCIAS_HOSPITAL');
  });
});

describe('API · Mi cuenta: exportar y eliminar', () => {
  const s = levantar();
  const pdf = Buffer.from('%PDF-1.4 informe').toString('base64');

  it('descargar mis datos devuelve todo en JSON, descifrado', async () => {
    const { token } = await pacienteListo(s, 'exporta@ejemplo.test', { documentoTipo: 'DNI', documento: '12345678Z' });
    await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Cardiología') }, token);
    const r = await llamar(s.base, 'GET', '/api/cuenta/exportar', undefined, token);
    assert.equal(r.estado, 200);
    assert.match(r.cabeceras.get('content-disposition')!, /attachment/);
    assert.equal(r.datos.cuenta.email, 'exporta@ejemplo.test');
    assert.equal(r.datos.perfiles[0].documento, '12345678Z');
    assert.equal(r.datos.solicitudes.length, 1);
    assert.equal(r.datos.solicitudes[0].telefono_contacto, '600111222');
  });

  it('eliminar la cuenta anonimiza lo que se conserva y borra conversaciones y documentos', async () => {
    const { token } = await pacienteListo(s, 'borra@ejemplo.test', { documentoTipo: 'DNI', documento: '12345678Z' });
    await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' } }, token);
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Cardiología') }, token);
    const cons = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'SEGUNDA_OPINION', idiomaInformes: 'es', documentos: [{ nombre: 'informe.pdf', mime: 'application/pdf', base64: pdf }],
    }, token);
    const ruta = (s.db.prepare('SELECT ruta FROM documento WHERE consulta_id = ?').get(cons.datos.id) as { ruta: string }).ruta;
    assert.equal((await llamar(s.base, 'DELETE', '/api/cuenta', {}, token)).estado, 400, 'hay que confirmar');
    assert.equal((await llamar(s.base, 'DELETE', '/api/cuenta', { confirmar: 'ELIMINAR' }, token)).estado, 200);
    assert.equal((await llamar(s.base, 'GET', '/api/cuenta', undefined, token)).estado, 401);
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM cuenta WHERE email = 'borra@ejemplo.test'"), 0);
    const solicitud = s.db.prepare('SELECT s.estado, s.telefono_contacto, pa.nombre, pa.documento_cifrado FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id WHERE s.id = ?')
      .get(sol.datos.id) as Record<string, unknown>;
    assert.equal(solicitud.nombre, 'Paciente anonimizado');
    assert.equal(solicitud.documento_cifrado, null);
    assert.equal(solicitud.telefono_contacto, '');
    assert.ok(!existsSync(ruta));
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM mensaje m JOIN conversacion c ON c.id = m.conversacion_id WHERE c.cuenta_id = (SELECT cuenta_id FROM solicitud_cita WHERE id = ?)', sol.datos.id), 0);
  });
});

describe('API · un paciente nunca ve datos de otro', () => {
  const s = levantar();
  const pdf = Buffer.from('%PDF-1.4 privado').toString('base64');

  it('en cada endpoint de "Mi cuenta" y al pedir para un perfil ajeno', async () => {
    const a = await pacienteListo(s, 'ana@ejemplo.test');
    const b = await pacienteListo(s, 'beto@ejemplo.test');
    const hijoA = await llamar(s.base, 'POST', '/api/cuenta/familiares', { nombre: 'Hijo A', fechaNacimiento: '2019-01-01', relacion: 'PADRE_MADRE' }, a.token);
    const chatA = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Secreto de Ana' }], contexto: { paraQuien: 'YO' } }, a.token);
    const consA = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'SEGUNDA_OPINION', idiomaInformes: 'es', documentos: [{ nombre: 'a.pdf', mime: 'application/pdf', base64: pdf }],
    }, a.token);
    const docA = (s.db.prepare('SELECT id FROM documento WHERE consulta_id = ?').get(consA.datos.id) as { id: number }).id;
    await llamar(s.base, 'POST', '/api/solicitudes', { especialidadId: idDe(s.db, 'especialidad', 'Cardiología') }, a.token);

    const verB = async (metodo: string, ruta: string, cuerpo?: unknown) => (await llamar(s.base, metodo, ruta, cuerpo, b.token)).estado;
    assert.equal(await verB('GET', `/api/cuenta/conversaciones/${chatA.datos.conversacionId}`), 404);
    assert.equal(await verB('GET', `/api/cuenta/documentos/${docA}`), 404);
    assert.equal(await verB('PUT', `/api/cuenta/familiares/${hijoA.datos.id}`, { nombre: 'Xavi', fechaNacimiento: '2019-01-01', relacion: 'PADRE_MADRE' }), 404);
    assert.equal(await verB('DELETE', `/api/cuenta/familiares/${hijoA.datos.id}`), 404);
    assert.equal(await verB('POST', '/api/solicitudes', { pacienteId: a.pacienteId, especialidadId: idDe(s.db, 'especialidad', 'Cardiología') }), 404);
    assert.equal(await verB('POST', '/api/solicitudes', { pacienteId: hijoA.datos.id, especialidadId: idDe(s.db, 'especialidad', 'Pediatría') }), 404);
    assert.equal(await verB('POST', '/api/consultas', { tipo: 'CHEQUEO', pacienteId: a.pacienteId }), 404);
    assert.equal(await verB('POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'x' }], contexto: { paraQuien: 'YO' }, pacienteId: hijoA.datos.id }), 404);
    assert.equal(await verB('POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'x' }], contexto: { paraQuien: 'YO' }, conversacionId: chatA.datos.conversacionId }), 404);
    assert.equal(await verB('POST', `/api/conversaciones/${chatA.datos.conversacionId}/vincular`, { clave: 'adivinada-123456' }), 404);

    const listasB = await Promise.all(['/api/cuenta/pedidos', '/api/cuenta/conversaciones', '/api/cuenta/documentos', '/api/cuenta/notificaciones']
      .map((r) => llamar(s.base, 'GET', r, undefined, b.token)));
    for (const l of listasB) assert.deepEqual(l.datos, []);
    const exportB = await llamar(s.base, 'GET', '/api/cuenta/exportar', undefined, b.token);
    assert.ok(!JSON.stringify(exportB.datos).includes('Secreto de Ana'));
    assert.ok(!JSON.stringify(exportB.datos).includes('Hijo A'));
  });

  it('sin sesión, ningún endpoint de "Mi cuenta" responde', async () => {
    for (const r of ['/api/cuenta', '/api/cuenta/pedidos', '/api/cuenta/conversaciones', '/api/cuenta/documentos', '/api/cuenta/exportar']) {
      assert.equal((await llamar(s.base, 'GET', r)).estado, 401, r);
    }
  });
});

describe('API · descargas con enlace de un solo uso', () => {
  const s = levantar();
  const pdf = Buffer.from('%PDF-1.4 contenido').toString('base64');

  it('el enlace funciona una vez y solo para documentos propios', async () => {
    const a = await pacienteListo(s, 'descarga@ejemplo.test');
    const b = await pacienteListo(s, 'otro-descarga@ejemplo.test');
    const cons = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'SEGUNDA_OPINION', idiomaInformes: 'es', documentos: [{ nombre: 'informe.pdf', mime: 'application/pdf', base64: pdf }],
    }, a.token);
    const docId = (s.db.prepare('SELECT id FROM documento WHERE consulta_id = ?').get(cons.datos.id) as { id: number }).id;
    assert.equal((await llamar(s.base, 'POST', '/api/cuenta/descargas', { documentoId: docId }, b.token)).estado, 404);
    const enlace = await llamar(s.base, 'POST', '/api/cuenta/descargas', { documentoId: docId }, a.token);
    const primera = await fetch(s.base + enlace.datos.url);
    assert.equal(primera.status, 200);
    assert.match(await primera.text(), /contenido/);
    assert.equal((await fetch(s.base + enlace.datos.url)).status, 404);
    const datos = await llamar(s.base, 'POST', '/api/cuenta/descargas', {}, a.token);
    const json = await (await fetch(s.base + datos.datos.url)).json();
    assert.equal(json.cuenta.email, 'descarga@ejemplo.test');
  });
});
