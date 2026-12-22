// BLOQUE 8 — Piloto acotado: configuración de ejemplo, filtro del asistente, reservas y panel ADMIN.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { responderChat } from '../../server/asistente/chat';
import type { Asistente } from '../../server/asistente/tipos';
import { activarPiloto, estadoPiloto, profesionalesEnPiloto } from '../../server/servicios/piloto';
import { bdConDatos, idDe, levantar, llamar, pacienteListo, tokenStaff, trasSeguimiento } from '../ayuda';

function simulado(especialidad: string): Asistente {
  return {
    async proponer() {
      return {
        mensaje: `Te propongo ${especialidad}.`, recomendarCita: true, especialidad, subespecialidad: null, tieneInformePrevio: false,
        segundaOpinion: false, justificacionMenor: null, prioridad: 3, resumenTriaje: 'Resumen simulado', temaSalud: null,
      };
    },
  };
}
const YO = { paraQuien: 'YO' as const };
const TRAUMA = 'Traumatología y Cirugía Ortopédica';

describe('Piloto · configuración y filtro del asistente', () => {
  const db = bdConDatos();
  const participa = (nombre: string) => estadoPiloto(db).especialidades.find((e) => e.nombre === nombre)!.participa;

  it('configuración inicial de ejemplo: Orthopedic & Trauma, Medicina Interna y Dermatología; piloto desactivado', () => {
    const e = estadoPiloto(db);
    assert.equal(e.activo, false);
    assert.deepEqual(e.centers.filter((c) => c.enPiloto).map((c) => c.nombre), ['Orthopedic & Trauma Center']);
    for (const n of [TRAUMA, 'Medicina Regenerativa y del Deporte', 'Medicina Interna', 'Dermatología y Venereología']) assert.ok(participa(n), n);
    for (const n of ['Cardiología', 'Cirugía Plástica', 'Pediatría']) assert.ok(!participa(n), n);
  });

  it('sin piloto activo, el asistente recomienda cualquier especialidad', async () => {
    const r = await responderChat(db, simulado('Cardiología'), [{ rol: 'paciente', texto: 'Tengo palpitaciones' }], YO);
    assert.equal(r.recomendacion?.especialidad, 'Cardiología');
    assert.ok(!r.fueraDePiloto);
  });

  it('con el piloto activo, lo que no participa no se recomienda: ofrece "Le llamamos" y el teléfono', async () => {
    activarPiloto(db, true, new Date());
    const r = await responderChat(db, simulado('Cardiología'), [{ rol: 'paciente', texto: 'Tengo palpitaciones' }], YO);
    assert.equal(r.recomendacion, null);
    assert.equal(r.fueraDePiloto, 'Cardiología');
    assert.match(r.mensaje, /913 548 990/);
    const en = await responderChat(db, simulado('Cardiología'), [{ rol: 'paciente', texto: 'Hello, I have palpitations' }], YO);
    assert.match(en.mensaje, /not yet booked through the app/);
  });

  it('con el piloto activo, lo que participa se recomienda solo con médicos del piloto', async () => {
    const r = await responderChat(db, simulado(TRAUMA), trasSeguimiento('Me duele la rodilla'), YO);
    assert.equal(r.recomendacion?.especialidad, TRAUMA);
    const enPiloto = profesionalesEnPiloto(db)!;
    assert.ok(r.recomendacion!.profesionales.length > 0);
    assert.ok(r.recomendacion!.profesionales.every((p) => enPiloto.has(p.id)));
  });

  it('se puede excluir una especialidad de un Center del piloto, o un médico concreto', async () => {
    db.prepare("UPDATE especialidad SET en_piloto = 0 WHERE nombre = 'Medicina Regenerativa y del Deporte'").run();
    assert.ok(!participa('Medicina Regenerativa y del Deporte'));
    const antes = await responderChat(db, simulado(TRAUMA), trasSeguimiento('Me duele la rodilla'), YO);
    const excluido = antes.recomendacion!.profesionales[0];
    db.prepare('UPDATE profesional SET en_piloto = 0 WHERE id = ?').run(excluido.id);
    const despues = await responderChat(db, simulado(TRAUMA), trasSeguimiento('Me duele la rodilla'), YO);
    assert.ok(!despues.recomendacion!.profesionales.some((p) => p.id === excluido.id));
  });

  it('las urgencias se siguen detectando igual con el piloto activo', async () => {
    const r = await responderChat(db, simulado('Cardiología'), [{ rol: 'paciente', texto: 'Me duele mucho el pecho y no puedo respirar' }], YO);
    assert.equal(r.urgencia?.nivel, 'EMERGENCIA_112');
  });
});

