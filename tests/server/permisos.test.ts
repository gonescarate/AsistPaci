// Permisos por rol en TODOS los endpoints del personal (bloques 2, 3, 4, 7, 8 y 9).
// Sin sesión → 401; con un rol sin permiso → 403; con el rol correcto → nunca 401/403.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { idDe, levantar, llamar, tokenStaff } from '../ayuda';

type Rol = 'ADMIN' | 'GESTOR' | 'MEDICO';

export const MATRIZ: { metodo: string; ruta: string; roles: Rol[]; cuerpo?: unknown }[] = [
  { metodo: 'GET', ruta: '/api/staff/yo', roles: ['ADMIN', 'GESTOR', 'MEDICO'] },
  { metodo: 'GET', ruta: '/api/gestor/solicitudes', roles: ['GESTOR', 'ADMIN'] },
  { metodo: 'PATCH', ruta: '/api/gestor/solicitudes/999999', roles: ['GESTOR', 'ADMIN'], cuerpo: { estado: 'CONTACTADO' } },
  { metodo: 'GET', ruta: '/api/admin/pendientes', roles: ['ADMIN'] },
  { metodo: 'PATCH', ruta: '/api/admin/profesionales/999999', roles: ['ADMIN'], cuerpo: { confirmar: false } },
  { metodo: 'PATCH', ruta: '/api/admin/especialidades/999999', roles: ['ADMIN'], cuerpo: { activa: true } },
  { metodo: 'PATCH', ruta: '/api/admin/temas/inexistente', roles: ['ADMIN'], cuerpo: { estado: 'RESUELTO' } },
  { metodo: 'GET', ruta: '/api/admin/personal', roles: ['ADMIN'] },
  { metodo: 'POST', ruta: '/api/admin/personal', roles: ['ADMIN'], cuerpo: { nombre: 'X', email: 'no-es-email', rol: 'GESTOR' } },
  { metodo: 'POST', ruta: '/api/admin/personal/999999/invitar', roles: ['ADMIN'] },
  { metodo: 'PATCH', ruta: '/api/admin/personal/999999', roles: ['ADMIN'], cuerpo: { activo: true } },
];

describe('Permisos por rol en los endpoints del personal', () => {
  const s = levantar();

  it('sin sesión → 401 en todos', async () => {
    for (const e of MATRIZ) {
      assert.equal((await llamar(s.base, e.metodo, e.ruta, e.cuerpo)).estado, 401, `${e.metodo} ${e.ruta}`);
    }
  });

  for (const rol of ['ADMIN', 'GESTOR', 'MEDICO'] as Rol[]) {
    it(`rol ${rol}: 403 donde no tiene permiso y acceso donde sí`, async () => {
      const token = await tokenStaff(s, rol, rol === 'MEDICO' ? idDe(s.db, 'profesional', 'Dr. Javier Casas Limón') : undefined);
      for (const e of MATRIZ) {
        const { estado } = await llamar(s.base, e.metodo, e.ruta, e.cuerpo, token);
        if (e.roles.includes(rol)) assert.ok(estado !== 401 && estado !== 403, `${rol} debería poder: ${e.metodo} ${e.ruta} (${estado})`);
        else assert.equal(estado, 403, `${rol} no debería poder: ${e.metodo} ${e.ruta}`);
      }
    });
  }
});
