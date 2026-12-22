// BLOQUE 3 — Calendario y agenda del médico.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { madridAUtc, sumarDias, utcAMadrid } from '../../src/logica/zonaHoraria';
import { crearCita, enviarRecordatorios, guardarHorario, huecosLibres } from '../../server/servicios/agenda';
import { bdConDatos, contar, idDe, levantar, llamar, pacienteListo, staffListo, tokenStaff } from '../ayuda';

describe('Zona horaria Europe/Madrid', () => {
  it('invierno UTC+1 y verano UTC+2', () => {
    assert.equal(madridAUtc('2027-01-11', '09:00')!.toISOString(), '2027-01-11T08:00:00.000Z');
    assert.equal(madridAUtc('2027-07-12', '09:00')!.toISOString(), '2027-07-12T07:00:00.000Z');
    assert.deepEqual(utcAMadrid(new Date('2027-01-11T08:00:00Z')), { fecha: '2027-01-11', hora: '09:00', diaSemana: 1 });
  });

  it('cambio de hora de primavera (28/03/2027): las 02:30 no existen; las 03:00 son las 01:00 UTC', () => {
    assert.equal(madridAUtc('2027-03-28', '02:30'), null);
    assert.equal(madridAUtc('2027-03-28', '01:30')!.toISOString(), '2027-03-28T00:30:00.000Z');
    assert.equal(madridAUtc('2027-03-28', '03:00')!.toISOString(), '2027-03-28T01:00:00.000Z');
  });

  it('cambio de hora de otoño (31/10/2027): las 02:30 existen y se resuelven de forma estable', () => {
    const t = madridAUtc('2027-10-31', '02:30')!;
    assert.ok(t);
    assert.equal(utcAMadrid(t).hora, '02:30');
    assert.equal(madridAUtc('2027-10-31', '04:00')!.toISOString(), '2027-10-31T03:00:00.000Z');
  });

  it('sumar días cruzando meses y años', () => {
    assert.equal(sumarDias('2027-12-31', 1), '2028-01-01');
    assert.equal(sumarDias('2028-03-01', -1), '2028-02-29');
  });
});

describe('Huecos desde el horario y las ausencias', () => {
  const db = bdConDatos();
  const prof = idDe(db, 'profesional', 'Dr. Javier Casas Limón');
  const ahora = new Date('2027-01-01T00:00:00Z');

  it('el horario genera huecos en hora de Madrid', () => {
    guardarHorario(db, prof, [{ diaSemana: 1, horaInicio: '09:00', horaFin: '11:00', modalidad: 'PRESENCIAL', duracionMin: 30 }]);
    const h = huecosLibres(db, prof, new Date('2027-01-11T00:00:00Z'), new Date('2027-01-12T00:00:00Z'), ahora);
    assert.deepEqual(h.map((x) => x.inicio), ['2027-01-11T08:00:00.000Z', '2027-01-11T08:30:00.000Z', '2027-01-11T09:00:00.000Z', '2027-01-11T09:30:00.000Z']);
    const verano = huecosLibres(db, prof, new Date('2027-07-12T00:00:00Z'), new Date('2027-07-13T00:00:00Z'), ahora);
    assert.equal(verano[0].inicio, '2027-07-12T07:00:00.000Z', 'en verano las 09:00 son las 07:00 UTC');
  });

  it('el día del cambio de hora de primavera desaparece la hora que no existe', () => {
    guardarHorario(db, prof, [{ diaSemana: 7, horaInicio: '01:00', horaFin: '04:00', modalidad: 'PRESENCIAL', duracionMin: 30 }]);
    const h = huecosLibres(db, prof, new Date('2027-03-27T22:00:00Z'), new Date('2027-03-28T22:00:00Z'), ahora);
    assert.deepEqual(h.map((x) => utcAMadrid(new Date(x.inicio)).hora), ['01:00', '01:30', '03:00', '03:30']);
  });

  it('el día del cambio de hora de otoño no hay huecos duplicados', () => {
    const h = huecosLibres(db, prof, new Date('2027-10-30T22:00:00Z'), new Date('2027-10-31T23:00:00Z'), ahora);
    assert.equal(new Set(h.map((x) => x.inicio)).size, h.length);
    assert.equal(h.length, 6);
  });

  it('las ausencias y lo ya pasado quitan huecos', () => {
    guardarHorario(db, prof, [{ diaSemana: 1, horaInicio: '09:00', horaFin: '11:00', modalidad: 'PRESENCIAL', duracionMin: 30 }]);
    db.prepare("INSERT INTO ausencia (profesional_id, desde, hasta, motivo, creada_en) VALUES (?, '2027-01-11T08:20:00.000Z', '2027-01-11T09:10:00.000Z', 'Congreso', '2027-01-01')").run(prof);
    const h = huecosLibres(db, prof, new Date('2027-01-11T00:00:00Z'), new Date('2027-01-12T00:00:00Z'), ahora);
    assert.deepEqual(h.map((x) => x.inicio), ['2027-01-11T09:30:00.000Z']);
    assert.deepEqual(huecosLibres(db, prof, new Date('2027-01-11T00:00:00Z'), new Date('2027-01-12T00:00:00Z'), new Date('2027-01-12T00:00:00Z')), []);
  });

  it('un horario con franjas solapadas se rechaza', () => {
    assert.throws(() => guardarHorario(db, prof, [
      { diaSemana: 2, horaInicio: '09:00', horaFin: '12:00', modalidad: 'PRESENCIAL', duracionMin: 30 },
      { diaSemana: 2, horaInicio: '11:00', horaFin: '13:00', modalidad: 'PRESENCIAL', duracionMin: 30 },
    ]), /solapan/);
  });
});