describe('API · piloto', () => {
  const s = levantar();
  const cardio = () => idDe(s.db, 'profesional', 'Dra. Covadonga Fernández-Golfín');
  const trauma = () => (s.db.prepare(
    `SELECT p.id FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id WHERE e.nombre = ? AND p.activo = 1 LIMIT 1`,
  ).get(TRAUMA) as { id: number }).id;

  it('ADMIN activa el piloto y lo ve reflejado en la configuración pública y en el catálogo', async () => {
    const admin = await tokenStaff(s, 'ADMIN');
    assert.equal((await llamar(s.base, 'GET', '/api/config')).datos.piloto, false);
    const e = await llamar(s.base, 'PUT', '/api/admin/piloto', { activo: true }, admin);
    assert.equal(e.datos.activo, true);
    assert.equal((await llamar(s.base, 'GET', '/api/config')).datos.piloto, true);
    const centros = (await llamar(s.base, 'GET', '/api/centros')).datos as { especialidades: { nombre: string; enPiloto: boolean }[] }[];
    const todas = centros.flatMap((c) => c.especialidades);
    assert.equal(todas.find((x) => x.nombre === 'Cardiología')!.enPiloto, false);
    assert.equal(todas.find((x) => x.nombre === TRAUMA)!.enPiloto, true);
  });

  it('con el piloto activo, pedir cita fuera del piloto devuelve 409; dentro, funciona; "Le llamamos" siempre', async () => {
    const p = await pacienteListo(s, 'piloto@ejemplo.test');
    const fuera = await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: cardio() }, p.token);
    assert.equal(fuera.estado, 409);
    assert.match(fuera.datos.error, /Hablar con una persona/);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: trauma() }, p.token)).estado, 200);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { leLlamamos: true }, p.token)).estado, 200);
  });

  it('ADMIN marca y desmarca Centers, especialidades y médicos (con "como su Center")', async () => {
    const admin = await tokenStaff(s, 'ADMIN');
    const cardiologia = (s.db.prepare("SELECT id FROM especialidad WHERE nombre = 'Cardiología'").get() as { id: number }).id;
    await llamar(s.base, 'PATCH', `/api/admin/piloto/especialidades/${cardiologia}`, { enPiloto: true }, admin);
    let estado = (await llamar(s.base, 'GET', '/api/admin/piloto', undefined, admin)).datos;
    assert.equal(estado.especialidades.find((x: any) => x.id === cardiologia).participa, true);
    const p = await pacienteListo(s, 'piloto2@ejemplo.test');
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: cardio() }, p.token)).estado, 200);
    await llamar(s.base, 'PATCH', `/api/admin/piloto/especialidades/${cardiologia}`, { enPiloto: null }, admin);
    estado = (await llamar(s.base, 'GET', '/api/admin/piloto', undefined, admin)).datos;
    assert.equal(estado.especialidades.find((x: any) => x.id === cardiologia).participa, false, 'vuelve a depender de su Center');
    const centro = estado.centers.find((c: any) => c.nombre === 'Cardiovascular Center');
    await llamar(s.base, 'PATCH', `/api/admin/piloto/centers/${centro.id}`, { enPiloto: true }, admin);
    estado = (await llamar(s.base, 'GET', '/api/admin/piloto', undefined, admin)).datos;
    assert.equal(estado.especialidades.find((x: any) => x.id === cardiologia).participa, true, 'ahora por su Center');
    await llamar(s.base, 'PATCH', `/api/admin/piloto/profesionales/${cardio()}`, { enPiloto: false }, admin);
    assert.equal((await llamar(s.base, 'POST', '/api/solicitudes', { profesionalId: cardio() }, p.token)).estado, 409);
    assert.equal((await llamar(s.base, 'PATCH', '/api/admin/piloto/centers/999999', { enPiloto: true }, admin)).estado, 404);
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/piloto/especialidades/${cardiologia}`, { enPiloto: 'si' }, admin)).estado, 400);
  });
});
