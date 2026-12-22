// Perfiles de paciente: titular y familiares a cargo de una cuenta. DNI y teléfono se guardan cifrados.
import { rmSync } from 'node:fs';
import { z } from 'zod';
import { edadEnMeses, esMenor, parsearFechaNacimiento, responsableObligatorio } from '../../src/logica/menores';
import { ErrorHttp } from '../api/http';
import type { Servicios } from '../api/servicios';
import { documentoValido, normalizarDocumento } from '../seguridad/cifrado';

export const TELEFONO = z.string().trim().regex(/^\+?[0-9 ]{9,15}$/, 'teléfono no válido');

export const PerfilSchema = z.object({
  nombre: z.string().trim().min(2).max(80),
  apellidos: z.string().trim().max(120).optional(),
  fechaNacimiento: z.string().trim(),
  sexo: z.enum(['MUJER', 'HOMBRE', 'OTRO', 'NO_INDICA']).optional(),
  telefono: TELEFONO.optional(),
  idioma: z.enum(['es', 'en']).default('es'),
  documentoTipo: z.enum(['DNI', 'NIE', 'PASAPORTE']).optional(),
  documento: z.string().trim().max(20).optional(),
  numeroHistoria: z.string().trim().max(30).optional(),
  alergias: z.string().trim().max(1000).optional(),
  medicacion: z.string().trim().max(1000).optional(),
  tipoPago: z.enum(['PRIVADO', 'POLIZA_REEMBOLSO']).optional(),
  aseguradora: z.string().trim().max(120).optional(),
});
export type PerfilEntrada = z.infer<typeof PerfilSchema>;

export const FamiliarSchema = PerfilSchema.extend({
  relacion: z.enum(['PADRE_MADRE', 'TUTOR', 'FAMILIAR_A_CARGO']),
});

export interface Perfil {
  id: number;
  titular: boolean;
  nombre: string;
  apellidos: string | null;
  fechaNacimiento: string | null;
  edadMeses: number | null;
  sexo: string | null;
  telefono: string | null;
  idioma: string;
  documentoTipo: string | null;
  documento: string | null;
  numeroHistoria: string | null;
  alergias: string | null;
  medicacion: string | null;
  tipoPago: string | null;
  aseguradora: string | null;
  relacion: string | null;
}

interface FilaPaciente {
  id: number; es_titular: number; nombre: string; apellidos: string | null; fecha_nacimiento: string | null; sexo: string | null;
  telefono: string | null; idioma: string; documento_tipo: string | null; documento_cifrado: string | null; numero_historia: string | null;
  alergias: string | null; medicacion: string | null; tipo_pago: string | null; aseguradora: string | null; relacion_responsable: string | null;
}

function aPerfil(srv: Servicios, f: FilaPaciente, ahora: Date): Perfil {
  const fecha = f.fecha_nacimiento ? parsearFechaNacimiento(f.fecha_nacimiento, ahora) : null;
  return {
    id: f.id, titular: f.es_titular === 1, nombre: f.nombre, apellidos: f.apellidos, fechaNacimiento: f.fecha_nacimiento,
    edadMeses: fecha ? edadEnMeses(fecha, ahora) : null, sexo: f.sexo, telefono: srv.cif.descifrar(f.telefono), idioma: f.idioma,
    documentoTipo: f.documento_tipo, documento: srv.cif.descifrar(f.documento_cifrado), numeroHistoria: f.numero_historia,
    alergias: f.alergias, medicacion: f.medicacion, tipoPago: f.tipo_pago, aseguradora: f.aseguradora, relacion: f.relacion_responsable,
  };
}

const COLUMNAS = `id, es_titular, nombre, apellidos, fecha_nacimiento, sexo, telefono, idioma, documento_tipo, documento_cifrado,
  numero_historia, alergias, medicacion, tipo_pago, aseguradora, relacion_responsable`;

export function perfilesDeCuenta(srv: Servicios, cuentaId: number): Perfil[] {
  const filas = srv.db
    .prepare(`SELECT ${COLUMNAS} FROM paciente WHERE cuenta_id = ? AND anonimizado_en IS NULL ORDER BY es_titular DESC, id`)
    .all(cuentaId) as unknown as FilaPaciente[];
  const ahora = srv.ahora();
  return filas.map((f) => aPerfil(srv, f, ahora));
}

export function titularDeCuenta(srv: Servicios, cuentaId: number): Perfil | null {
  return perfilesDeCuenta(srv, cuentaId).find((p) => p.titular) ?? null;
}