describe('Citas sin solapes', () => {
  const db = bdConDatos();
  const prof = idDe(db, 'profesional', 'Dr. Lorenzo Silva Hernández');
  guardarHorario(db, prof, [{ diaSemana: 1, horaInicio: '09:00', horaFin: '10:00', modalidad: 'PRESENCIAL', duracionMin: 30 }]);
  const srv = { db, ahora: () => new Date('2027-01-01T00:00:00Z'), enTransaccion: <T>(fn: () => T) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } } as never;

  it('un hueco ocupado ya no se ofrece ni se puede reservar otra vez', () => {
    const c = crearCita(srv, { profesionalId: prof, inicio: '2027-01-11T08:00:00.000Z', pacienteId: 1, cuentaId: null });
    assert.equal(c.fin, '2027-01-11T08:30:00.000Z');
    assert.throws(() => crearCita(srv, { profesionalId: prof, inicio: '2027-01-11T08:00:00.000Z', pacienteId: 2, cuentaId: null }), /ya no está disponible/);
    assert.throws(() => crearCita(srv, { profesionalId: prof, inicio: '2027-01-11T08:10:00.000Z', pacienteId: 2, cuentaId: null }), /ya no está disponible/,
      'una hora que no es un hueco del horario no se acepta');
    const libres = huecosLibres(db, prof, new Date('2027-01-11T00:00:00Z'), new Date('2027-01-12T00:00:00Z'), new Date('2027-01-01T00:00:00Z'));
    assert.deepEqual(libres.map((h) => h.inicio), ['2027-01-11T08:30:00.000Z']);
  });

  it('el índice único impide dos citas activas del mismo médico a la misma hora', () => {
    assert.throws(() => db.prepare("INSERT INTO cita (paciente_id, profesional_id, inicio, fin) VALUES (1, ?, '2027-01-11T08:00:00.000Z', '2027-01-11T08:30:00.000Z')").run(prof), /UNIQUE/);
  });
});

