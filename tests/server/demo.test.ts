// BLOQUE 10 — Datos de demostración: completos, ficticios, marcados como SIMULADO y sin duplicarse.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { verificarClave } from '../../server/auth/claves';
import { CLAVE_DEMO, cargarDemo, MEDICO_DEMO } from '../../server/servicios/demo';
import { calcularResultados } from '../../server/servicios/resultados';
import { contar, levantar } from '../ayuda';

describe('Demo para el hospital', () => {
  const ahora = new Date('2027-01-11T06:00:00Z'); // lunes 07:00 en Madrid
  const s = levantar('SOLICITUD', { reloj: () => ahora });

  it('crea personal de prueba, pacientes ficticios con cuenta, citas de la semana y una solicitud pendiente', async () => {
    const r = await cargarDemo(s.srv);
    assert.equal(r.creado, true);
    assert.deepEqual(r.personal.map((p) => p.rol), ['ADMIN', 'GESTOR', 'MEDICO', 'MEDICO']);
    const hash = (s.db.prepare('SELECT password_hash FROM staff_user WHERE email = ?').get(r.personal[0].email) as { password_hash: string }).password_hash;
    assert.ok(verificarClave(CLAVE_DEMO, hash));
    assert.equal(r.pacientes.length, 4);
    assert.ok(r.pacientes.every((p) => p.email.endsWith('@ejemplo.test')), 'solo emails de ejemplo');
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM paciente p JOIN cuenta c ON c.id = p.cuenta_id WHERE c.email LIKE '%.demo@ejemplo.test' AND p.ficticio = 0"), 0,
      'todos los pacientes de la demo son ficticios');
    const medico = (s.db.prepare('SELECT id FROM profesional WHERE nombre = ?').get(MEDICO_DEMO) as { id: number }).id;
    const citas = s.db.prepare('SELECT inicio, simulado FROM cita WHERE profesional_id = ?').all(medico) as { inicio: string; simulado: number }[];
    assert.equal(citas.length, 3);
    assert.ok(citas.every((c) => c.simulado === 1 && c.inicio < new Date(ahora.getTime() + 14 * 86_400_000).toISOString()));
    assert.ok(citas.some((c) => c.inicio.startsWith('2027-01-11')), 'una cita hoy para que se vea en "Hoy"');
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM solicitud_cita WHERE estado = 'PENDIENTE' AND simulado = 1"), 1);
    assert.ok(contar(s.db, "SELECT COUNT(*) AS n FROM hipotesis WHERE estado = 'PROPUESTA'") >= 3);
  });

  it('en Resultados cuenta como SIMULADO, nunca como REAL', () => {
    const r = calcularResultados(s.db, { desde: '2027-01-11', hasta: '2027-01-11', agrupacion: 'dia' });
    assert.deepEqual(r.real.totales, { conversaciones: 0, solicitudes: 0, citas: 0 });
    assert.deepEqual(r.simulado.totales, { conversaciones: 4, solicitudes: 4, citas: 3 });
  });

  it('se puede ejecutar otra vez sin duplicar nada', async () => {
    const antes = contar(s.db, 'SELECT COUNT(*) AS n FROM cita');
    const r = await cargarDemo(s.srv);
    assert.equal(r.creado, false);
    assert.equal(contar(s.db, 'SELECT COUNT(*) AS n FROM cita'), antes);
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM staff_user WHERE email LIKE '%@demo.hospital.test'"), 4);
  });
});
