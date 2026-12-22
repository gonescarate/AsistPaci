// Enrutador del servidor: cada ruta declara quién puede usarla (público, paciente con sesión o roles del personal).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ErrorHttp, leerJson } from './http';

export type Rol = 'ADMIN' | 'GESTOR' | 'MEDICO';
export type Acceso = 'publico' | 'paciente' | 'pacienteOpcional' | Rol[];

export interface SesionPaciente { sesionId: number; cuentaId: number }
export interface SesionStaff { sesionId: number; staffId: number; rol: Rol; profesionalId: number | null }

export interface Ctx {
  req: IncomingMessage;
  params: string[];
  query: URLSearchParams;
  ip: string;
  ahora: Date;
  cuerpo: () => Promise<unknown>;
  cookies: Record<string, string>;
  ponerCookie: (cookie: string) => void;
  paciente: SesionPaciente | null;
  staff: SesionStaff | null;
}

// Respuesta que no es JSON (descargas, CSV…).
export class Respuesta {
  constructor(readonly estado: number, readonly cuerpo: Buffer | string, readonly cabeceras: Record<string, string>) {}
}

export type Manejador = (ctx: Ctx) => unknown | Promise<unknown>;

export interface Resolutores {
  paciente(token: string, ahora: Date): SesionPaciente | null;
  staff(token: string, ahora: Date): SesionStaff | null;
  // Se llama con cada acceso denegado (403) para el registro de accesos (bloque 7). No registra dos veces el mismo.
  denegado?(ctx: Ctx, motivo: string): void;
}

interface Ruta { metodo: string; patron: RegExp; acceso: Acceso; fn: Manejador; limiteCuerpo?: number }

const CABECERAS_SEGURIDAD: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-site',
};

function leerCookies(cabecera: string | undefined): Record<string, string> {
  const r: Record<string, string> = {};
  for (const parte of (cabecera ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0) r[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return r;
}

export class Enrutador {
  private readonly rutas: Ruta[] = [];

  constructor(private readonly resolutores: Resolutores, private readonly opciones: { origenes: string[]; reloj: () => Date }) {}

  ruta(metodo: string, patron: string, acceso: Acceso, fn: Manejador, opciones: { limiteCuerpo?: number } = {}) {
    this.rutas.push({ metodo, patron: new RegExp(`^${patron.replace(/:\w+/g, '([\\w-]+)')}$`), acceso, fn, limiteCuerpo: opciones.limiteCuerpo });
  }

  private cabecerasCors(req: IncomingMessage): Record<string, string> {
    const origen = req.headers.origin;
    if (!origen || !this.opciones.origenes.includes(origen)) return {};
    return {
      'Access-Control-Allow-Origin': origen,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Cliente',
      Vary: 'Origin',
    };
  }

  async manejar(req: IncomingMessage, res: ServerResponse) {
    const cookiesNuevas: string[] = [];
    const base = { ...CABECERAS_SEGURIDAD, ...this.cabecerasCors(req) };
    const enviar = (estado: number, cuerpo: unknown) => {
      if (cuerpo instanceof Respuesta) {
        res.writeHead(cuerpo.estado, { ...base, ...cuerpo.cabeceras, ...(cookiesNuevas.length ? { 'Set-Cookie': cookiesNuevas } : {}) });
        return res.end(cuerpo.cuerpo);
      }
      res.writeHead(estado, { ...base, 'Content-Type': 'application/json; charset=utf-8', ...(cookiesNuevas.length ? { 'Set-Cookie': cookiesNuevas } : {}) });
      res.end(JSON.stringify(cuerpo));
    };

    let ctxActual: Ctx | null = null;
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, base);
        return res.end();
      }
      const url = new URL(req.url ?? '/', 'http://servidor');
      const ahora = this.opciones.reloj();
      for (const r of this.rutas) {
        const m = r.metodo === req.method ? r.patron.exec(url.pathname) : null;
        if (!m) continue;
        const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null;
        const ctx: Ctx = {
          req, params: m.slice(1), query: url.searchParams, ip: req.socket.remoteAddress ?? 'desconocida', ahora,
          cuerpo: () => leerJson(req, r.limiteCuerpo), cookies: leerCookies(req.headers.cookie), ponerCookie: (c) => cookiesNuevas.push(c),
          paciente: null, staff: null,
        };
        ctxActual = ctx;
        if (r.acceso === 'paciente' || r.acceso === 'pacienteOpcional') {
          ctx.paciente = token ? this.resolutores.paciente(token, ahora) : null;
          if (r.acceso === 'paciente' && !ctx.paciente) throw new ErrorHttp(401, 'Inicia sesión para continuar');
        } else if (Array.isArray(r.acceso)) {
          ctx.staff = token ? this.resolutores.staff(token, ahora) : null;
          if (!ctx.staff) throw new ErrorHttp(401, 'Inicia sesión como personal del hospital');
          if (!r.acceso.includes(ctx.staff.rol)) {
            this.resolutores.denegado?.(ctx, `Rol ${ctx.staff.rol} sin permiso para ${req.method} ${url.pathname}`);
            throw new ErrorHttp(403, 'No tienes permiso para esta sección');
          }
        }
        return enviar(200, await r.fn(ctx));
      }
      enviar(404, { error: 'Ruta no encontrada' });
    } catch (e) {
      if (e instanceof ErrorHttp) {
        if (e.estado === 403 && ctxActual) this.resolutores.denegado?.(ctxActual, e.message);
        return enviar(e.estado, { error: e.message });
      }
      // Sin volcar el objeto entero: solo el tipo y el mensaje del error.
      console.error('Error interno:', (e as Error).name, (e as Error).message);
      enviar(500, { error: 'Error interno del servidor' });
    }
  }
}
