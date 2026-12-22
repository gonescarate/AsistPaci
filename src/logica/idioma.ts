// Idioma del paciente para los mensajes que no escribe la IA (urgencias, ajustes de derivación).
// Español e inglés son prioritarios (MEMORIAL.md §10); el resto, mejor esfuerzo en español.
import { normalizar } from './texto';

export type Idioma = 'es' | 'en';

const PALABRAS_EN = /\b(i|my|me|the|is|have|has|pain|hurts?|since|doctor|appointment|please|what|how|and|with|for|hello|hi|hey|thanks|thank|you|good|morning|evening)\b/g;
const PALABRAS_ES = /\b(yo|mi|me|el|la|los|las|es|tengo|tiene|dolor|duele|desde|medico|cita|por|que|como|y|con|para|hola|buenas|buenos|gracias|dias|tardes|noches)\b/g;

export function detectarIdioma(texto: string): Idioma {
  const t = normalizar(texto);
  const en = t.match(PALABRAS_EN)?.length ?? 0;
  const es = t.match(PALABRAS_ES)?.length ?? 0;
  return en > es ? 'en' : 'es';
}
