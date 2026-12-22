// Servidor HTTP de MPC Hospital: une los módulos de rutas. Cada módulo indica a qué punto del MEMORIAL o de la TAREA responde.
import { createServer } from 'node:http';
import { validarAcceso } from '../auth/sesiones';
import { Enrutador, type Rol } from './enrutador';
import { rutasAgenda } from './rutas/agenda';
import { rutasAuth } from './rutas/auth';
import { rutasChat } from './rutas/chat';
import { rutasCuenta } from './rutas/cuenta';
import { rutasDev } from './rutas/dev';
import { rutasMedico } from './rutas/medico';
import { rutasPlantillas } from './rutas/plantillas';
import { rutasPiloto } from './rutas/piloto';
import { rutasRegistro } from './rutas/registro';
import { rutasResultados } from './rutas/resultados';
import { rutasPedidos } from './rutas/pedidos';
import { rutasPersonal } from './rutas/personal';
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
      staff(token, ahora) {
        const s = validarAcceso(db, cif, token, ahora);
        if (!s || s.tipo !== 'STAFF' || s.staffId === null) return null;
        const u = db.prepare('SELECT id, rol, profesional_id FROM staff_user WHERE id = ? AND activo = 1').get(s.staffId) as
          | { id: number; rol: Rol; profesional_id: number | null } | undefined;
        return u ? { sesionId: s.id, staffId: u.id, rol: u.rol, profesionalId: u.profesional_id } : null;
      },
      // Bloque 7: todo 403 queda en el registro de accesos.
      denegado(ctx, motivo) {
        srv.registrarDenegado(ctx, 'RUTA', null, motivo);
      },
    },
    { origenes: dep.config.origenes, reloj: srv.ahora },
  );

  rutasPublicas(r, srv);
  rutasAuth(r, srv);
  rutasCuenta(r, srv);
  rutasChat(r, srv);
  rutasPedidos(r, srv);
  rutasPersonal(r, srv);
  rutasStaff(r, srv);
  rutasAgenda(r, srv);
  rutasMedico(r, srv);
  rutasPlantillas(r, srv);
  rutasRegistro(r, srv);
  rutasPiloto(r, srv);
  rutasResultados(r, srv);
  rutasDev(r, srv);

  return { servidor: createServer((req, res) => void r.manejar(req, res)), srv };
}

export function crearServidor(dep: Dependencias) {
  return crearApp(dep).servidor;
}
