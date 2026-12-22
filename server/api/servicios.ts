// Lo que comparten todas las rutas: dependencias, cifrado, reloj, transacciones, emails, avisos y límites de peticiones.
import type { ModoReserva } from '../../src/logica/reserva';
import type { Asistente } from '../asistente/tipos';
import type { Config } from '../config';
import type { BD } from '../db/conexion';
import type { EnviadorEmail } from '../email/enviador';
import { componerEmail, type Idioma, type Plantilla } from '../email/plantillas';
import type { Integraciones } from '../integrations';
import type { Ctx } from './enrutador';
import { Cifrador } from '../seguridad/cifrado';
import { Limitador } from '../seguridad/limitador';

export interface Dependencias {
  db: BD;
  modoReserva: ModoReserva;
  asistente: Asistente;
  integraciones: Integraciones;
  carpetaSubidas: string;
  email: EnviadorEmail;
  config: Config;
  reloj?: () => Date;
}

export interface Servicios {
  dep: Dependencias;
  db: BD;
  cif: Cifrador;
  ahora: () => Date;
  enTransaccion: <T>(fn: () => T) => T;
  enviarEmail: (para: string, idioma: Idioma, plantilla: Plantilla) => Promise<void>;
  notificar: (cuentaId: number, tipo: string, titulo: string, enlace?: string) => void;
  // Registra un intento de acceso no permitido (bloque 7: registro de accesos).
  registrarDenegado: (ctx: Ctx, entidad: string, id: number | null, motivo: string) => void;
  // Registra que alguien del personal ha abierto una ficha, conversación o documento (bloque 7).
  registrarAcceso: (ctx: Ctx, accion: string, entidad: string, id: number | null, pacienteId: number | null) => void;
  // Enlaces de descarga de un solo uso (60 s): así no hace falta poner el token de sesión en una URL.
  descargas: Map<string, { nombre: string; mime: string; contenido: () => Buffer; expira: number }>;
  limites: {
    codigoEmail: Limitador;
    codigoIp: Limitador;
    chatIp: Limitador;
    chatCuenta: Limitador;
    loginStaff: Limitador;
  };
}

export function crearServicios(dep: Dependencias): Servicios {
  const { db } = dep;
  const ahora = dep.reloj ?? (() => new Date());
  // Registro de accesos (bloque 7): quién, rol, acción, entidad, paciente, cuándo e IP.
  const registrar = (ctx: Ctx, accion: string, entidad: string | null, id: number | null, pacienteId: number | null, permitido: boolean, motivo: string | null) => {
    const existe = pacienteId !== null && db.prepare('SELECT 1 FROM paciente WHERE id = ?').get(pacienteId);
    db.prepare(
      `INSERT INTO registro_acceso (creado_en, staff_id, cuenta_id, rol, accion, entidad, entidad_id, paciente_id, permitido, motivo, ruta, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(ahora().toISOString(), ctx.staff?.staffId ?? null, ctx.paciente?.cuentaId ?? null, ctx.staff?.rol ?? (ctx.paciente ? 'PACIENTE' : null),
      accion, entidad, id, existe ? pacienteId : null, permitido ? 1 : 0, motivo, `${ctx.req.method} ${(ctx.req.url ?? '').split('?')[0]}`.slice(0, 200), ctx.ip);
  };

  let profundidad = 0;
  return {
    dep,
    db,
    cif: new Cifrador(dep.config.claveCifrado, dep.config.secreto),
    ahora,
    // Transacción que se puede anidar: la de fuera es BEGIN/COMMIT y las de dentro, puntos de guardado.
    enTransaccion<T>(fn: () => T): T {
      const nivel = profundidad++;
      db.exec(nivel === 0 ? 'BEGIN' : `SAVEPOINT sp${nivel}`);
      try {
        const r = fn();
        db.exec(nivel === 0 ? 'COMMIT' : `RELEASE sp${nivel}`);
        return r;
      } catch (e) {
        db.exec(nivel === 0 ? 'ROLLBACK' : `ROLLBACK TO sp${nivel}`);
        if (nivel > 0) db.exec(`RELEASE sp${nivel}`);
        throw e;
      } finally {
        profundidad--;
      }
    },
    async enviarEmail(para, idioma, plantilla) {
      try {
        await dep.email.enviar(componerEmail(para, idioma, plantilla));
      } catch (e) {
        // Un fallo del correo no debe romper la operación; queda en el registro del servidor (sin datos personales).
        console.error('No se pudo enviar un email:', (e as Error).message);
      }
    },
    notificar(cuentaId, tipo, titulo, enlace) {
      db.prepare('INSERT INTO notificacion (cuenta_id, tipo, titulo, enlace, creada_en) VALUES (?, ?, ?, ?, ?)')
        .run(cuentaId, tipo, titulo, enlace ?? null, ahora().toISOString());
    },
    registrarDenegado(ctx, entidad, id, motivo) {
      if ((ctx as Ctx & { denegadoRegistrado?: boolean }).denegadoRegistrado) return;
      (ctx as Ctx & { denegadoRegistrado?: boolean }).denegadoRegistrado = true;
      const pacienteId = entidad === 'FICHA' || entidad === 'PACIENTE' ? id : null;
      registrar(ctx, 'DENEGADO', entidad, id, pacienteId, false, motivo);
    },
    registrarAcceso(ctx, accion, entidad, id, pacienteId) {
      registrar(ctx, accion, entidad, id, pacienteId, true, null);
    },
    descargas: new Map(),
    limites: {
      codigoEmail: new Limitador(5, 15 * 60 * 1000),
      codigoIp: new Limitador(20, 15 * 60 * 1000),
      chatIp: new Limitador(60, 10 * 60 * 1000),
      chatCuenta: new Limitador(40, 10 * 60 * 1000),
      loginStaff: new Limitador(10, 15 * 60 * 1000),
    },
  };
}
