import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { ModoReserva } from '../../src/logica/reserva';
import { crearServidor } from '../../server/api/servidor';
import type { Asistente } from '../../server/asistente/tipos';
import type { BD } from '../../server/db/conexion';
import { MyCareMock } from '../../server/integrations/mycare/mock';
import { SinaMock } from '../../server/integrations/sina/mock';
import { bdConDatos, contar } from '../ayuda';

const iaSilenciosa: Asistente = {
  async proponer() {
    return {
      mensaje: 'Cuéntame un poco más, por favor.', recomendarCita: false, especialidad: null, subespecialidad: null,
      tieneInformePrevio: false, segundaOpinion: false, justificacionMenor: null, prioridad: 3, resumenTriaje: '', temaSalud: null,
    };
  },
};

function levantar(modo: ModoReserva) {
  const db = bdConDatos();
  const mycare = new MyCareMock();
  const carpeta = mkdtempSync(join(tmpdir(), 'mpc-subidas-'));
  const servidor = crearServidor({
    db, modoReserva: modo, asistente: iaSilenciosa, integraciones: { mycare, sina: new SinaMock(db) }, carpetaSubidas: carpeta,
  });
  const ctx = { db, mycare, carpeta, servidor, base: '' };
  before(async () => {
    await new Promise<void>((ok) => servidor.listen(0, ok));
    ctx.base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  after(() => servidor.close());
  return ctx;
}

async function llamar(base: string, metodo: string, ruta: string, cuerpo?: unknown, token?: string) {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: (await r.json()) as any };
}

function idDe(db: BD, tabla: 'profesional' | 'especialidad', nombre: string): number {
  return (db.prepare(`SELECT id FROM ${tabla} WHERE nombre = ?`).get(nombre) as { id: number }).id;
}

const PACIENTE = { nombre: 'Paciente Ficticio', telefono: '600111222' };

describe('API · datos del hospital y centros (§1, §2)', () => {
  const s = levantar('SOLICITUD');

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
    assert.deepEqual(cardio.especialidades.map((e: any) => e.nombre).sort(),
      ['Angiología y Cirugía Vascular', 'Cardiología', 'Cirugía Cardíaca']);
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
    assert.ok(datos.every((p: any) => p.especialidad));
  });

  it('un profesional muestra los datos pendientes de confirmar', async () => {
    const { datos } = await llamar(s.base, 'GET', `/api/profesionales/${idDe(s.db, 'profesional', 'Dra. Estela Bejerano Hoyo')}`);
    assert.equal(datos.especialidad, 'Pediatría');
    assert.equal(datos.pendienteConfirmar, true);
    assert.deepEqual(datos.idiomas, ['es']);
  });

  it('un profesional sin especialidad (inactivo) no se muestra', async () => {
    const { estado } = await llamar(s.base, 'GET', `/api/profesionales/${idDe(s.db, 'profesional', 'Dr. Manuel García Munar')}`);
    assert.equal(estado, 404);
  });
});

describe('API · chat (§1, §3)', () => {
  const s = levantar('SOLICITUD');

  it('una emergencia responde con el 112 sin esperar a la IA', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/chat', {
      mensajes: [{ rol: 'paciente', texto: 'No puedo respirar' }], contexto: { paraQuien: 'YO' },
    });
    assert.equal(datos.urgencia.nivel, 'EMERGENCIA_112');
    assert.match(datos.mensaje, /112/);
  });

  it('una conversación normal devuelve la respuesta de la IA', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/chat', {
      mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' },
    });
    assert.equal(datos.mensaje, 'Cuéntame un poco más, por favor.');
    assert.equal(datos.recomendacion, null);
  });

  it('valida la petición', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/chat', { mensajes: [], contexto: { paraQuien: 'YO' } });
    assert.equal(estado, 400);
  });
});

