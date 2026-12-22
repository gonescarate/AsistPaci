// Utilidades mínimas de HTTP: leer JSON, responder y errores con código.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ZodType } from 'zod';

export class ErrorHttp extends Error {
  constructor(readonly estado: number, mensaje: string) {
    super(mensaje);
  }
}

const LIMITE_CUERPO = 60 * 1024 * 1024;

export async function leerJson(req: IncomingMessage): Promise<unknown> {
  const trozos: Buffer[] = [];
  let total = 0;
  for await (const t of req) {
    total += (t as Buffer).length;
    if (total > LIMITE_CUERPO) throw new ErrorHttp(413, 'La petición es demasiado grande');
    trozos.push(t as Buffer);
  }
  if (total === 0) return {};
  try {
    return JSON.parse(Buffer.concat(trozos).toString('utf8'));
  } catch {
    throw new ErrorHttp(400, 'JSON no válido');
  }
}

export function validar<T>(esquema: ZodType<T>, datos: unknown): T {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const detalle = r.error.issues.map((i) => `${i.path.join('.') || 'cuerpo'}: ${i.message}`).join('; ');
    throw new ErrorHttp(400, `Datos no válidos — ${detalle}`);
  }
  return r.data;
}

export function responder(res: ServerResponse, estado: number, cuerpo: unknown): void {
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(cuerpo));
}

export function responderCors(res: ServerResponse): void {
  res.writeHead(204, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end();
}
