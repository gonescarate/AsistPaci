// Utilidades mínimas de HTTP: leer JSON, validar y errores con código.
import type { IncomingMessage } from 'node:http';
import type { ZodType } from 'zod';

export class ErrorHttp extends Error {
  constructor(readonly estado: number, mensaje: string) {
    super(mensaje);
  }
}

// Límite del cuerpo de una petición (bloque 7): 2 MB normalmente (el chat más largo cabe); las rutas con subida de informes declaran uno mayor.
export const LIMITE_CUERPO = 2 * 1024 * 1024;

export async function leerJson(req: IncomingMessage, limite = LIMITE_CUERPO): Promise<unknown> {
  const tipo = req.headers['content-type'] ?? '';
  const trozos: Buffer[] = [];
  let total = 0;
  for await (const t of req) {
    total += (t as Buffer).length;
    if (total > limite) throw new ErrorHttp(413, 'La petición es demasiado grande');
    trozos.push(t as Buffer);
  }
  if (total === 0) return {};
  if (!tipo.includes('application/json')) throw new ErrorHttp(415, 'El cuerpo debe ser JSON');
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