describe('API · agenda, confirmación por el gestor y cambios', () => {
  let ahora = new Date('2027-01-11T06:00:00Z'); // lunes 07:00 en Madrid
  const s = levantar('SOLICITUD', { reloj: () => ahora });
  const prof = () => idDe(s.db, 'profesional', 'Dra. Covadonga Fernández-Golfín');

  async function solicitudContactada(email: string) {
    const p = await pacienteListo(s, email);
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: prof(), resumenTriaje: 'Palpitaciones' }, p.token);
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${sol.datos.id}`, { estado: 'CONTACTADO' }, await tokenStaff(s, 'GESTOR'));
    return { ...p, solicitudId: sol.datos.id as number };
  }

  it('el gestor confirma eligiendo un hueco; la cita aparece al instante en el calendario del médico y el paciente recibe el email', async () => {
    const gestor = await tokenStaff(s, 'GESTOR');
    const { solicitudId, token } = await solicitudContactada('confirma@ejemplo.test');
    assert.equal((await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${solicitudId}`, { estado: 'CONFIRMADA' }, gestor)).estado, 400, 'confirmar exige hueco');
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, gestor);
    const hueco = cal.datos.huecos[0];
    const r = await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, { inicio: hueco.inicio }, gestor);
    assert.equal(r.estado, 200);
    assert.equal(s.email.enviados.at(-1)!.asunto, 'Tu cita está confirmada');
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const calMedico = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, medico);
    assert.ok(calMedico.datos.citas.some((c: any) => c.id === r.datos.citaId && c.motivo === 'Palpitaciones'));
    assert.ok(!calMedico.datos.huecos.some((h: any) => h.inicio === hueco.inicio), 'el hueco deja de estar libre');
    const pedidos = await llamar(s.base, 'GET', '/api/cuenta/pedidos', undefined, token);
    assert.equal(pedidos.datos[0].tipo, 'CITA');
    assert.equal(pedidos.datos[0].fecha, hueco.inicio);
  });

  it('una videollamada exige enlace https', async () => {
    const gestor = await tokenStaff(s, 'GESTOR');
    const { solicitudId } = await solicitudContactada('video@ejemplo.test');
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, gestor);
    const base = { inicio: cal.datos.huecos[0].inicio, modalidad: 'VIDEOLLAMADA' };
    assert.equal((await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, base, gestor)).estado, 400);
    assert.equal((await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, { ...base, enlaceVideo: 'http://inseguro.example' }, gestor)).estado, 400);
    const ok = await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, { ...base, enlaceVideo: 'https://video.example/sala-1' }, gestor);
    assert.equal(ok.estado, 200);
    assert.match(s.email.enviados.at(-1)!.texto, /https:\/\/video\.example\/sala-1/);
  });

  it('el paciente cambia y cancela su cita: email en cada caso y el hueco queda libre', async () => {
    const gestor = await tokenStaff(s, 'GESTOR');
    const { solicitudId, token } = await solicitudContactada('cambia@ejemplo.test');
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, gestor);
    const [h1] = cal.datos.huecos;
    const { datos } = await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, { inicio: h1.inicio }, gestor);
    const otros = await llamar(s.base, 'GET', `/api/cuenta/citas/${datos.citaId}/huecos`, undefined, token);
    const h2 = otros.datos[0];
    const cambio = await llamar(s.base, 'POST', `/api/cuenta/citas/${datos.citaId}/cambiar`, { inicio: h2.inicio }, token);
    assert.equal(cambio.estado, 200);
    assert.equal(s.email.enviados.at(-1)!.asunto, 'Tu cita ha cambiado');
    const tras = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario`, undefined, gestor);
    assert.ok(tras.datos.huecos.some((h: any) => h.inicio === h1.inicio), 'el hueco anterior vuelve a estar libre');
    assert.equal((await llamar(s.base, 'POST', `/api/cuenta/citas/${datos.citaId}/cancelar`, {}, token)).estado, 200);
    assert.equal(s.email.enviados.at(-1)!.asunto, 'Tu cita se ha cancelado');
    assert.equal((await llamar(s.base, 'POST', `/api/cuenta/citas/${datos.citaId}/cancelar`, {}, token)).estado, 409);
    const otro = await pacienteListo(s, 'ajeno-cita@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', `/api/cuenta/citas/${datos.citaId}/cambiar`, { inicio: h2.inicio }, otro.token)).estado, 404);
  });

  it('el médico gestiona su horario y ausencias, pero no los de otro', async () => {
    const medico = await tokenStaff(s, 'MEDICO', prof());
    const otroProf = idDe(s.db, 'profesional', 'Dr. Javier Casas Limón');
    const franjas = [{ diaSemana: 2, horaInicio: '10:00', horaFin: '12:00', modalidad: 'VIDEOLLAMADA', duracionMin: 20 }];
    assert.equal((await llamar(s.base, 'PUT', `/api/agenda/${prof()}/horario`, { franjas }, medico)).estado, 200);
    assert.equal((await llamar(s.base, 'PUT', `/api/agenda/${otroProf}/horario`, { franjas }, medico)).estado, 403);
    assert.equal((await llamar(s.base, 'GET', `/api/agenda/${otroProf}/calendario`, undefined, medico)).estado, 403);
    const aus = await llamar(s.base, 'POST', `/api/agenda/${prof()}/ausencias`, { desde: '2027-01-19T00:00:00Z', hasta: '2027-01-20T00:00:00Z', motivo: 'Congreso' }, medico);
    assert.equal(aus.estado, 200);
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario?desde=2027-01-19T00:00:00Z&hasta=2027-01-20T00:00:00Z`, undefined, medico);
    assert.deepEqual(cal.datos.huecos, []);
    assert.equal(cal.datos.ausencias.length, 1);
    const gestor = await tokenStaff(s, 'GESTOR');
    assert.equal((await llamar(s.base, 'PUT', `/api/agenda/${otroProf}/horario`, { franjas }, gestor)).estado, 200, 'el gestor sí puede');
  });

  it('el médico cancela sus citas pero no las de otro', async () => {
    const gestor = await tokenStaff(s, 'GESTOR');
    const otroProf = idDe(s.db, 'profesional', 'Dr. Felipe Hernández Hernández');
    const p = await pacienteListo(s, 'medico-cancela@ejemplo.test');
    const sol = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: otroProf }, p.token);
    await llamar(s.base, 'PATCH', `/api/gestor/solicitudes/${sol.datos.id}`, { estado: 'CONTACTADO' }, gestor);
    const cal = await llamar(s.base, 'GET', `/api/agenda/${otroProf}/calendario`, undefined, gestor);
    const conf = await llamar(s.base, 'POST', `/api/gestor/solicitudes/${sol.datos.id}/confirmar`, { inicio: cal.datos.huecos[0].inicio }, gestor);
    const medico = await tokenStaff(s, 'MEDICO', prof());
    assert.equal((await llamar(s.base, 'POST', `/api/medico/citas/${conf.datos.citaId}/cancelar`, {}, medico)).estado, 403);
    const suMedico = await staffListo(s, 'MEDICO', { profesionalId: otroProf });
    assert.equal((await llamar(s.base, 'POST', `/api/medico/citas/${conf.datos.citaId}/cancelar`, {}, suMedico.token)).estado, 200);
  });

  it('recordatorio por email 24 h antes, una sola vez', async () => {
    const gestor = await tokenStaff(s, 'GESTOR');
    const { solicitudId } = await solicitudContactada('recuerda@ejemplo.test');
    const cal = await llamar(s.base, 'GET', `/api/agenda/${prof()}/calendario?desde=2027-01-12T00:00:00Z&hasta=2027-01-13T00:00:00Z`, undefined, gestor);
    const h = cal.datos.huecos[0];
    await llamar(s.base, 'POST', `/api/gestor/solicitudes/${solicitudId}/confirmar`, { inicio: h.inicio }, gestor);
    const antes = new Date(new Date(h.inicio).getTime() - 30 * 3600 * 1000);
    assert.equal(await enviarRecordatorios(s.srv, antes), 0, 'todavía falta más de un día');
    const vispera = new Date(new Date(h.inicio).getTime() - 24 * 3600 * 1000);
    assert.equal(await enviarRecordatorios(s.srv, vispera), 1);
    assert.equal(s.email.enviados.at(-1)!.asunto, 'Recordatorio: tienes cita mañana');
    assert.equal(await enviarRecordatorios(s.srv, vispera), 0, 'no se repite');
  });
});

