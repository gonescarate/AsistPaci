// Configuración del servidor a partir del .env. En desarrollo y tests hay valores por defecto;
// en producción las claves son obligatorias.
import { createHash } from 'node:crypto';

export type Entorno = 'desarrollo' | 'test' | 'produccion';

export interface Config {
  entorno: Entorno;
  // Clave AES-256 (32 bytes) para cifrar DNI y teléfonos.
  claveCifrado: Buffer;
  // Secreto para los hashes de códigos, tokens y DNI (HMAC).
  secreto: Buffer;
  // Orígenes desde los que la app web puede llamar a la API (CORS).
  origenes: string[];
  // Dirección de la app, para los enlaces de los emails.
  urlApp: string;
}

function clave(valor: string | undefined, nombre: string, entorno: Entorno): Buffer {
  if (valor && /^[0-9a-fA-F]{64}$/.test(valor.trim())) return Buffer.from(valor.trim(), 'hex');
  if (entorno === 'produccion') {
    throw new Error(`Falta ${nombre} en .env (64 caracteres hexadecimales). Genera una con: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`);
  }
  // Solo desarrollo y tests: clave derivada fija, NUNCA para datos reales.
  return createHash('sha256').update(`mpc-desarrollo-${nombre}`).digest();
}

export function leerConfig(env: Record<string, string | undefined> = process.env): Config {
  const entorno: Entorno = env.ENTORNO === 'produccion' ? 'produccion' : env.ENTORNO === 'test' ? 'test' : 'desarrollo';
  return {
    entorno,
    claveCifrado: clave(env.CLAVE_CIFRADO, 'CLAVE_CIFRADO', entorno),
    secreto: clave(env.SECRETO_HASH, 'SECRETO_HASH', entorno),
    origenes: (env.ORIGENES_PERMITIDOS ?? 'http://localhost:8081,http://127.0.0.1:8081')
      .split(',').map((o) => o.trim()).filter(Boolean),
    urlApp: env.URL_APP ?? 'http://localhost:8081',
  };
}

export function configTest(): Config {
  return leerConfig({ ENTORNO: 'test' });
}
