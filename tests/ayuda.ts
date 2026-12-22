// Utilidades comunes de los tests: base de datos en memoria, servidor de prueba y sesiones ficticias.
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before } from 'node:test';
import type { ModoReserva } from '../src/logica/reserva';
import { crearApp } from '../server/api/servidor';
import type { Servicios } from '../server/api/servicios';
import type { Asistente } from '../server/asistente/tipos';
import { configTest } from '../server/config';
import { abrirBD, migrar, type BD } from '../server/db/conexion';
import { sembrarDatosReales, sembrarFicticios } from '../server/db/seed';
import { EnviadorConsola } from '../server/email/enviador';
import { MyCareMock } from '../server/integrations/mycare/mock';
import { SinaMock } from '../server/integrations/sina/mock';

export function bdVacia(hasta?: string): BD {
  const db = abrirBD(':memory:');
  migrar(db, undefined, hasta);
  return db;
}

export function bdConDatos(): BD {
  const db = bdVacia();
  sembrarDatosReales(db);
  sembrarFicticios(db);
  return db;
}

export function columnas(db: BD, tabla: string): string[] {
  return (db.prepare(`PRAGMA table_info(${tabla})`).all() as { name: string }[]).map((c) => c.name);
}

export function tablas(db: BD): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    (t) => t.name,
  );
}

export function contar(db: BD, sql: string, ...params: (string | number)[]): number {
  return (db.prepare(sql).get(...params) as { n: number }).n;
}

export const iaSilenciosa: Asistente = {
  async proponer() {
    return {
      mensaje: 'Cuéntame un poco más, por favor.', recomendarCita: false, especialidad: null, subespecialidad: null,
      tieneInformePrevio: false, segundaOpinion: false, justificacionMenor: null, prioridad: 3, resumenTriaje: '', temaSalud: null,
    };
  },
};

export interface ServidorPrueba {
  db: BD;
  base: string;
  email: EnviadorConsola;
  mycare: MyCareMock;
  carpeta: string;
  srv: Servicios;
}

// Levanta un servidor de prueba (se arranca antes de los tests del bloque y se cierra después).
export function levantar(modo: ModoReserva = 'SOLICITUD', opciones: { asistente?: Asistente; reloj?: () => Date } = {}): ServidorPrueba {
  const db = bdConDatos();
  const mycare = new MyCareMock();
  const email = new EnviadorConsola(true);
  const carpeta = mkdtempSync(join(tmpdir(), 'mpc-subidas-'));
  const { servidor, srv } = crearApp({
    db, modoReserva: modo, asistente: opciones.asistente ?? iaSilenciosa, integraciones: { mycare, sina: new SinaMock(db, opciones.reloj) },
    carpetaSubidas: carpeta, email, config: configTest(), reloj: opciones.reloj,
  });
  const ctx = { db, mycare, carpeta, email, srv, base: '' };
  before(async () => {
    await new Promise<void>((ok) => servidor.listen(0, ok));
    ctx.base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  after(() => servidor.close());
  return ctx;
}

export async function llamar(base: string, metodo: string, ruta: string, cuerpo?: unknown, token?: string, cabeceras: Record<string, string> = {}) {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  let datos: any = texto;
  try {
    datos = JSON.parse(texto);
  } catch { /* no es JSON */ }
  return { estado: r.status, datos, cabeceras: r.headers };
}

// Entra con email y código (leído del enviador de consola). Devuelve los tokens.
export async function entrar(s: ServidorPrueba, email: string): Promise<{ acceso: string; renovacion: string }> {
  await llamar(s.base, 'POST', '/api/auth/codigo', { email });
  const codigo = s.email.ultimoCodigo(email)!;
  const { datos } = await llamar(s.base, 'POST', '/api/auth/verificar', { email, codigo });
  return datos;
}

export const PERFIL_FICTICIO = {
  nombre: 'Paciente', apellidos: 'Ficticio Prueba', fechaNacimiento: '1980-05-10', sexo: 'MUJER', telefono: '600111222', idioma: 'es',
};

// Entra, completa el perfil y acepta los consentimientos. Devuelve el token y el id del perfil titular.
export async function pacienteListo(s: ServidorPrueba, email: string, perfil: Record<string, unknown> = {}) {
  const { acceso } = await entrar(s, email);
  const { datos } = await llamar(s.base, 'PUT', '/api/cuenta/perfil', { ...PERFIL_FICTICIO, ...perfil }, acceso);
  await llamar(s.base, 'POST', '/api/cuenta/consentimientos', { tipo: 'PRIVACIDAD', aceptar: true }, acceso);
  await llamar(s.base, 'POST', '/api/cuenta/consentimientos', { tipo: 'DATOS_SALUD', aceptar: true }, acceso);
  return { token: acceso, pacienteId: datos.id as number };
}

export function idDe(db: BD, tabla: 'profesional' | 'especialidad', nombre: string): number {
  return (db.prepare(`SELECT id FROM ${tabla} WHERE nombre = ?`).get(nombre) as { id: number }).id;
}

export const CLAVE_STAFF = 'ClaveDePrueba123';

// Crea una persona del personal con contraseña y entra (contraseña + código por email). Devuelve el token.
export async function staffListo(s: ServidorPrueba, rol: 'ADMIN' | 'GESTOR' | 'MEDICO', opciones: { email?: string; profesionalId?: number } = {}) {
  const { crearPersonal } = await import('../server/servicios/personal');
  const { hashClave } = await import('../server/auth/claves');
  const email = opciones.email ?? `${rol.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}@hospital.test`;
  const id = crearPersonal(s.srv, { nombre: `${rol} de prueba`, email, rol, profesionalId: opciones.profesionalId });
  s.db.prepare('UPDATE staff_user SET password_hash = ? WHERE id = ?').run(hashClave(CLAVE_STAFF), id);
  await llamar(s.base, 'POST', '/api/staff/entrar', { email, clave: CLAVE_STAFF });
  const codigo = s.email.ultimoCodigo(email)!;
  const { datos } = await llamar(s.base, 'POST', '/api/staff/verificar', { email, codigo });
  return { token: datos.acceso as string, id, email };
}

// Un token por rol y por servidor de prueba (se crea la primera vez que se pide).
const cacheStaff = new WeakMap<ServidorPrueba, Map<string, Promise<string>>>();
export function tokenStaff(s: ServidorPrueba, rol: 'ADMIN' | 'GESTOR' | 'MEDICO', profesionalId?: number): Promise<string> {
  let m = cacheStaff.get(s);
  if (!m) cacheStaff.set(s, (m = new Map()));
  const clave = `${rol}:${profesionalId ?? ''}`;
  if (!m.has(clave)) m.set(clave, staffListo(s, rol, { profesionalId }).then((r) => r.token));
  return m.get(clave)!;
}

// Conversación en la que el asistente ya hizo las preguntas de la plantilla de la especialidad (bloque 5).
export function trasSeguimiento(texto: string): { rol: 'paciente' | 'asistente'; texto: string }[] {
  return [
    { rol: 'paciente', texto },
    { rol: 'asistente', texto: 'Para que tu médico llegue preparado, ¿me cuentas un poco más?' },
    { rol: 'paciente', texto: 'No sé decirte más' },
  ];
}