describe('API · modo SOLICITUD y bandeja de gestores (§6, §8, §4)', () => {
  const s = levantar('SOLICITUD');
  const cardiologa = () => idDe(s.db, 'profesional', 'Dra. Covadonga Fernández-Golfín');

  it('crea una solicitud PENDIENTE con preferencias, triaje y pago', async () => {
    const { estado, datos } = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, profesionalId: cardiologa(), preferenciaDias: 'lunes o martes', preferenciaHorario: 'MANANA',
      modalidad: 'PRESENCIAL', resumenTriaje: 'Palpitaciones ocasionales', prioridad: 2,
      tipoPago: 'POLIZA_REEMBOLSO', aseguradora: 'Aseguradora Ejemplo', aceptaPrivacidad: true,
    });
    assert.equal(estado, 200);
    assert.equal(datos.estado, 'PENDIENTE');
    const fila = s.db.prepare('SELECT * FROM solicitud_cita WHERE id = ?').get(datos.id) as Record<string, unknown>;
    assert.equal(fila.tipo_pago, 'POLIZA_REEMBOLSO');
    assert.equal(fila.aseguradora, 'Aseguradora Ejemplo');
    assert.equal(fila.prioridad, 2);
  });

  it('"Le llamamos" no necesita médico', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, leLlamamos: true, tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    assert.equal(estado, 200);
  });

  it('sin médico ni especialidad (y sin "Le llamamos") se rechaza', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    assert.equal(estado, 400);
  });

  it('no se puede pedir una especialidad NO_RECOMENDABLE', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, especialidadId: idDe(s.db, 'especialidad', 'Diagnóstico por Imagen'), tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.equal(estado, 400);
  });

  it('se puede pedir por especialidad aunque no tenga médicos publicados (Chequeos médicos)', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, especialidadId: idDe(s.db, 'especialidad', 'Chequeos médicos'), tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.equal(estado, 200);
  });

  it('un menor sin responsable se rechaza; con responsable se guarda el vínculo', async () => {
    const menor = { nombre: 'Niño Ficticio', fechaNacimiento: '01/06/2019' };
    const sin = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: { ...menor, telefono: '600000000' }, especialidadId: idDe(s.db, 'especialidad', 'Pediatría'), tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.equal(sin.estado, 400);
    assert.match(sin.datos.error, /responsable/);
    const con = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: menor, responsable: { nombre: 'Madre Ficticia', telefono: '600333444', relacion: 'PADRE_MADRE' },
      especialidadId: idDe(s.db, 'especialidad', 'Pediatría'), tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.equal(con.estado, 200);
    const p = s.db
      .prepare(
        `SELECT pa.relacion_responsable AS rel, re.nombre AS resp, s.telefono_contacto AS tel FROM solicitud_cita s
         JOIN paciente pa ON pa.id = s.paciente_id JOIN paciente re ON re.id = pa.responsable_id WHERE s.id = ?`,
      )
      .get(con.datos.id) as { rel: string; resp: string; tel: string };
    assert.deepEqual({ ...p }, { rel: 'PADRE_MADRE', resp: 'Madre Ficticia', tel: '600333444' });
  });

  it('la reserva directa está desactivada en modo SOLICITUD', async () => {
    assert.equal((await llamar(s.base, 'GET', `/api/profesionales/${cardiologa()}/huecos`)).estado, 409);
    assert.equal((await llamar(s.base, 'POST', '/api/citas', { paciente: PACIENTE, huecoId: 1, tipoPago: 'PRIVADO', aceptaPrivacidad: true })).estado, 409);
  });

  it('la bandeja exige rol GESTOR o ADMIN', async () => {
    assert.equal((await llamar(s.base, 'GET', '/api/gestor/solicitudes')).estado, 401);
    assert.equal((await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, 'token-falso')).estado, 401);
    assert.equal((await llamar(s.base, 'GET', '/api/admin/pendientes', undefined, 'gestor-demo')).estado, 403);
  });

  it('la bandeja ordena por prioridad del triaje', async () => {
    await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, profesionalId: cardiologa(), prioridad: 1, resumenTriaje: 'preferente', tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    const { estado, datos } = await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, 'gestor-demo');
    assert.equal(estado, 200);
    assert.equal(datos[0].prioridad, 1);
    const prioridades = datos.map((d: any) => d.prioridad);
    assert.deepEqual(prioridades, [...prioridades].sort((a: number, b: number) => a - b));
  });

  it('estados: PENDIENTE → CONTACTADO → CONFIRMADA; al confirmar se registra en MyCare', async () => {
    const { datos: nueva } = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, profesionalId: cardiologa(), tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    const ruta = `/api/gestor/solicitudes/${nueva.id}`;
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'CONFIRMADA' }, 'gestor-demo')).estado, 409);
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'CONTACTADO', nota: 'Llamado' }, 'gestor-demo')).estado, 200);
    const ok = await llamar(s.base, 'PATCH', ruta, { estado: 'CONFIRMADA' }, 'gestor-demo');
    assert.equal(ok.estado, 200);
    assert.equal(ok.datos.mycareRef, `MOCK-MYCARE-SOLICITUD-${nueva.id}`);
    assert.equal(s.mycare.registradas.at(-1)?.profesional, 'Dra. Covadonga Fernández-Golfín');
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'DESCARTADA' }, 'gestor-demo')).estado, 409);
    const { datos: bandeja } = await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, 'gestor-demo');
    assert.ok(!bandeja.some((b: any) => b.id === nueva.id), 'las confirmadas salen de la bandeja');
  });

  it('CONTACTADO → DESCARTADA', async () => {
    const { datos: nueva } = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, leLlamamos: true, tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    const ruta = `/api/gestor/solicitudes/${nueva.id}`;
    await llamar(s.base, 'PATCH', ruta, { estado: 'CONTACTADO' }, 'gestor-demo');
    assert.equal((await llamar(s.base, 'PATCH', ruta, { estado: 'DESCARTADA', nota: 'No necesita cita' }, 'gestor-demo')).estado, 200);
  });
});

