// Pacientes menores y familiares (MEMORIAL.md §4).
import { contieneAlguno } from './texto';

export type ParaQuien = 'YO' | 'OTRA_PERSONA';
export type RelacionResponsable = 'PADRE_MADRE' | 'TUTOR' | 'FAMILIAR_A_CARGO';

export const PEDIATRIA = 'Pediatría';
export const TRAUMATOLOGIA = 'Traumatología y Cirugía Ortopédica';
export const TRAUMA_INFANTIL = 'Traumatología y Cirugía Ortopédica Infantil';

// Acepta "AAAA-MM-DD" o "DD/MM/AAAA". Devuelve null si la fecha no es válida o está en el futuro.
export function parsearFechaNacimiento(valor: string, hoy: Date = new Date()): Date | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim());
  const es = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(valor.trim());
  let a: number, m: number, d: number;
  if (iso) [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (es) [a, m, d] = [Number(es[3]), Number(es[2]), Number(es[1])];
  else return null;
  const fecha = new Date(Date.UTC(a, m - 1, d));
  if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null;
  if (fecha.getTime() > hoy.getTime()) return null;
  return fecha;
}

export function edadEnMeses(nacimiento: Date, hoy: Date = new Date()): number {
  let meses = (hoy.getUTCFullYear() - nacimiento.getUTCFullYear()) * 12 + (hoy.getUTCMonth() - nacimiento.getUTCMonth());
  if (hoy.getUTCDate() < nacimiento.getUTCDate()) meses -= 1;
  return Math.max(0, meses);
}

export function esMenor(edadMeses: number): boolean {
  return edadMeses < 18 * 12;
}

// Un menor siempre necesita un responsable (padre, madre o tutor) que lleve la conversación.
export function responsableObligatorio(edadMeses: number | undefined): boolean {
  return edadMeses !== undefined && esMenor(edadMeses);
}

const MUSCULOESQUELETICO = [
  /hueso/, /rodilla/, /tobillo/, /muneca/, /codo/, /hombro/, /cadera/, /pie\b/, /espalda/, /columna/, /escoliosis/,
  /fractura/, /esguince/, /cojea/, /torcid/, /caida/, /golpe/,
  /bone/, /knee/, /ankle/, /wrist/, /elbow/, /shoulder/, /\bhip\b/, /foot/, /back (pain|ache)/, /spine/, /scoliosis/, /fracture/,
  /sprain/, /limp/, /fell/,
];

// Especialidad por defecto para un menor: Traumatología Infantil si es un problema de huesos o articulaciones; si no, Pediatría.
export function especialidadPorDefectoMenor(texto: string): { especialidad: string; subespecialidad: string | null } {
  return contieneAlguno(texto, MUSCULOESQUELETICO)
    ? { especialidad: TRAUMATOLOGIA, subespecialidad: TRAUMA_INFANTIL }
    : { especialidad: PEDIATRIA, subespecialidad: null };
}

export function esEspecialidadPediatricaPorDefecto(especialidad: string): boolean {
  return especialidad === PEDIATRIA || especialidad === TRAUMATOLOGIA;
}