// Un perfil de la cuenta, o 404 si no es suyo (no se revela si existe).
export function perfilDeCuenta(srv: Servicios, cuentaId: number, pacienteId: number): Perfil {
  const p = perfilesDeCuenta(srv, cuentaId).find((x) => x.id === pacienteId);
  if (!p) throw new ErrorHttp(404, 'Perfil no encontrado');
  return p;
}

function normalizarFecha(valor: string, ahora: Date): string {
  const f = parsearFechaNacimiento(valor, ahora);
  if (!f) throw new ErrorHttp(400, 'Fecha de nacimiento no válida');
  return f.toISOString().slice(0, 10);
}

function columnasDe(srv: Servicios, d: PerfilEntrada, ahora: Date) {
  if (d.documento && !d.documentoTipo) throw new ErrorHttp(400, 'Indica si el documento es DNI, NIE o pasaporte');
  if (d.documento && d.documentoTipo && !documentoValido(d.documentoTipo, d.documento)) {
    throw new ErrorHttp(400, `El ${d.documentoTipo} no es válido`);
  }
  const doc = d.documento ? normalizarDocumento(d.documento) : null;
  return {
    nombre: d.nombre, apellidos: d.apellidos ?? null, fecha_nacimiento: normalizarFecha(d.fechaNacimiento, ahora), sexo: d.sexo ?? null,
    telefono: srv.cif.cifrarOpcional(d.telefono), idioma: d.idioma, documento_tipo: doc ? d.documentoTipo ?? null : null,
    documento_cifrado: srv.cif.cifrarOpcional(doc), documento_hash: doc ? srv.cif.hash(`doc:${doc}`) : null,
    numero_historia: d.numeroHistoria ?? null, alergias: d.alergias ?? null, medicacion: d.medicacion ?? null,
    tipo_pago: d.tipoPago ?? null, aseguradora: d.tipoPago === 'POLIZA_REEMBOLSO' ? d.aseguradora ?? null : null,
  };
}

