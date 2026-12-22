// BLOQUE 2 — Cuentas del personal y roles.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { claveSegura, hashClave, verificarClave } from '../../server/auth/claves';
import { INACTIVIDAD_STAFF_MS } from '../../server/auth/sesiones';
import { crearInvitacion, crearPersonal } from '../../server/servicios/personal';
import { CLAVE_STAFF, contar, entrar, idDe, levantar, llamar, staffListo } from '../ayuda';

describe('Contraseñas con argon2id', () => {
  it('se verifican y no se guardan en claro', () => {
    const h = hashClave('UnaClaveLarga2027');
    assert.match(h, /^argon2id\$m=19456,t=2,p=1\$/);
    assert.ok(!h.includes('UnaClaveLarga2027'));
    assert.ok(verificarClave('UnaClaveLarga2027', h));
    assert.ok(!verificarClave('OtraClave2027xx', h));
    assert.ok(!verificarClave('x', null));
  });

  it('exige 12 caracteres con letras y números', () => {
    assert.ok(claveSegura('abcdefghij12'));
    assert.ok(!claveSegura('corta12'));
    assert.ok(!claveSegura('sololetrasmuylargas'));
  });
});

describe('API · entrar como personal (contraseña + código por email)', () => {
  const s = levantar();

  it('flujo completo y "quién soy"', async () => {
    const { token, email } = await staffListo(s, 'GESTOR');
    const yo = await llamar(s.base, 'GET', '/api/staff/yo', undefined, token);
    assert.equal(yo.datos.email, email);
    assert.equal(yo.datos.rol, 'GESTOR');
  });

  it('contraseña incorrecta o email desconocido → mismo error; sin código no hay sesión', async () => {
    const { email } = await staffListo(s, 'GESTOR');
    const mala = await llamar(s.base, 'POST', '/api/staff/entrar', { email, clave: 'Incorrecta12345' });
    const desconocido = await llamar(s.base, 'POST', '/api/staff/entrar', { email: 'nadie@hospital.test', clave: CLAVE_STAFF });
    assert.equal(mala.estado, 401);
    assert.equal(desconocido.estado, 401);
    assert.equal(mala.datos.error, desconocido.datos.error);
    const r = await llamar(s.base, 'POST', '/api/staff/entrar', { email, clave: CLAVE_STAFF });
    assert.deepEqual(r.datos, { codigoEnviado: true });
    assert.equal((await llamar(s.base, 'POST', '/api/staff/verificar', { email, codigo: '000000' })).estado, 401);
  });

  it('un código de paciente no sirve para el personal, ni un token de paciente en rutas del personal', async () => {
    const { email } = await staffListo(s, 'GESTOR');
    await llamar(s.base, 'POST', '/api/auth/codigo', { email });
    const codigoPaciente = s.email.ultimoCodigo(email)!;
    assert.equal((await llamar(s.base, 'POST', '/api/staff/verificar', { email, codigo: codigoPaciente })).estado, 401);
    const paciente = await entrar(s, 'paciente-intruso@ejemplo.test');
    assert.equal((await llamar(s.base, 'GET', '/api/gestor/solicitudes', undefined, paciente.acceso)).estado, 401);
  });

  it('personal desactivado no puede entrar y sus sesiones se cierran', async () => {
    const admin = await staffListo(s, 'ADMIN');
    const gestor = await staffListo(s, 'GESTOR');
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/personal/${gestor.id}`, { activo: false }, admin.token)).estado, 200);
    assert.equal((await llamar(s.base, 'GET', '/api/staff/yo', undefined, gestor.token)).estado, 401);
    assert.equal((await llamar(s.base, 'POST', '/api/staff/entrar', { email: gestor.email, clave: CLAVE_STAFF })).estado, 401);
    assert.equal((await llamar(s.base, 'PATCH', `/api/admin/personal/${admin.id}`, { activo: false }, admin.token)).estado, 400, 'no puede desactivarse a sí mismo');
  });

  it('cerrar sesión', async () => {
    const { token } = await staffListo(s, 'ADMIN');
    assert.equal((await llamar(s.base, 'POST', '/api/staff/salir', {}, token)).estado, 200);
    assert.equal((await llamar(s.base, 'GET', '/api/staff/yo', undefined, token)).estado, 401);
  });
});

describe('API · la sesión del personal caduca tras 30 minutos sin actividad', () => {
  let ahora = new Date('2027-03-01T09:00:00Z');
  const s = levantar('SOLICITUD', { reloj: () => ahora });

  it('con actividad sigue viva; tras 30 min quieta, caduca', async () => {
    const { token } = await staffListo(s, 'GESTOR');
    ahora = new Date(ahora.getTime() + 20 * 60 * 1000);
    assert.equal((await llamar(s.base, 'GET', '/api/staff/yo', undefined, token)).estado, 200);
    ahora = new Date(ahora.getTime() + 20 * 60 * 1000);
    assert.equal((await llamar(s.base, 'GET', '/api/staff/yo', undefined, token)).estado, 200, 'la actividad renueva el plazo');
    ahora = new Date(ahora.getTime() + INACTIVIDAD_STAFF_MS + 1000);
    assert.equal((await llamar(s.base, 'GET', '/api/staff/yo', undefined, token)).estado, 401);
  });
});

describe('API · el ADMIN da de alta al personal con invitación', () => {
  const s = levantar();

  it('alta de un médico enlazado a su ficha, invitación por email y creación de contraseña', async () => {
    const admin = await staffListo(s, 'ADMIN');
    const prof = idDe(s.db, 'profesional', 'Dr. Carlos Alberto Encinas Ullán');
    assert.equal((await llamar(s.base, 'POST', '/api/admin/personal', { nombre: 'Sin ficha', email: 'sinficha@hospital.test', rol: 'MEDICO' }, admin.token)).estado, 400);
    const alta = await llamar(s.base, 'POST', '/api/admin/personal', { nombre: 'Dr. Encinas', email: 'encinas@hospital.test', rol: 'MEDICO', profesionalId: prof }, admin.token);
    assert.equal(alta.estado, 200);
    assert.match(s.email.enviados.at(-1)!.texto, /staff\/invitacion\?token=/);
    assert.equal((await llamar(s.base, 'POST', '/api/admin/personal', { nombre: 'Otro', email: 'otro@hospital.test', rol: 'MEDICO', profesionalId: prof }, admin.token)).estado, 409);
    const token = new URL(alta.datos.enlace).searchParams.get('token')!;
    assert.equal((await llamar(s.base, 'POST', '/api/staff/invitacion', { token, clave: 'corta' })).estado, 400);
    assert.equal((await llamar(s.base, 'POST', '/api/staff/invitacion', { token, clave: 'ContraseñaSegura2027' })).estado, 200);
    assert.equal((await llamar(s.base, 'POST', '/api/staff/invitacion', { token, clave: 'ContraseñaSegura2027' })).estado, 410, 'la invitación solo se usa una vez');
    assert.equal((await llamar(s.base, 'POST', '/api/staff/entrar', { email: 'encinas@hospital.test', clave: 'ContraseñaSegura2027' })).estado, 200);
    const lista = await llamar(s.base, 'GET', '/api/admin/personal', undefined, admin.token);
    const medico = lista.datos.find((p: any) => p.email === 'encinas@hospital.test');
    assert.equal(medico.profesional, 'Dr. Carlos Alberto Encinas Ullán');
    assert.equal(medico.conClave, true);
  });

  it('una invitación caducada no sirve', async () => {
    const id = crearPersonal(s.srv, { nombre: 'Caducada', email: 'caducada@hospital.test', rol: 'GESTOR' });
    const enlace = crearInvitacion(s.srv, id);
    s.db.prepare("UPDATE invitacion_staff SET expira_en = '2000-01-01T00:00:00.000Z' WHERE staff_id = ?").run(id);
    const token = new URL(enlace).searchParams.get('token')!;
    assert.equal((await llamar(s.base, 'POST', '/api/staff/invitacion', { token, clave: 'ContraseñaSegura2027' })).estado, 410);
  });

  it('las migraciones dejan desactivados los usuarios de demo antiguos', () => {
    assert.equal(contar(s.db, "SELECT COUNT(*) AS n FROM staff_user WHERE email LIKE '%@desactivado.invalid' AND activo = 1"), 0);
  });
});