describe('API · modo AGENDA (§6, §7)', () => {
  const s = levantar('AGENDA');
  const prof = () => idDe(s.db, 'profesional', 'Dr. Javier Casas Limón');

  it('reserva un hueco ficticio, lo bloquea en SINA y lo registra en MyCare', async () => {
    const hueco = s.db.prepare('SELECT id FROM hueco WHERE profesional_id = ? AND libre = 1 ORDER BY inicio').get(prof()) as { id: number };
    const { estado, datos } = await llamar(s.base, 'POST', '/api/citas', {
      paciente: PACIENTE, huecoId: hueco.id, tipoPago: 'PRIVADO', aceptaPrivacidad: true, resumenTriaje: 'Cefaleas',
    });
    assert.equal(estado, 200);
    assert.equal(datos.profesional, 'Dr. Javier Casas Limón');
    assert.equal(datos.myCare.web, 'https://mycare.bluehc.es');
    const cita = s.db.prepare('SELECT sina_ref, mycare_ref FROM cita WHERE id = ?').get(datos.id) as Record<string, string>;
    assert.equal(cita.sina_ref, `MOCK-SINA-${hueco.id}`);
    assert.equal(cita.mycare_ref, `MOCK-MYCARE-CITA-${datos.id}`);
    const otra = await llamar(s.base, 'POST', '/api/citas', { paciente: PACIENTE, huecoId: hueco.id, tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    assert.equal(otra.estado, 409);
  });

  it('un paciente no válido no bloquea el hueco', async () => {
    const hueco = s.db.prepare('SELECT id FROM hueco WHERE profesional_id = ? AND libre = 1 ORDER BY inicio').get(prof()) as { id: number };
    const r = await llamar(s.base, 'POST', '/api/citas', {
      paciente: { nombre: 'Menor Ficticio', fechaNacimiento: '2018-01-01', telefono: '600000000' }, huecoId: hueco.id, tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.equal(r.estado, 400);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM hueco WHERE id = ? AND libre = 1', hueco.id), 1);
  });

  it('en modo AGENDA no se crean solicitudes, salvo "Le llamamos"', async () => {
    const r = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, profesionalId: prof(), tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    assert.equal(r.estado, 409);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, leLlamamos: true, tipoPago: 'PRIVADO', aceptaPrivacidad: true })).estado, 200);
  });
});