export function guardarTitular(srv: Servicios, cuentaId: number, d: PerfilEntrada): Perfil {
  const ahora = srv.ahora();
  if (!d.telefono) throw new ErrorHttp(400, 'Añade un teléfono para que podamos llamarte');
  const c = columnasDe(srv, d, ahora);
  const actual = titularDeCuenta(srv, cuentaId);
  const nombres = Object.keys(c);
  if (actual) {
    srv.db.prepare(`UPDATE paciente SET ${nombres.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(c), actual.id);
  } else {
    srv.db.prepare(`INSERT INTO paciente (${nombres.join(', ')}, cuenta_id, es_titular) VALUES (${nombres.map(() => '?').join(', ')}, ?, 1)`)
      .run(...Object.values(c), cuentaId);
  }
  srv.db.prepare('UPDATE cuenta SET idioma = ? WHERE id = ?').run(d.idioma, cuentaId);
  return titularDeCuenta(srv, cuentaId)!;
}

export function guardarFamiliar(srv: Servicios, cuentaId: number, d: z.infer<typeof FamiliarSchema>, id?: number): Perfil {
  const titular = titularDeCuenta(srv, cuentaId);
  if (!titular) throw new ErrorHttp(400, 'Completa primero tus datos');
  const ahora = srv.ahora();
  const c = { ...columnasDe(srv, d, ahora), relacion_responsable: d.relacion, responsable_id: titular.id };
  const fecha = parsearFechaNacimiento(c.fecha_nacimiento, ahora)!;
  if (esMenor(edadEnMeses(fecha, ahora)) && d.relacion === 'FAMILIAR_A_CARGO') {
    throw new ErrorHttp(400, 'Para un menor de 18 años, el responsable debe ser su padre, madre o tutor');
  }
  const nombres = Object.keys(c);
  if (id !== undefined) {
    const p = perfilDeCuenta(srv, cuentaId, id);
    if (p.titular) throw new ErrorHttp(400, 'Ese perfil es el tuyo');
    srv.db.prepare(`UPDATE paciente SET ${nombres.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(c), id);
    return perfilDeCuenta(srv, cuentaId, id);
  }
  const nuevo = Number(
    srv.db.prepare(`INSERT INTO paciente (${nombres.join(', ')}, cuenta_id, es_titular) VALUES (${nombres.map(() => '?').join(', ')}, ?, 0)`)
      .run(...Object.values(c), cuentaId).lastInsertRowid,
  );
  return perfilDeCuenta(srv, cuentaId, nuevo);
}

export function quitarFamiliar(srv: Servicios, cuentaId: number, id: number) {
  const p = perfilDeCuenta(srv, cuentaId, id);
  if (p.titular) throw new ErrorHttp(400, 'No puedes quitar tu propio perfil');
  // Se desvincula de la cuenta pero se conserva (puede tener solicitudes o citas que el hospital debe guardar).
  srv.db.prepare('UPDATE paciente SET cuenta_id = NULL, anonimizado_en = ? WHERE id = ?').run(srv.ahora().toISOString(), id);
}

// Paciente sin cuenta (solo "Le llamamos" sin iniciar sesión). Un menor necesita responsable.
export function crearPacienteSinCuenta(
  srv: Servicios,
  p: { nombre: string; telefono?: string; email?: string; fechaNacimiento?: string; idioma: string },
  r?: { nombre: string; telefono: string; relacion: string },
): { id: number; telefono: string } {
  let edad: number | undefined;
  let fecha: string | null = null;
  if (p.fechaNacimiento) {
    fecha = normalizarFecha(p.fechaNacimiento, srv.ahora());
    edad = edadEnMeses(parsearFechaNacimiento(fecha)!, srv.ahora());
  }
  if (responsableObligatorio(edad) && !r) {
    throw new ErrorHttp(400, 'Para un menor de 18 años hace falta el padre, la madre o el tutor como responsable');
  }
  const telefono = r?.telefono ?? p.telefono;
  if (!telefono) throw new ErrorHttp(400, 'Hace falta un teléfono de contacto');
  let responsableId: number | null = null;
  if (r) {
    responsableId = Number(srv.db.prepare('INSERT INTO paciente (nombre, telefono, idioma) VALUES (?, ?, ?)')
      .run(r.nombre, srv.cif.cifrar(r.telefono), p.idioma).lastInsertRowid);
  }
  const id = Number(srv.db.prepare(
    `INSERT INTO paciente (nombre, telefono, email, fecha_nacimiento, idioma, responsable_id, relacion_responsable) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(p.nombre, srv.cif.cifrarOpcional(p.telefono), p.email ?? null, fecha, p.idioma, responsableId, r?.relacion ?? null).lastInsertRowid);
  return { id, telefono };
}

// ---------- Consentimientos ----------

export const VERSION_CONSENTIMIENTOS = '2026-12-v1';
export type TipoConsentimiento = 'PRIVACIDAD' | 'DATOS_SALUD' | 'MEJORA_IA';

export function consentimientosActivos(srv: Servicios, cuentaId: number): TipoConsentimiento[] {
  return (srv.db.prepare('SELECT DISTINCT tipo FROM consentimiento WHERE cuenta_id = ? AND retirado_en IS NULL').all(cuentaId) as { tipo: TipoConsentimiento }[])
    .map((f) => f.tipo);
}

export function registrarConsentimiento(srv: Servicios, cuentaId: number, tipo: TipoConsentimiento, aceptar: boolean) {
  const ahora = srv.ahora().toISOString();
  if (aceptar) {
    if (!consentimientosActivos(srv, cuentaId).includes(tipo)) {
      srv.db.prepare('INSERT INTO consentimiento (cuenta_id, tipo, version, aceptado_en) VALUES (?, ?, ?, ?)')
        .run(cuentaId, tipo, VERSION_CONSENTIMIENTOS, ahora);
    }
  } else {
    srv.db.prepare('UPDATE consentimiento SET retirado_en = ? WHERE cuenta_id = ? AND tipo = ? AND retirado_en IS NULL').run(ahora, cuentaId, tipo);
  }
}

// Para enviar datos de salud hacen falta privacidad y datos de salud aceptados (ahora o antes).
export function exigirConsentimientos(srv: Servicios, cuentaId: number, aceptaAhora: boolean | undefined) {
  if (aceptaAhora) {
    registrarConsentimiento(srv, cuentaId, 'PRIVACIDAD', true);
    registrarConsentimiento(srv, cuentaId, 'DATOS_SALUD', true);
  }
  const activos = consentimientosActivos(srv, cuentaId);
  if (!activos.includes('PRIVACIDAD') || !activos.includes('DATOS_SALUD')) {
    throw new ErrorHttp(400, 'Debes aceptar la política de privacidad y el tratamiento de tus datos de salud');
  }
}

// ---------- Exportar y eliminar ----------

export function exportarCuenta(srv: Servicios, cuentaId: number) {
  const db = srv.db;
  const cuenta = db.prepare('SELECT id, email, idioma, creada_en FROM cuenta WHERE id = ?').get(cuentaId);
  const conversaciones = (db.prepare('SELECT id, creada_en, especialidad_sugerida, urgencia FROM conversacion WHERE cuenta_id = ?').all(cuentaId) as { id: number }[])
    .map((c) => ({ ...c, mensajes: db.prepare('SELECT rol, texto, creado_en FROM mensaje WHERE conversacion_id = ? ORDER BY id').all(c.id) }));
  const solicitudes = (db.prepare(
    `SELECT id, estado, preferencia_dias, preferencia_horario, modalidad, resumen_triaje, tipo_pago, aseguradora, telefono_contacto, creada_en
     FROM solicitud_cita WHERE cuenta_id = ?`,
  ).all(cuentaId) as { telefono_contacto: string }[]).map((s) => ({ ...s, telefono_contacto: srv.cif.descifrar(s.telefono_contacto) }));
  return {
    exportadoEn: srv.ahora().toISOString(),
    cuenta,
    perfiles: perfilesDeCuenta(srv, cuentaId),
    consentimientos: db.prepare('SELECT tipo, version, aceptado_en, retirado_en FROM consentimiento WHERE cuenta_id = ?').all(cuentaId),
    solicitudes,
    citas: db.prepare('SELECT * FROM cita WHERE cuenta_id = ?').all(cuentaId),
    consultas: db.prepare('SELECT id, tipo, motivo, pais, destino_viaje, fecha_viaje, estado, creada_en FROM consulta_especial WHERE cuenta_id = ?').all(cuentaId),
    conversaciones,
    documentos: db.prepare('SELECT id, nombre, mime, tamano_bytes, subido_en FROM documento WHERE cuenta_id = ?').all(cuentaId),
    notificaciones: db.prepare('SELECT tipo, titulo, creada_en, leida_en FROM notificacion WHERE cuenta_id = ?').all(cuentaId),
  };
}

// Elimina la cuenta: borra lo que no hace falta conservar y anonimiza lo que el hospital debe guardar
// (solicitudes y citas como registro asistencial). Decisión documentada en PROGRESO.md.
export function eliminarCuenta(srv: Servicios, cuentaId: number) {
  const ahora = srv.ahora().toISOString();
  const db = srv.db;
  const documentos = db.prepare('SELECT ruta FROM documento WHERE cuenta_id = ?').all(cuentaId) as { ruta: string }[];
  srv.enTransaccion(() => {
    db.prepare('DELETE FROM mensaje WHERE conversacion_id IN (SELECT id FROM conversacion WHERE cuenta_id = ?)').run(cuentaId);
    db.prepare('UPDATE conversacion SET resumen_triaje = NULL WHERE cuenta_id = ?').run(cuentaId);
    db.prepare('DELETE FROM notificacion WHERE cuenta_id = ?').run(cuentaId);
    db.prepare("UPDATE documento SET nombre = 'eliminado', ruta = '' WHERE cuenta_id = ?").run(cuentaId);
    db.prepare(
      `UPDATE paciente SET nombre = 'Paciente anonimizado', apellidos = NULL, telefono = NULL, email = NULL, documento_tipo = NULL,
         documento_cifrado = NULL, documento_hash = NULL, numero_historia = NULL, alergias = NULL, medicacion = NULL,
         aseguradora = NULL, anonimizado_en = ? WHERE cuenta_id = ?`,
    ).run(ahora, cuentaId);
    db.prepare("UPDATE solicitud_cita SET telefono_contacto = '', resumen_triaje = NULL WHERE cuenta_id = ?").run(cuentaId);
    db.prepare('UPDATE consentimiento SET retirado_en = COALESCE(retirado_en, ?) WHERE cuenta_id = ?').run(ahora, cuentaId);
    db.prepare("UPDATE sesion SET cerrada_en = ? WHERE cuenta_id = ? AND cerrada_en IS NULL").run(ahora, cuentaId);
    db.prepare("UPDATE cuenta SET email = 'eliminada-' || id || '@anonimizado.invalid', eliminada_en = ? WHERE id = ?").run(ahora, cuentaId);
  });
  for (const d of documentos) {
    if (d.ruta) rmSync(d.ruta, { force: true });
  }
}

// Lo que el paciente ya contó en una conversación: el resumen del asistente o, si aún no lo hay, sus propios mensajes.
export function resumenDeConversacion(db: Servicios['db'], conversacionId: number): string | null {
  const c = db.prepare('SELECT resumen_triaje FROM conversacion WHERE id = ?').get(conversacionId) as { resumen_triaje: string | null } | undefined;
  if (c?.resumen_triaje) return c.resumen_triaje;
  const textos = (db.prepare("SELECT texto FROM mensaje WHERE conversacion_id = ? AND rol = 'paciente' ORDER BY id").all(conversacionId) as { texto: string }[])
    .map((m) => m.texto.trim());
  return textos.length ? textos.join(' / ').slice(0, 3000) : null;
}
