// BLOQUE 5 — Plantillas de resumen pre-consulta por especialidad.
// El asistente (Claude o el básico) hace las preguntas de la plantilla que falten antes de proponer la cita,
// y el resumen para el médico sale con el formato de la plantilla.
import { z } from 'zod';
import type { Idioma } from '../../src/logica/idioma';
import { normalizar } from '../../src/logica/texto';
import type { MensajeChat } from '../asistente/tipos';
import type { BD } from '../db/conexion';

export const PreguntaSchema = z.object({
  clave: z.string().trim().regex(/^[a-z0-9_]{2,30}$/),
  es: z.string().trim().min(5).max(300),
  en: z.string().trim().min(5).max(300),
  patrones: z.array(z.string().trim().min(2).max(60)).max(40).default([]),
});
export type Pregunta = z.infer<typeof PreguntaSchema>;

export interface Plantilla {
  id: number;
  especialidadId: number;
  especialidad: string;
  preguntas: Pregunta[];
  validada: boolean;
  validadaPor: string | null;
  actualizadaEn: string;
}

export const AVISO_VALIDACION = 'pendiente de validación médica';
// Frase con la que el asistente abre las preguntas de la plantilla (sirve para saber que ya se hicieron).
const MARCA = { es: 'Para que tu médico llegue preparado', en: 'So that your doctor is well prepared' };

export function cargarPlantillas(db: BD): Plantilla[] {
  const filas = db.prepare(
    `SELECT p.id, p.especialidad_id, e.nombre, p.preguntas, p.validada, p.validada_por, p.actualizada_en
     FROM plantilla_resumen p JOIN especialidad e ON e.id = p.especialidad_id ORDER BY e.nombre`,
  ).all() as { id: number; especialidad_id: number; nombre: string; preguntas: string; validada: number; validada_por: string | null; actualizada_en: string }[];
  return filas.map((f) => ({
    id: f.id, especialidadId: f.especialidad_id, especialidad: f.nombre, preguntas: JSON.parse(f.preguntas) as Pregunta[],
    validada: f.validada === 1, validadaPor: f.validada_por, actualizadaEn: f.actualizada_en,
  }));
}

export function plantillaDe(db: BD, especialidad: string): Plantilla | null {
  return cargarPlantillas(db).find((p) => p.especialidad === especialidad) ?? null;
}

function patron(p: string): RegExp | null {
  try {
    return new RegExp(`\\b${p}`);
  } catch {
    return null;
  }
}

// Frases del paciente (sin tildes ni mayúsculas) para buscar respuestas.
function frases(mensajes: MensajeChat[]): { original: string; normal: string }[] {
  return mensajes.filter((m) => m.rol === 'paciente')
    .flatMap((m) => m.texto.split(/[.;!?\n]+/))
    .map((f) => f.trim()).filter(Boolean)
    .map((original) => ({ original, normal: normalizar(original) }));
}

export function respuestaA(pregunta: Pregunta, mensajes: MensajeChat[]): string | null {
  const regex = pregunta.patrones.map(patron).filter((r): r is RegExp => r !== null);
  return frases(mensajes).find((f) => regex.some((r) => r.test(f.normal)))?.original ?? null;
}

export function preguntasPendientes(plantilla: Plantilla, mensajes: MensajeChat[]): Pregunta[] {
  return plantilla.preguntas.filter((p) => !respuestaA(p, mensajes));
}

export function yaPreguntado(mensajes: MensajeChat[]): boolean {
  return mensajes.some((m) => m.rol === 'asistente' && (m.texto.includes(MARCA.es) || m.texto.includes(MARCA.en)));
}

export function mensajeSeguimiento(pendientes: Pregunta[], idioma: Idioma): string {
  const lista = pendientes.map((p, i) => `${i + 1}. ${idioma === 'en' ? p.en : p.es}`).join('\n');
  return idioma === 'en'
    ? `${MARCA.en}, could you tell me a little more?\n${lista}\nAnswer whatever you can, in your own words.`
    : `${MARCA.es}, ¿me cuentas un poco más?\n${lista}\nResponde lo que sepas, con tus palabras.`;
}

// Resumen con el formato de la plantilla: una línea por pregunta, con lo que dijo el paciente o "No consta".
export function resumenConPlantilla(plantilla: Plantilla, mensajes: MensajeChat[], resumenAsistente: string): string {
  const delPaciente = mensajes.filter((m) => m.rol === 'paciente').map((m) => m.texto.trim());
  const lineas = [
    `Motivo: ${delPaciente[0] ?? '—'}`,
    ...plantilla.preguntas.map((p) => `- ${p.es.replace(/\s*\(.*\)\s*$/, '')}: ${respuestaA(p, mensajes) ?? 'No consta'}`),
  ];
  const base = resumenAsistente.trim();
  if (base && !base.startsWith(delPaciente.join(' / ').slice(0, 40))) lineas.push(`Resumen del asistente: ${base}`);
  lineas.push(`(Plantilla de ${plantilla.especialidad}${plantilla.validada ? '' : `, ${AVISO_VALIDACION}`})`);
  return lineas.join('\n');
}