describe('API · modo AGENDA: reserva directa y doble reserva simultánea', () => {
  const ahora = new Date('2027-01-11T06:00:00Z');
  const s = levantar('AGENDA', { reloj: () => ahora });
  const prof = () => idDe(s.db, 'profesional', 'Dr. Javier Casas Limón');

  it('dos pacientes reservan el mismo hueco a la vez: solo uno lo consigue', async () => {
    const a = await pacienteListo(s, 'rapido-a@ejemplo.test');
    const b = await pacienteListo(s, 'rapido-b@ejemplo.test');
    const huecos = await llamar(s.base, 'GET', `/api/profesionales/${prof()}/huecos`);
    const inicio = huecos.datos[0].inicio;
    const [ra, rb] = await Promise.all([
      llamar(s.base, 'POST', '/api/citas', { profesionalId: prof(), inicio }, a.token),
      llamar(s.base, 'POST', '/api/citas', { profesionalId: prof(), inicio }, b.token),
    ]);
    assert.deepEqual([ra.estado, rb.estado].sort(), [200, 409]);
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM cita WHERE profesional_id = ? AND inicio = ? AND estado = 'PROGRAMADA'", prof(), inicio), 1);
    const ok = ra.estado === 200 ? ra : rb;
    const cita = s.db.prepare('SELECT sina_ref, mycare_ref FROM cita WHERE id = ?').get(ok.datos.id) as Record<string, string>;
    assert.equal(cita.sina_ref, `MOCK-SINA-${ok.datos.id}`);
    assert.equal(cita.mycare_ref, `MOCK-MYCARE-CITA-${ok.datos.id}`);
  });

  it('reservar exige sesión y un hueco real; en AGENDA no se crean solicitudes salvo "Le llamamos"', async () => {
    const huecos = await llamar(s.base, 'GET', `/api/profesionales/${prof()}/huecos`);
    assert.equal((await llamar(s.base, 'POST', '/api/citas', { profesionalId: prof(), inicio: huecos.datos[0].inicio })).estado, 401);
    const p = await pacienteListo(s, 'agenda-otro@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/citas', { profesionalId: prof(), inicio: '2027-01-11T08:07:00.000Z' }, p.token)).estado, 409);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: prof() }, p.token)).estado, 409);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { leLlamamos: true }, p.token)).estado, 200);
  });
});
