// Servidor HTTP de MPC Hospital: une los módulos de rutas. Cada módulo indica a qué punto del MEMORIAL o de la TAREA responde.
import { createServer } from 'node:http';
import { validarAcceso } from '../auth/sesiones';
import { hashToken } from '../db/seed';
import { Enrutador, type Rol } from './enrutador';
import { rutasAuth } from './rutas/auth';
import { rutasChat } from './rutas/chat';
import { rutasCuenta } from './rutas/cuenta';
import { rutasDev } from './rutas/dev';
import { rutasPedidos } from './rutas/pedidos';
import { rutasPublicas } from './rutas/publicas';
import { rutasStaff } from './rutas/staff';
import { crearServicios, type Dependencias, type Servicios } from './servicios';

export type { Dependencias } from './servicios';

export function crearApp(dep: Dependencias): { servidor: ReturnType<typeof createServer>; srv: Servicios } {
  const srv = crearServicios(dep);
  const { db, cif } = srv;
  const r = new Enrutador(
    {
      paciente(token, ahora) {
        const s = validarAcceso(db, cif, token, ahora);
        if (!s || s.tipo !== 'PACIENTE' || s.cuentaId === null) return null;
        const viva = db.prepare('SELECT 1 FROM cuenta WHERE id = ? AND eliminada_en IS NULL').get(s.cuentaId);
        return viva ? { sesionId: s.id, cuentaId: s.cuentaId } : null;
      },
      staff(token) {
        // Provisional hasta el bloque 2: tokens fijos de demo.
        const u = db.prepare('SELECT id, rol FROM staff_user WHERE token_hash = ?').get(hashToken(token)) as { id: number; rol: Rol } | undefined;
        return u ? { sesionId: 0, staffId: u.id, rol: u.rol, profesionalId: null } : null;
      },
    },
    { origenes: dep.config.origenes, reloj: srv.ahora },
  );

  rutasPublicas(r, srv);
  rutasAuth(r, srv);
  rutasCuenta(r, srv);
  rutasChat(r, srv);
  rutasPedidos(r, srv);
  rutasStaff(r, srv);
  rutasDev(r, srv);

  return { servidor: createServer((req, res) => void r.manejar(req, res)), srv };
}

export function crearServidor(dep: Dependencias) {
  return crearApp(dep).servidor;
}
