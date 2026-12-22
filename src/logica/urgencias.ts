// Detección de signos de alarma antes de cualquier conversación con la IA (MEMORIAL.md §1 y §4).
// Si hay riesgo vital, siempre 112 primero. Reconoce español e inglés.
import { contieneAlguno, normalizar } from './texto';

export type NivelUrgencia = 'EMERGENCIA_112' | 'URGENCIAS_HOSPITAL';

export interface ResultadoUrgencia {
  nivel: NivelUrgencia;
  motivo: string;
}

export interface ContextoUrgencia {
  // Edad del paciente en meses; si no se sabe, se aplican solo las reglas generales.
  edadMeses?: number;
}

interface Regla {
  motivo: string;
  nivel: NivelUrgencia;
  patrones: RegExp[];
  // Si se cumple, la regla no salta (p. ej. molestia antigua y estable).
  excepto?: (t: string) => boolean;
}

const DOLOR_PECHO = [
  /dolor[^.,]{0,25}\bpecho/,
  /me duele (mucho )?el pecho/,
  /dolor toracico/,
  /opresion (en el|de) pecho/,
  /me aprieta el pecho/,
  /chest (pain|tightness|pressure)/,
  /pain[^.,]{0,25}\bchest/,
];
const MARCAS_AGUDAS = /(de repente|muy fuerte|intens|brazo|mandibula|sudor|sudando|ahog|sudden|severe|crushing|\barm\b|jaw|sweat)/;
const MARCAS_CRONICAS = /(desde hace (meses|anos|semanas)|a veces|de vez en cuando|hace tiempo|for (months|years|weeks)|sometimes|now and then)/;

const REGLAS_GENERALES: Regla[] = [
  {
    motivo: 'Dolor en el pecho',
    nivel: 'EMERGENCIA_112',
    patrones: DOLOR_PECHO,
    // Un dolor antiguo y estable sin signos agudos no es una emergencia: lo valora Cardiología.
    excepto: (t) => MARCAS_CRONICAS.test(t) && !MARCAS_AGUDAS.test(t),
  },
  {
    motivo: 'Dificultad para respirar',
    nivel: 'EMERGENCIA_112',
    patrones: [
      /no puedo respirar/, /me ahogo/, /dificultad (para|al) respirar/, /falta de aire (muy|de repente)/,
      /can'?t breathe/, /cannot breathe/, /struggling to breathe/, /difficulty breathing/, /short(ness)? of breath/,
    ],
  },
  {
    motivo: 'Pérdida de conocimiento',
    nivel: 'EMERGENCIA_112',
    patrones: [/perdi(do)? el conocimiento/, /se ha desmayado/, /me he desmayado/, /inconsciente/, /no responde/,
      /passed out/, /fainted/, /unconscious/, /unresponsive/],
  },
  {
    motivo: 'Síntomas neurológicos repentinos',
    nivel: 'EMERGENCIA_112',
    patrones: [/boca torcida/, /no puedo mover (el|la|un|una)/, /no puedo hablar/, /hablo raro/, /habla raro/,
      /se me duerme (medio|la mitad)/, /perdida (repentina )?de (fuerza|vision)/,
      /face (is )?droop/, /slurred speech/, /can'?t move my (arm|leg)/, /sudden (weakness|numbness)/],
  },
  {
    motivo: 'Sangrado abundante',
    nivel: 'EMERGENCIA_112',
    patrones: [/sangr\w* (mucho|abundante|sin parar)/, /no para de sangrar/, /vomito sangre/, /heavy bleeding/,
      /bleeding (a lot|heavily)/, /won'?t stop bleeding/, /vomiting blood/],
  },
  {
    motivo: 'Pensamientos de hacerse daño',
    nivel: 'EMERGENCIA_112',
    patrones: [/suicid/, /quitarme la vida/, /quiero morir/, /hacerme dano/, /kill myself/, /end my life/,
      /hurt myself/, /want to die/],
  },
  {
    motivo: 'Convulsión',
    nivel: 'EMERGENCIA_112',
    patrones: [/convulsi/, /seizure/],
  },
  {
    motivo: 'Dolor muy intenso',
    nivel: 'URGENCIAS_HOSPITAL',
    patrones: [/dolor (muy fuerte|insoportable|horrible)/, /el peor dolor/, /unbearable pain/, /worst pain/, /severe pain/],
  },
];

// Reglas pediátricas (MEMORIAL.md §4).
const REGLAS_PEDIATRICAS: (Regla & { maxMeses: number })[] = [
  {
    motivo: 'Fiebre en un bebé menor de 3 meses',
    nivel: 'URGENCIAS_HOSPITAL',
    maxMeses: 3,
    patrones: [/fiebre/, /febr/, /temperatura (alta|de 3[89])/, /fever/, /temperature/],
  },
  {
    motivo: 'Dificultad respiratoria en un niño',
    nivel: 'EMERGENCIA_112',
    maxMeses: 216,
    patrones: [/le cuesta respirar/, /respira (muy )?(rapido|mal)/, /se le hunden las costillas/, /pitos/, /silbidos/,
      /labios morados/, /breathing (fast|hard)/, /struggling to breathe/, /blue lips/, /wheez/],
  },
  {
    motivo: 'Signos de deshidratación',
    nivel: 'URGENCIAS_HOSPITAL',
    maxMeses: 216,
    patrones: [/deshidrat/, /no (moja|ha mojado) (el )?panal/, /no hace pis/, /no ha hecho pis/, /llora sin lagrimas/,
      /boca (muy )?seca/, /no retiene (nada|liquidos)/, /dehydrat/, /no wet diapers?/, /no tears/, /not peed/],
  },
  {
    motivo: 'Somnolencia excesiva',
    nivel: 'URGENCIAS_HOSPITAL',
    maxMeses: 216,
    patrones: [/muy (dormido|adormilado|somnoliento)/, /no se despierta/, /cuesta (mucho )?despertarl/, /esta (muy )?decaido/,
      /letargic/, /very (sleepy|drowsy)/, /hard to wake/, /won'?t wake/, /letharg/],
  },
];

export function evaluarUrgencia(texto: string, ctx: ContextoUrgencia = {}): ResultadoUrgencia | null {
  const t = normalizar(texto);
  const coincide = (r: Regla) => contieneAlguno(t, r.patrones) && !(r.excepto?.(t) ?? false);

  // Primero lo que exige 112, luego Urgencias del hospital.
  const candidatas: Regla[] = [...REGLAS_GENERALES];
  if (ctx.edadMeses !== undefined) {
    const edad = ctx.edadMeses;
    candidatas.push(...REGLAS_PEDIATRICAS.filter((r) => edad < r.maxMeses));
  }
  const activas = candidatas.filter(coincide);
  const vital = activas.find((r) => r.nivel === 'EMERGENCIA_112');
  const elegida = vital ?? activas[0];
  return elegida ? { nivel: elegida.nivel, motivo: elegida.motivo } : null;
}
