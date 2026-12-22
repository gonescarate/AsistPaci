// Copias de seguridad CIFRADAS de la base de datos y de los informes subidos (BLOQUE 11).
// Uso:
//   npm run copia-seguridad -- crear [carpeta-destino]        → crea copia-AAAAMMDD-HHMM/ con todo cifrado
//   npm run copia-seguridad -- restaurar <carpeta-copia> <ruta-nueva-bd> <carpeta-nuevas-subidas>
// Cifrado AES-256-GCM con CLAVE_COPIAS (64 hex, DISTINTA de CLAVE_CIFRADO y guardada fuera del servidor).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const MAGIA = Buffer.from('MPCCOPIA1');

function clave(): Buffer {
  const hex = process.env.CLAVE_COPIAS ?? '';
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error('Falta CLAVE_COPIAS en .env (64 caracteres hexadecimales). Genera una con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  }
  return Buffer.from(hex, 'hex');
}

export function cifrar(datos: Buffer, k: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const cuerpo = Buffer.concat([c.update(datos), c.final()]);
  return Buffer.concat([MAGIA, iv, c.getAuthTag(), cuerpo]);
}

export function descifrar(archivo: Buffer, k: Buffer): Buffer {
  if (!archivo.subarray(0, MAGIA.length).equals(MAGIA)) throw new Error('No es una copia de MPC Hospital');
  const iv = archivo.subarray(MAGIA.length, MAGIA.length + 12);
  const etiqueta = archivo.subarray(MAGIA.length + 12, MAGIA.length + 28);
  const d = createDecipheriv('aes-256-gcm', k, iv);
  d.setAuthTag(etiqueta);
  return Buffer.concat([d.update(archivo.subarray(MAGIA.length + 28)), d.final()]);
}

function archivos(carpeta: string): string[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta).flatMap((n) => {
    const r = join(carpeta, n);
    return statSync(r).isDirectory() ? archivos(r) : [r];
  });
}

// Copia coherente aunque el servidor esté funcionando (VACUUM INTO), cifrada; los informes, uno a uno.
export function crearCopia(rutaBd: string, carpetaSubidas: string, destino: string, k: Buffer): string {
  const sello = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  const carpeta = join(destino, `copia-${sello}`);
  mkdirSync(carpeta, { recursive: true });
  const temporal = join(carpeta, 'bd.tmp');
  const db = new DatabaseSync(rutaBd);
  db.prepare('VACUUM INTO ?').run(temporal);
  db.close();
  writeFileSync(join(carpeta, 'bd.enc'), cifrar(readFileSync(temporal), k));
  rmSync(temporal);
  for (const a of archivos(carpetaSubidas)) {
    const dest = join(carpeta, 'subidas', `${relative(carpetaSubidas, a)}.enc`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, cifrar(readFileSync(a), k));
  }
  return carpeta;
}

export function restaurarCopia(carpeta: string, rutaBd: string, carpetaSubidas: string, k: Buffer) {
  if (existsSync(rutaBd)) throw new Error(`Ya existe ${rutaBd}: restaura en una ruta nueva para no pisar datos`);
  mkdirSync(dirname(rutaBd), { recursive: true });
  writeFileSync(rutaBd, descifrar(readFileSync(join(carpeta, 'bd.enc')), k));
  for (const a of archivos(join(carpeta, 'subidas'))) {
    const dest = join(carpetaSubidas, relative(join(carpeta, 'subidas'), a).replace(/\.enc$/, ''));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, descifrar(readFileSync(a), k));
  }
}

if (require.main === module) {
  const [orden, ...args] = process.argv.slice(2);
  try {
    if (orden === 'crear') {
      const c = crearCopia(process.env.RUTA_BD ?? 'server/datos/mpc.db', process.env.CARPETA_SUBIDAS ?? 'server/datos/subidas', args[0] ?? 'copias', clave());
      console.log(`Copia cifrada creada en ${c}. Guárdala fuera de este servidor (y la clave, en otro sitio).`);
    } else if (orden === 'restaurar' && args.length === 3) {
      restaurarCopia(args[0], args[1], args[2], clave());
      console.log(`Restaurada en ${args[1]} y ${args[2]}. Apunta RUTA_BD y CARPETA_SUBIDAS a ellas y arranca el servidor.`);
    } else {
      console.log('Uso: npm run copia-seguridad -- crear [destino] | restaurar <copia> <ruta-bd-nueva> <carpeta-subidas-nueva>');
      process.exit(1);
    }
  } catch (e) {
    console.error('Error:', (e as Error).message);
    process.exit(1);
  }
}
