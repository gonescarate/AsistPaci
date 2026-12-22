// Contrato entre el servidor y la IA. La IA propone; el servidor aplica las reglas del MEMORIAL.
import { z } from 'zod';
import type { AccesoDesdeApp } from '../../src/logica/derivacion';
import type { ParaQuien, RelacionResponsable } from '../../src/logica/menores';

export interface MensajeChat {
  rol: 'paciente' | 'asistente';
  texto: string;
}

export interface ContextoChat {
  paraQuien: ParaQuien;
  edadMeses?: number;
  relacion?: RelacionResponsable;
}

export interface EspecialidadCatalogo {
  nombre: string;
  center: string;
  acceso: AccesoDesdeApp;
  subespecialidades: string[];
  tieneProfesionales: boolean;
  // Preguntas de la plantilla de resumen de la especialidad (bloque 5), si la tiene.
  preguntasResumen?: string[];
}

export const PropuestaSchema = z.object({
  mensaje: z.string().describe('Respuesta al paciente, en su idioma.'),
  recomendarCita: z.boolean().describe('true solo cuando ya entiendes el caso y propones una especialidad.'),
  especialidad: z.string().nullable().describe('Nombre exacto de una especialidad del catálogo, o null.'),
  subespecialidad: z.string().nullable(),
  tieneInformePrevio: z.boolean().describe('El paciente ya tiene un diagnóstico, informe o indicación de cirugía.'),
  segundaOpinion: z.boolean(),
  justificacionMenor: z
    .string()
    .nullable()
    .describe('Solo para menores: por qué necesita una especialidad distinta de Pediatría o Traumatología Infantil.'),
  prioridad: z.number().int().min(1).max(4).describe('1 preferente, 2 pronto, 3 normal, 4 sin prisa.'),
  resumenTriaje: z.string().describe('Resumen clínico breve en español para el Gestor Personal de Salud.'),
  temaSalud: z.string().nullable().describe('Enfermedad, prueba o tratamiento por el que pregunta, si lo hay.'),
  hipotesis: z.array(z.string()).max(5).optional()
    .describe('Hipótesis a valorar por el médico (no confirmadas). NUNCA se muestran al paciente.'),
});

// origen: quién respondió (Claude o el asistente básico de respaldo).
export type PropuestaAsistente = z.infer<typeof PropuestaSchema> & { origen?: 'ia' | 'basico' };

export interface Asistente {
  proponer(mensajes: MensajeChat[], contexto: ContextoChat, catalogo: EspecialidadCatalogo[]): Promise<PropuestaAsistente>;
}