describe('API · consultas sin síntomas (§5)', () => {
  const s = levantar('SOLICITUD');
  const pdf = Buffer.from('%PDF-1.4 informe ficticio').toString('base64');

  it('paciente internacional: guarda los informes y lo envía al equipo de Pacientes Internacionales', async () => {
    const { estado, datos } = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'INTERNACIONAL', aceptaPrivacidad: true, paciente: { nombre: 'International Patient', telefono: '+44 7700 900123', idioma: 'en' },
      pais: 'Reino Unido', motivo: 'Valoración de prótesis de cadera', idiomaInformes: 'en',
      documentos: [{ nombre: 'report.pdf', mime: 'application/pdf', base64: pdf }],
    });
    assert.equal(estado, 200);
    assert.equal(datos.equipoDestino, 'Equipo de Pacientes Internacionales');
    const doc = s.db.prepare('SELECT ruta, tamano_bytes FROM documento WHERE consulta_id = ?').get(datos.id) as { ruta: string; tamano_bytes: number };
    assert.ok(existsSync(doc.ruta));
    assert.match(readFileSync(doc.ruta, 'utf8'), /informe ficticio/);
  });

  it('segunda opinión sin informes se rechaza', async () => {
    const { estado } = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'SEGUNDA_OPINION', paciente: PACIENTE, aceptaPrivacidad: true });
    assert.equal(estado, 400);
  });

  it('solo admite informes en español o inglés, y en PDF, JPG o PNG', async () => {
    const base = { tipo: 'SEGUNDA_OPINION', paciente: PACIENTE, aceptaPrivacidad: true, documentos: [{ nombre: 'a.pdf', mime: 'application/pdf', base64: pdf }] };
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', { ...base, idiomaInformes: 'fr' })).estado, 400);
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', base)).estado, 400);
    const exe = { ...base, idiomaInformes: 'es', documentos: [{ nombre: 'x.exe', mime: 'application/x-msdownload', base64: pdf }] };
    assert.equal((await llamar(s.base, 'POST', '/api/consultas', exe)).estado, 400);
  });

  it('chequeo médico y viajero internacional sin documentos', async () => {
    const c = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'CHEQUEO', paciente: PACIENTE, motivo: 'Chequeo anual', aceptaPrivacidad: true });
    assert.equal(c.datos.equipoDestino, 'Preventive & Longevity Center · Chequeos médicos');
    const v = await llamar(s.base, 'POST', '/api/consultas', {
      tipo: 'VIAJERO', paciente: PACIENTE, destinoViaje: 'Tailandia', fechaViaje: 'marzo 2027', aceptaPrivacidad: true,
    });
    assert.equal(v.datos.equipoDestino, 'Unidad del Viajero Internacional');
  });
});

describe('API · panel ADMIN (§1, §11)', () => {
  const s = levantar('SOLICITUD');

  it('lista profesionales pendientes, especialidades por decidir y temas pendientes', async () => {
    const { estado, datos } = await llamar(s.base, 'GET', '/api/admin/pendientes', undefined, 'admin-demo');
    assert.equal(estado, 200);
    assert.equal(datos.profesionales.length, 136);
    assert.equal(datos.profesionales.filter((p: any) => p.especialidad === null).length, 4);
    assert.equal(datos.profesionales[0].especialidad, null, 'los que no tienen especialidad salen primero');
    assert.deepEqual(datos.especialidades.map((e: any) => e.nombre), ['Genética Clínica', 'Reproducción Asistida']);
    assert.equal(datos.temas.length, 7);
  });

  it('el hospital completa y confirma un profesional', async () => {
    const id = idDe(s.db, 'profesional', 'Dra. Estela Bejerano Hoyo');
    const r = await llamar(s.base, 'PATCH', `/api/admin/profesionales/${id}`,
      { idiomas: ['es', 'en'], videollamada: true, duracionConsultaMin: 20, confirmar: true }, 'admin-demo');
    assert.equal(r.estado, 200);
    const p = s.db.prepare('SELECT idiomas, videollamada, duracion_consulta_min, pendiente_confirmar FROM profesional WHERE id = ?').get(id);
    assert.deepEqual({ ...(p as object) }, { idiomas: '["es","en"]', videollamada: 1, duracion_consulta_min: 20, pendiente_confirmar: 0 });
  });

  it('asignar especialidad a un profesional sin ella lo activa', async () => {
    const id = idDe(s.db, 'profesional', 'Dra. Teresa Sánchez Rodríguez');
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/profesionales/${id}`, { confirmar: true }, 'admin-demo')).estado, 400);
    const r = await llamar(s.base, 'PATCH', `/api/admin/profesionales/${id}`, { especialidad: 'Medicina Interna' }, 'admin-demo');
    assert.equal(r.estado, 200);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM profesional WHERE id = ? AND activo = 1', id), 1);
  });

  it('decidir una especialidad pendiente y marcar un tema como resuelto', async () => {
    const id = idDe(s.db, 'especialidad', 'Genética Clínica');
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/especialidades/${id}`, { activa: true }, 'admin-demo')).estado, 200);
    const { datos } = await llamar(s.base, 'GET', '/api/centros');
    assert.ok(datos.flatMap((c: any) => c.especialidades).some((e: any) => e.nombre === 'Genética Clínica'));
    assert.equal((await llamar(s.base, 'PATCH', '/api/admin/temas/acceso-api', { estado: 'RESUELTO' }, 'admin-demo')).estado, 200);
  });
});

