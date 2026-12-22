// Contraseñas del personal con argon2id (incluido en Node 24, sin dependencias nativas).
import { argon2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

const PARAMETROS = { parallelism: 1, tagLength: 32, memory: 19456, passes: 2 };

export function hashClave(clave: string): string {
  const nonce = randomBytes(16);
  const h = argon2Sync('argon2id', { message: clave, nonce, ...PARAMETROS });
  return `argon2id$m=${PARAMETROS.memory},t=${PARAMETROS.passes},p=${PARAMETROS.parallelism}$${nonce.toString('base64')}$${h.toString('base64')}`;
}

export function verificarClave(clave: string, guardado: string | null): boolean {
  if (!guardado) return false;
  const [alg, params, nonce, hash] = guardado.split('$');
  if (alg !== 'argon2id' || !nonce || !hash) return false;
  const m = /m=(\d+),t=(\d+),p=(\d+)/.exec(params);
  if (!m) return false;
  const esperado = Buffer.from(hash, 'base64');
  const h = argon2Sync('argon2id', {
    message: clave, nonce: Buffer.from(nonce, 'base64'), parallelism: Number(m[3]), tagLength: esperado.length, memory: Number(m[1]), passes: Number(m[2]),
  });
  return h.length === esperado.length && timingSafeEqual(h, esperado);
}

// Requisitos mínimos: 12 caracteres, con letras y números.
export function claveSegura(clave: string): boolean {
  return clave.length >= 12 && /[a-zA-Z]/.test(clave) && /\d/.test(clave);
}
