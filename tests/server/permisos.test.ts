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
  // Bloque 3 — agenda (con un profesional inexistente: el rol pasa el filtro y la respuesta es 404).
  { metodo: 'GET', ruta: '/api/agenda/999999/horario', roles: ['ADMIN', 'GESTOR', 'MEDICO'] },
  { metodo: 'PUT', ruta: '/api/agenda/999999/horario', roles: ['ADMIN', 'GESTOR', 'MEDICO'], cuerpo: { franjas: [] } },
  { metodo: 'GET', ruta: '/api/agenda/999999/ausencias', roles: ['ADMIN', 'GESTOR', 'MEDICO'] },
  { metodo: 'GET', ruta: '/api/agenda/999999/calendario', roles: ['ADMIN', 'GESTOR', 'MEDICO'] },
  { metodo: 'DELETE', ruta: '/api/agenda/ausencias/999999', roles: ['ADMIN', 'GESTOR', 'MEDICO'] },
  { metodo: 'POST', ruta: '/api/gestor/solicitudes/999999/confirmar', roles: ['GESTOR', 'ADMIN'], cuerpo: { inicio: '2027-01-11T08:00:00Z' } },
  { metodo: 'POST', ruta: '/api/gestor/citas/999999/cancelar', roles: ['GESTOR', 'ADMIN'] },
  { metodo: 'POST', ruta: '/api/gestor/citas/999999/cambiar', roles: ['GESTOR', 'ADMIN'], cuerpo: { inicio: '2027-01-11T08:00:00Z' } },
  { metodo: 'PATCH', ruta: '/api/gestor/citas/999999', roles: ['GESTOR', 'ADMIN'], cuerpo: { enlaceVideo: null } },
  { metodo: 'POST', ruta: '/api/medico/citas/999999/cancelar', roles: ['MEDICO'] },
  { metodo: 'POST', ruta: '/api/medico/citas/999999/cambiar', roles: ['MEDICO'], cuerpo: { inicio: '2027-01-11T08:00:00Z' } },
  // Bloque 4 — app del médico.
  { metodo: 'GET', ruta: '/api/medico/hoy', roles: ['MEDICO'] },
  { metodo: 'GET', ruta: '/api/medico/pacientes', roles: ['MEDICO'] },
  { metodo: 'GET', ruta: '/api/medico/pacientes/999999', roles: ['MEDICO'] },
  { metodo: 'POST', ruta: '/api/medico/pacientes/999999/notas', roles: ['MEDICO'], cuerpo: { texto: 'Nota' } },
  { metodo: 'POST', ruta: '/api/medico/pacientes/999999/hipotesis', roles: ['MEDICO'], cuerpo: { texto: 'Hipótesis' } },
  { metodo: 'PATCH', ruta: '/api/medico/hipotesis/999999', roles: ['MEDICO'], cuerpo: { accion: 'APROBAR' } },
  { metodo: 'POST', ruta: '/api/medico/hipotesis/999999/enviar', roles: ['MEDICO'] },
  { metodo: 'PUT', ruta: '/api/medico/citas/999999/derivacion', roles: ['MEDICO'], cuerpo: { correcta: true } },
  { metodo: 'POST', ruta: '/api/medico/documentos/999999/enlace', roles: ['MEDICO'] },
  // Bloque 5 — plantillas de resumen.
  { metodo: 'GET', ruta: '/api/admin/plantillas', roles: ['ADMIN'] },
  { metodo: 'PUT', ruta: '/api/admin/plantillas/999999', roles: ['ADMIN'], cuerpo: { validada: false } },
  // Bloque 7 — registro de accesos.
  { metodo: 'GET', ruta: '/api/admin/registro', roles: ['ADMIN'] },
  // Bloque 8 — piloto.
  { metodo: 'GET', ruta: '/api/admin/piloto', roles: ['ADMIN'] },
  { metodo: 'PATCH', ruta: '/api/admin/piloto/centers/999999', roles: ['ADMIN'], cuerpo: { enPiloto: true } },
  { metodo: 'PATCH', ruta: '/api/admin/piloto/especialidades/999999', roles: ['ADMIN'], cuerpo: { enPiloto: null } },
  { metodo: 'PATCH', ruta: '/api/admin/piloto/profesionales/999999', roles: ['ADMIN'], cuerpo: { enPiloto: false } },
  // Bloque 9 — resultados.
  { metodo: 'GET', ruta: '/api/admin/resultados', roles: ['ADMIN'] },
  { metodo: 'GET', ruta: '/api/admin/resultados.csv', roles: ['ADMIN'] },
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