describe('API · privacidad (RGPD) y "Mis citas"', () => {
  const s = levantar('SOLICITUD');

  it('sin aceptar la política de privacidad no se guarda nada', async () => {
    const antes = contar(s.db, 'SELECT COUNT(*) AS n FROM solicitud_cita');
    const sin = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, leLlamamos: true, tipoPago: 'PRIVADO' });
    assert.equal(sin.estado, 400);
    assert.match(sin.datos.error, /privacidad/);
    const consulta = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'CHEQUEO', paciente: PACIENTE, aceptaPrivacidad: false });
    assert.equal(consulta.estado, 400);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM solicitud_cita'), antes);
  });

  it('guarda cuándo se aceptó y devuelve un código de seguimiento', async () => {
    const { datos } = await llamar(s.base, 'POST', '/api/solicitudes', {
      paciente: PACIENTE, leLlamamos: true, tipoPago: 'PRIVADO', aceptaPrivacidad: true,
    });
    assert.match(datos.codigoSeguimiento, /^[0-9a-f-]{36}$/);
    const fila = s.db.prepare('SELECT consentimiento_en FROM solicitud_cita WHERE id = ?').get(datos.id) as { consentimiento_en: string };
    assert.ok(fila.consentimiento_en);
  });

  it('el paciente ve el estado con sus códigos, sin nombre ni teléfono', async () => {
    const prof = (s.db.prepare("SELECT id FROM profesional WHERE nombre = 'Dra. Covadonga Fernández-Golfín'").get() as { id: number }).id;
    const a = await llamar(s.base, 'POST', '/api/solicitudes', { paciente: PACIENTE, profesionalId: prof, tipoPago: 'PRIVADO', aceptaPrivacidad: true });
    const b = await llamar(s.base, 'POST', '/api/consultas', { tipo: 'CHEQUEO', paciente: PACIENTE, aceptaPrivacidad: true });
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${a.datos.id}`, { estado: 'CONTACTADO' }, 'gestor-demo');
    const { datos } = await llamar(s.base, 'GET', `/api/seguimiento?codigos=${a.datos.codigoSeguimiento},${b.datos.codigoSeguimiento},inventado`);
    assert.equal(datos.length, 2);
    const sol = datos.find((d: any) => d.codigo === a.datos.codigoSeguimiento);
    assert.equal(sol.estado, 'CONTACTADO');
    assert.equal(sol.profesional, 'Dra. Covadonga Fernández-Golfín');
    assert.equal(datos.find((d: any) => d.codigo === b.datos.codigoSeguimiento).tipo, 'CONSULTA_CHEQUEO');
    assert.ok(!JSON.stringify(datos).includes(PACIENTE.telefono));
    assert.ok(!JSON.stringify(datos).includes(PACIENTE.nombre));
  });

  it('códigos vacíos o inventados no devuelven nada', async () => {
    assert.deepEqual((await llamar(s.base, 'GET', '/api/seguimiento')).datos, []);
    assert.deepEqual((await llamar(s.base, 'GET', '/api/seguimiento?codigos=1,2,3')).datos, []);
  });
});
