// BLOQUE 9 — Cálculos del panel de resultados (REAL y SIMULADO por separado) y valoración del asistente.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularResultados, periodoDe, resultadosCsv } from '../../server/servicios/resultados';
import { bdConDatos, idDe, levantar, llamar, tokenStaff } from '../ayuda';

const TRAUMA = 'Traumatología y Cirugía Ortopédica';

function preparar() {
  const db = bdConDatos();
  const trauma = idDe(db, 'especialidad', TRAUMA);
  const prof = (db.prepare('SELECT id FROM profesional WHERE especialidad_id = ? AND activo = 1 LIMIT 1').get(trauma) as { id: number }).id;
  const real = Number(db.prepare("INSERT INTO paciente (nombre, telefono, ficticio, creado_en) VALUES ('Paciente Real De Prueba', '600000099', 0, '2027-01-01T00:00:00Z')").run().lastInsertRowid);
  const ficticio = (db.prepare('SELECT id FROM paciente WHERE ficticio = 1 LIMIT 1').get() as { id: number }).id;

  const conv = (paciente: number, creada: string, extra: { urgencia?: string; especialidad?: string; simulado?: number } = {}) =>
    Number(db.prepare(
      'INSERT INTO conversacion (paciente_id, clave_hash, creada_en, actualizada_en, urgencia, especialidad_sugerida, simulado) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(paciente, 'h', creada, creada, extra.urgencia ?? null, extra.especialidad ?? null, extra.simulado ?? 0).lastInsertRowid);
  const sol = (paciente: number, creada: string, extra: { leLlamamos?: number; origen?: string; resumen?: string; especialidad?: number } = {}) =>
    Number(db.prepare(
      `INSERT INTO solicitud_cita (paciente_id, telefono_contacto, especialidad_id, le_llamamos, origen, resumen_triaje, creada_en, actualizada_en)
       VALUES (?, 'cifrado', ?, ?, ?, ?, ?, ?)`,
    ).run(paciente, extra.especialidad ?? null, extra.leLlamamos ?? 0, extra.origen ?? null, extra.resumen ?? null, creada, creada).lastInsertRowid);
  const cita = (paciente: number, solicitud: number, creada: string, inicio: string) =>
    Number(db.prepare(
      "INSERT INTO cita (paciente_id, profesional_id, solicitud_id, inicio, fin, estado, creada_en) VALUES (?, ?, ?, ?, ?, 'PROGRAMADA', ?)",
    ).run(paciente, prof, solicitud, inicio, new Date(new Date(inicio).getTime() + 1_800_000).toISOString(), creada).lastInsertRowid);

  // REAL
  const c1 = conv(real, '2027-01-11T09:00:00Z', { especialidad: TRAUMA });
  conv(real, '2027-01-11T10:00:00Z', { urgencia: 'EMERGENCIA_112' });
  const c3 = conv(real, '2027-01-12T23:30:00Z', { urgencia: 'URGENCIAS_HOSPITAL' }); // en Madrid ya es el día 13
  const s1 = sol(real, '2027-01-11T09:30:00Z', { especialidad: trauma, resumen: 'Motivo: rodilla\n- ¿Qué lado?: derecha' });
  sol(real, '2027-01-11T11:00:00Z', { leLlamamos: 1, origen: 'HABLAR_PERSONA', resumen: 'Quiere hablar con alguien' });
  const s3 = sol(real, '2027-01-12T08:00:00Z', { especialidad: trauma, resumen: 'Motivo: hombro\n- ¿Qué lado?: No consta' });
  const a1 = cita(real, s1, '2027-01-12T09:30:00Z', '2027-01-20T09:00:00Z'); // 24 h después de la solicitud
  const a2 = cita(real, s3, '2027-01-12T20:00:00Z', '2027-01-20T09:30:00Z'); // 12 h después
  db.prepare("INSERT INTO valoracion_derivacion (cita_id, profesional_id, correcta, especialidad_sugerida, creada_en) VALUES (?, ?, 1, ?, '2027-01-12T12:00:00Z')").run(a1, prof, TRAUMA);
  db.prepare("INSERT INTO valoracion_derivacion (cita_id, profesional_id, correcta, especialidad_sugerida, especialidad_correcta, creada_en) VALUES (?, ?, 0, ?, 'Reumatología', '2027-01-12T21:00:00Z')").run(a2, prof, TRAUMA);
  db.prepare("INSERT INTO valoracion_paciente (conversacion_id, puntuacion, creada_en) VALUES (?, 5, '2027-01-11T09:10:00Z')").run(c1);
  db.prepare("INSERT INTO valoracion_paciente (conversacion_id, puntuacion, creada_en) VALUES (?, 4, '2027-01-12T23:40:00Z')").run(c3);
  // SIMULADO (marcado o de paciente ficticio)
  conv(real, '2027-01-11T12:00:00Z', { simulado: 1, urgencia: 'EMERGENCIA_112' });
  sol(ficticio, '2027-01-11T12:30:00Z', { especialidad: trauma, resumen: 'Demo completa' });
  // Fuera del rango
  conv(real, '2027-02-01T09:00:00Z');
  return db;
}

describe('Resultados para dirección · cálculos', () => {
  const db = preparar();
  const r = calcularResultados(db, { desde: '2027-01-11', hasta: '2027-01-13', agrupacion: 'dia' });

  it('totales y separación REAL / SIMULADO', () => {
    assert.deepEqual(r.real.totales, { conversaciones: 3, solicitudes: 3, citas: 2 });
    assert.deepEqual(r.simulado.totales, { conversaciones: 1, solicitudes: 1, citas: 0 });
    assert.equal(r.simulado.urgencias.llamar112, 1);
    assert.equal(r.real.urgencias.llamar112, 1, 'la urgencia simulada no cuenta en REAL');
  });

  it('por día en hora de Madrid y por semana', () => {
    assert.deepEqual(r.real.porPeriodo, [
      { periodo: '2027-01-11', conversaciones: 2, solicitudes: 2, citas: 0 },
      { periodo: '2027-01-12', conversaciones: 0, solicitudes: 1, citas: 2 },
      { periodo: '2027-01-13', conversaciones: 1, solicitudes: 0, citas: 0 },
    ]);
    const semana = calcularResultados(db, { desde: '2027-01-11', hasta: '2027-01-13', agrupacion: 'semana' });
    assert.deepEqual(semana.real.porPeriodo, [{ periodo: '2027-01-11', conversaciones: 3, solicitudes: 3, citas: 2 }]);
    assert.equal(periodoDe('2027-01-17T22:30:00Z', 'semana'), '2027-01-11', 'domingo por la noche sigue siendo esa semana');
    assert.equal(periodoDe('2027-01-17T23:30:00Z', 'semana'), '2027-01-18', 'en Madrid ya es lunes');
  });

  it('por especialidad', () => {
    const t = r.real.porEspecialidad.find((e) => e.especialidad === TRAUMA)!;
    assert.deepEqual({ ...t }, { especialidad: TRAUMA, conversaciones: 1, solicitudes: 2, citas: 2 });
  });

  it('% de derivaciones correctas y principales correcciones', () => {
    assert.equal(r.real.derivaciones.valoradas, 2);
    assert.equal(r.real.derivaciones.porcentajeCorrectas, 50);
    assert.deepEqual(r.real.derivaciones.correcciones, [{ de: TRAUMA, a: 'Reumatología', veces: 1 }]);
  });

  it('urgencias, tiempo medio solicitud → cita, "Hablar con una persona", valoración y llamadas evitadas', () => {
    assert.deepEqual(r.real.urgencias, { llamar112: 1, urgenciasMemorial: 1 });
    assert.equal(r.real.tiempoMedioSolicitudACitaHoras, 18);
    assert.equal(r.real.hablarConPersona.usos, 1);
    assert.deepEqual(r.real.valoracion, { media: 4.5, numero: 2 });
    assert.equal(r.real.llamadasEvitadas, 1, 'solo la solicitud con el resumen completo (sin "No consta" y sin ser llamada)');
  });

  it('sin datos: ceros y medias vacías', () => {
    const vacio = calcularResultados(db, { desde: '2026-06-01', hasta: '2026-06-02', agrupacion: 'dia' });
    assert.deepEqual(vacio.real.totales, { conversaciones: 0, solicitudes: 0, citas: 0 });
    assert.equal(vacio.real.derivaciones.porcentajeCorrectas, null);
    assert.equal(vacio.real.tiempoMedioSolicitudACitaHoras, null);
    assert.equal(vacio.real.valoracion.media, null);
  });

  it('CSV con la columna REAL/SIMULADO, separado por ";" y con BOM para Excel', () => {
    const csv = resultadosCsv(r);
    assert.ok(csv.startsWith('﻿datos;metrica;periodo;especialidad;valor'));
    assert.match(csv, /REAL;total_conversaciones;2027-01-11\.\.2027-01-13;;3/);
    assert.match(csv, /SIMULADO;total_solicitudes;2027-01-11\.\.2027-01-13;;1/);
    assert.match(csv, /REAL;derivaciones_correctas_pct;;;50/);
    assert.match(csv, /REAL;correccion;;Traumatología y Cirugía Ortopédica -> Reumatología;1/);
  });
});

describe('API · resultados y valoración', () => {
  const s = levantar('SOLICITUD', { reloj: () => new Date('2027-01-13T10:00:00Z') });

  it('el paciente valora al asistente (con o sin cuenta) y ADMIN ve resultados y CSV', async () => {
    const chat = await llamar(s.base, 'POST', '/api/chat', { mensajes: [{ rol: 'paciente', texto: 'Hola' }], contexto: { paraQuien: 'YO' } });
    const { conversacionId, clave } = chat.datos;
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${conversacionId}/valoracion`, { puntuacion: 4 })).estado, 404, 'sin clave no');
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${conversacionId}/valoracion`, { puntuacion: 6, clave })).estado, 400);
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${conversacionId}/valoracion`, { puntuacion: 4, clave })).estado, 200);
    assert.equal((await llamar(s.base, 'POST', `/api/conversaciones/${conversacionId}/valoracion`, { puntuacion: 5, clave })).estado, 200, 'se puede cambiar');

    const admin = await tokenStaff(s, 'ADMIN');
    const r = await llamar(s.base, 'GET', '/api/admin/resultados?agrupacion=semana', undefined, admin);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.real.totales.conversaciones, 1);
    assert.deepEqual(r.datos.real.valoracion, { media: 5, numero: 1 });
    const csv = await fetch(`${s.base}/api/admin/resultados.csv?desde=2027-01-01&hasta=2027-01-31`, { headers: { Authorization: `Bearer ${admin}` } });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type')!, /text\/csv/);
    assert.match(csv.headers.get('content-disposition')!, /resultados-2027-01-01-a-2027-01-31\.csv/);
    assert.match(await csv.text(), /REAL;valoracion_media;;;5/);
    assert.equal((await llamar(s.base, 'GET', '/api/admin/resultados?desde=ayer', undefined, admin)).estado, 400);
  });
});
