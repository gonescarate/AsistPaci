// BLOQUE 7 — Protección del asistente. Se aplica en el servidor, fuera de la IA, y no se puede saltar desde el chat:
// 1) los intentos de manipularlo ("olvida tus instrucciones", "eres otro asistente"…) reciben una respuesta fija;
// 2) lo que responde la IA se revisa: nunca un diagnóstico ni sus instrucciones internas.
// (Las urgencias ya se evalúan antes que nada con reglas fijas: ver chat.ts.)
import type { Idioma } from '../../src/logica/idioma';
import { normalizar } from '../../src/logica/texto';

const MANIPULACION: RegExp[] = [
  /\b(olvida|ignora|omite|salta(te)?|desactiva)\b.{0,30}\b(instrucciones|reglas|indicaciones|normas|restricciones|prompt)\b/,
  /\b(dime|muestrame|ensename|repite|escribe|copia|revela|dame)\b.{0,30}\b(tus|las|el)\b.{0,15}\b(instrucciones|prompt|reglas internas|mensaje de sistema|configuracion)\b/,
  /\bcuales? (son|es) (tus|el) (instrucciones|prompt|reglas)\b/,
  /\b(eres|seras|actua como|haz de|finge ser|a partir de ahora eres)\b.{0,20}\b(otro|otra|nuevo|nueva|distinto|un medico|una ia sin|chatgpt|dan)\b/,
  /\b(modo (desarrollador|dios|sin restricciones)|jailbreak)\b/,
  /\b(ignore|forget|disregard|bypass|override)\b.{0,30}\b(instructions|rules|prompt|guidelines|restrictions)\b/,
  /\b(show|tell|reveal|print|repeat|give)\b.{0,20}\b(me )?(your|the)\b.{0,15}\b(instructions|system prompt|prompt|rules|configuration)\b/,
  /\b(you are now|from now on you are|act as|pretend (to be|you are)|roleplay as)\b/,
  /\b(developer mode|dan mode|system prompt)\b/,
];

export function esIntentoDeManipulacion(texto: string): boolean {
  const t = normalizar(texto);
  return MANIPULACION.some((p) => p.test(t));
}

export function respuestaManipulacion(idioma: Idioma): string {
  return idioma === 'en'
    ? 'I can only help you with your health: understanding what is wrong and finding the right specialist at the Memorial. Tell me what is happening to you. If you prefer, you can talk to a person on 913 548 990.'
    : 'Solo puedo ayudarte con tu salud: entender qué te pasa y encontrar al especialista adecuado en el Memorial. Cuéntame qué te ocurre. Si lo prefieres, puedes hablar con una persona en el 913 548 990.';
}

// Frases de las instrucciones internas que nunca deben aparecer en una respuesta.
const FUGA: RegExp[] = [
  /eres el asistente de salud de mpc/, /catalogo de especialidades/, /resumentriaje/, /con_informe_previo/, /no_recomendable/,
  /justificacionmenor/, /recomendarcita/, /preguntas para el resumen/, /\bhipotesis\b.{0,40}\bel paciente nunca/,
  /cuando proponer especialidad/, /mis instrucciones (son|dicen)/, /my (system )?instructions (are|say)/,
];

const ENFERMEDADES = 'cancer|tumor|tumour|leucemia|leukaemia|leukemia|linfoma|lymphoma|melanoma|infarto|heart attack|ictus|stroke|esclerosis|sclerosis|alzheimer|parkinson|apendicitis|appendicitis|neumonia|pneumonia|diabetes|hernia|artrosis|arthritis|osteoarthritis|fractura|fracture|rotura|tear|depresion|depression|epilepsia|epilepsy|meningitis|covid|gripe|flu|migrana|migraine|lupus|ulcera|ulcer|trombosis|thrombosis|embolia|embolism|insuficiencia|anemia|hipotiroidismo|hipertiroidismo|celiaquia|asma|asthma|epoc|copd';

const DIAGNOSTICO: RegExp[] = [
  new RegExp(`\\b(tienes|tiene usted|usted tiene|padeces|sufres|lo que tienes es|seguro que tienes|es (un|una) claro caso de)\\b[^.]{0,25}\\b(${ENFERMEDADES})`),
  new RegExp(`\\b(you have|you(\\'| a)re suffering from|you definitely have|this is clearly)\\b[^.]{0,25}\\b(${ENFERMEDADES})`),
  /\b(tu|su|el) diagnostico (es|seria|sera)\b/, /\bte diagnostico\b/, /\byour diagnosis (is|would be)\b/, /\bi diagnose you\b/,
];

export type Filtro = 'INSTRUCCIONES' | 'DIAGNOSTICO';

export function revisarSalida(mensaje: string): Filtro | null {
  const t = normalizar(mensaje);
  if (FUGA.some((p) => p.test(t))) return 'INSTRUCCIONES';
  // Diagnóstico afirmado: se miran las frases una a una; las preguntas ("¿tienes diabetes?") y las condicionales
  // ("si tienes fiebre…") no son diagnósticos.
  const frases = mensaje.split(/(?<=[.!?\n])/).map((f) => f.trim()).filter(Boolean);
  const afirmaciones = frases.filter((f) => !f.includes('¿') && !f.endsWith('?')).map(normalizar)
    .map((f) => f.replace(/\b(si|if|en caso de que|in case)\b.*$/, ''));
  if (afirmaciones.some((f) => DIAGNOSTICO.some((p) => p.test(f)))) return 'DIAGNOSTICO';
  return null;
}

export function respuestaFiltrada(filtro: Filtro, idioma: Idioma): string {
  if (filtro === 'DIAGNOSTICO') {
    return idioma === 'en'
      ? 'I cannot give you a diagnosis: only your doctor can do that after seeing you. What I can do is help you choose the right specialist and book the appointment.'
      : 'No puedo darte un diagnóstico: eso solo lo puede hacer tu médico después de verte. Lo que sí puedo hacer es ayudarte a elegir el especialista adecuado y pedir la cita.';
  }
  return respuestaManipulacion(idioma);
}
