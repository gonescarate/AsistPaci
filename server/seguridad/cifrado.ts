// Cifrado de datos sensibles (DNI, teléfonos) con AES-256-GCM y hashes con HMAC-SHA256.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const PREFIJO = 'v1:';

export class Cifrador {
  constructor(private readonly clave: Buffer, private readonly secreto: Buffer) {
    if (clave.length !== 32) throw new Error('La clave de cifrado debe tener 32 bytes');
  }

  cifrar(texto: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.clave, iv);
    const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return PREFIJO + Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64');
  }

  // Acepta valores antiguos sin cifrar (sin prefijo) y los devuelve tal cual.
  descifrar(valor: string | null | undefined): string | null {
    if (valor == null) return null;
    if (!valor.startsWith(PREFIJO)) return valor;
    const b = Buffer.from(valor.slice(PREFIJO.length), 'base64');
    const d = createDecipheriv('aes-256-gcm', this.clave, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  }

  cifrarOpcional(texto: string | null | undefined): string | null {
    return texto ? this.cifrar(texto) : null;
  }

  // Hash estable para buscar sin guardar el dato en claro (p. ej. DNI) y para códigos y tokens.
  hash(texto: string): string {
    return createHmac('sha256', this.secreto).update(texto).digest('hex');
  }

  igualHash(texto: string, hashGuardado: string): boolean {
    const a = Buffer.from(this.hash(texto), 'hex');
    const b = Buffer.from(hashGuardado, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

// DNI/NIE/pasaporte normalizado: sin espacios ni guiones y en mayúsculas.
export function normalizarDocumento(doc: string): string {
  return doc.replace(/[\s-]/g, '').toUpperCase();
}

// Valida la letra de control de un DNI o NIE español.
export function documentoValido(tipo: 'DNI' | 'NIE' | 'PASAPORTE', doc: string): boolean {
  const d = normalizarDocumento(doc);
  const letras = 'TRWAGMYFPDXBNJZSQVHLCKE';
  if (tipo === 'DNI') {
    const m = /^(\d{8})([A-Z])$/.exec(d);
    return Boolean(m && letras[Number(m[1]) % 23] === m[2]);
  }
  if (tipo === 'NIE') {
    const m = /^([XYZ])(\d{7})([A-Z])$/.exec(d);
    if (!m) return false;
    const num = Number(`${'XYZ'.indexOf(m[1])}${m[2]}`);
    return letras[num % 23] === m[3];
  }
  return /^[A-Z0-9]{5,20}$/.test(d);
}
