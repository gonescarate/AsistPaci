// Asistente básico sin IA: responde con sentido aunque no haya clave de Claude o la API falle.
// Saluda, pregunta lo necesario y orienta a la especialidad por palabras clave. Español e inglés.
import { detectarIdioma, type Idioma } from '../../src/logica/idioma';
import { contieneAlguno, normalizar } from '../../src/logica/texto';
import type { Asistente, ContextoChat, EspecialidadCatalogo, MensajeChat, PropuestaAsistente } from './tipos';

interface Pista {
  especialidad: string;
  patrones: RegExp[];
}

// Orden importante: lo más específico primero.
const PISTAS: Pista[] = [
  { especialidad: 'Cirugía Oncológica', patrones: [/cancer/, /tumor/, /oncolog/] },
  { especialidad: 'Traumatología y Cirugía Ortopédica', patrones: [/rodilla/, /hombro/, /codo/, /muneca/, /tobillo/, /cadera/, /espalda/, /lumbar/, /cervical/, /hueso/, /fractura/, /esguince/, /\bpie\b/, /\bmano\b/, /articulac/, /knee/, /shoulder/, /elbow/, /wrist/, /ankle/, /\bhip\b/, /back pain/, /\bback\b/, /bone/, /sprain/, /joint/] },
  { especialidad: 'Dermatología y Venereología', patrones: [/piel/, /lunar/, /mancha/, /grano/, /acne/, /picor/, /pica/, /eccema/, /psoriasis/, /\bpelo\b/, /caida del pelo/, /skin/, /mole/, /rash/, /itch/, /acne/, /eczema/] },
  { especialidad: 'Otorrinolaringología', patrones: [/oido/, /oreja/, /oigo/, /sordera/, /vertigo/, /mareo/, /pitido/, /acufeno/, /garganta/, /nariz/, /sinusitis/, /\bvoz\b/, /afoni/, /ronc/, /\bear/, /hearing/, /dizz/, /tinnitus/, /throat/, /nose/, /sinus/, /voice/, /snor/] },
  { especialidad: 'Oftalmología', patrones: [/\bojo/, /vista/, /\bveo\b/, /vision/, /borros/, /gafas/, /\beye/, /sight/, /blurr/] },
  { especialidad: 'Cardiología', patrones: [/pecho/, /palpitac/, /corazon/, /tension alta/, /hipertension/, /arritmia/, /chest/, /palpitation/, /heart/, /blood pressure/] },
  { especialidad: 'Alergología', patrones: [/alergi/, /estornud/, /urticaria/, /allerg/, /sneez/, /hives/] },
  { especialidad: 'Neumología', patrones: [/\btos\b/, /toso/, /asma/, /respir/, /ahogo/, /flemas/, /cough/, /asthma/, /breath/, /wheez/] },
  { especialidad: 'Aparato Digestivo', patrones: [/estomago/, /tripa/, /barriga/, /abdomen/, /abdominal/, /digest/, /ardor/, /acidez/, /diarrea/, /estren/, /nausea/, /vomit/, /higado/, /stomach/, /belly/, /heartburn/, /diarrh/, /constipat/, /liver/] },
  { especialidad: 'Neurología', patrones: [/cabeza/, /migran/, /jaqueca/, /memoria/, /olvid/, /hormigueo/, /temblor/, /headache/, /migraine/, /memory/, /forget/, /tingl/, /tremor/] },
  { especialidad: 'Psiquiatría', patrones: [/ansiedad/, /depresi/, /triste/, /insomnio/, /no duermo/, /estres/, /tdah/, /panico/, /anxiety/, /depress/, /insomnia/, /can'?t sleep/, /stress/, /adhd/, /panic/] },
  { especialidad: 'Urología', patrones: [/orina/, /orinar/, /prostata/, /rinon/, /urin/, /prostate/, /kidney/] },
  { especialidad: 'Ginecología', patrones: [/regla/, /menstrua/, /ginecolog/, /ovario/, /utero/, /menopausia/, /period/, /gyn/, /menopause/] },
  { especialidad: 'Endocrinología y Nutrición', patrones: [/tiroides/, /diabet/, /azucar/, /colesterol/, /peso/, /adelgazar/, /thyroid/, /diabet/, /cholesterol/, /weight/] },
  { especialidad: 'Angiología y Cirugía Vascular', patrones: [/varices/, /piernas hinchadas/, /circulacion/, /varicose/, /swollen legs/] },
  { especialidad: 'Cirugía Oral y Maxilofacial', patrones: [/mandibula/, /muela del juicio/, /maxilar/, /jaw/, /wisdom tooth/] },
  { especialidad: 'Medicina Interna', patrones: [/fiebre/, /cansancio/, /cansad/, /malestar/, /fever/, /tired/, /fatigue/, /unwell/] },
];

const SALUDO = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|hello|hi|good (morning|afternoon|evening))\b[\s!.,?]*$/;
const GRACIAS = /^(gracias|muchas gracias|vale gracias|ok gracias|thanks|thank you)\b/;
const QUE_ES = /(que es|que son|en que consiste|what is|what are)\s+(una |un |la |el |los |las |a |an |the )?([^?.!]{3,60})/;
const DETALLE = /(desde|hace|dias|semanas|meses|anos|ayer|since|days|weeks|months|years|yesterday|mucho|poco|intens|fuerte|leve)/;

function textos(idioma: Idioma) {
  return idioma === 'en'
    ? {
        saludo: "Hello, I'm the MPC Hospital health assistant. Tell me calmly what's going on, and I'll help you find the right specialist.",
        gracias: "You're welcome. I'm here whenever you need me.",
        detalle: 'Thank you for telling me. Since when has this been happening, and how much does it bother you?',
        noEntiendo: "I'd like to understand you better. Could you tell me what you feel, where, and since when?",
        sinPista: "Thanks. Based on what you tell me, Internal Medicine can assess you and guide you. If you'd rather, we can also call you.",
        recomendar: (esp: string) => `Thank you. From what you describe, the right first step is a consultation with ${esp}. Below you can choose a doctor and request an appointment.`,
        queEs: (t: string) => `I can give you general information about ${t}, but each case is different and your doctor is the one who can assess it. I'm leaving you the Memorial's health content below.`,
      }
    : {
        saludo: 'Hola, soy el asistente de salud de MPC Hospital. Cuéntame con calma qué te ocurre y te ayudo a encontrar al especialista adecuado.',
        gracias: 'De nada. Aquí estoy cuando lo necesites.',
        detalle: 'Gracias por contármelo. ¿Desde cuándo te pasa y cuánto te molesta?',
        noEntiendo: 'Quiero entenderte bien. ¿Me cuentas qué notas, en qué parte y desde cuándo?',
        sinPista: 'Gracias. Por lo que me cuentas, Medicina Interna puede valorarte y orientarte. Si lo prefieres, también podemos llamarte.',
        recomendar: (esp: string) => `Gracias. Por lo que me describes, lo adecuado es empezar por una consulta de ${esp}. Abajo puedes elegir médico y pedir cita.`,
        queEs: (t: string) => `Puedo darte información general sobre ${t}, pero cada caso es distinto y quien puede valorarlo es tu médico. Te dejo abajo el contenido de salud del Memorial.`,
      };
}

function vacia(mensaje: string, resumen: string): PropuestaAsistente {
  return {
    mensaje, recomendarCita: false, especialidad: null, subespecialidad: null, tieneInformePrevio: false,
    segundaOpinion: false, justificacionMenor: null, prioridad: 3, resumenTriaje: resumen, temaSalud: null,
  };
}

// Hipótesis genéricas para el médico (no confirmadas, pendientes de validación médica). El paciente nunca las ve.
const HIPOTESIS: { especialidad: string; patrones?: RegExp[]; textos: string[] }[] = [
  { especialidad: 'Traumatología y Cirugía Ortopédica', patrones: [/rodilla/, /knee/], textos: ['Valorar lesión meniscal o ligamentosa', 'Valorar condropatía o artrosis de rodilla'] },
  { especialidad: 'Traumatología y Cirugía Ortopédica', patrones: [/hombro/, /shoulder/], textos: ['Valorar tendinopatía del manguito rotador', 'Valorar capsulitis o lesión del labrum'] },
  { especialidad: 'Traumatología y Cirugía Ortopédica', patrones: [/espalda/, /lumbar/, /back/], textos: ['Valorar lumbalgia mecánica', 'Descartar radiculopatía si el dolor se irradia a la pierna'] },
  { especialidad: 'Traumatología y Cirugía Ortopédica', textos: ['Valorar patología musculoesquelética de la zona referida'] },
  { especialidad: 'Dermatología y Venereología', patrones: [/lunar/, /mancha/, /mole/], textos: ['Valorar lesión pigmentada con dermatoscopia'] },
  { especialidad: 'Dermatología y Venereología', textos: ['Valorar dermatosis inflamatoria o infecciosa'] },
  { especialidad: 'Cardiología', patrones: [/palpitac/, /palpitation/], textos: ['Valorar arritmia (ECG / Holter)'] },
  { especialidad: 'Cardiología', textos: ['Valorar dolor torácico de esfuerzo', 'Valorar factores de riesgo cardiovascular'] },
  { especialidad: 'Neumología', textos: ['Valorar tos persistente (asma, reflujo, goteo posnasal)'] },
  { especialidad: 'Otorrinolaringología', patrones: [/vertigo/, /mareo/, /dizz/], textos: ['Valorar vértigo periférico (VPPB)'] },
  { especialidad: 'Medicina Interna', textos: ['Valorar el cuadro general con analítica básica'] },
];

function hipotesisPara(especialidad: string, texto: string): string[] {
  const t = normalizar(texto);
  const regla = HIPOTESIS.find((h) => h.especialidad === especialidad && (!h.patrones || h.patrones.some((p) => p.test(t))));
  return regla?.textos ?? ['Valorar el motivo de consulta descrito'];
}

export function buscarPista(texto: string): string | null {
  return PISTAS.find((p) => contieneAlguno(texto, p.patrones))?.especialidad ?? null;
}

export class AsistenteLocal implements Asistente {
  async proponer(mensajes: MensajeChat[], _contexto: ContextoChat, catalogo: EspecialidadCatalogo[]): Promise<PropuestaAsistente> {
    const delPaciente = mensajes.filter((m) => m.rol === 'paciente').map((m) => m.texto);
    const ultimo = normalizar(delPaciente.at(-1) ?? '');
    const todo = delPaciente.join('\n');
    const idioma = detectarIdioma(todo);
    const t = textos(idioma);
    const resumen = delPaciente.join(' / ').slice(0, 1000);

    if (SALUDO.test(ultimo)) return vacia(t.saludo, resumen);
    if (GRACIAS.test(ultimo)) return vacia(t.gracias, resumen);

    const queEs = QUE_ES.exec(ultimo);
    if (queEs) return { ...vacia(t.queEs(queEs[3].trim()), resumen), temaSalud: queEs[3].trim() };

    const pista = buscarPista(todo);
    const disponible = pista && catalogo.some((e) => e.nombre === pista) ? pista : null;
    // Con poca información, primero una pregunta; después ya se propone especialidad.
    const turnos = delPaciente.length;
    const tieneDetalle = DETALLE.test(normalizar(todo)) || todo.length > 80;

    if (disponible && (tieneDetalle || turnos >= 2)) {
      return { ...vacia(t.recomendar(disponible), resumen), recomendarCita: true, especialidad: disponible, hipotesis: hipotesisPara(disponible, todo) };
    }
    if (disponible) return vacia(t.detalle, resumen);
    if (turnos >= 2) return { ...vacia(t.sinPista, resumen), recomendarCita: true, especialidad: 'Medicina Interna', hipotesis: hipotesisPara('Medicina Interna', todo) };
    return vacia(t.noEntiendo, resumen);
  }
}

// Usa Claude si hay clave; si no hay o falla, el asistente básico responde en su lugar.
export class AsistenteConRespaldo implements Asistente {
  constructor(private readonly principal: Asistente | null, private readonly respaldo: Asistente = new AsistenteLocal()) {}

  async proponer(m: MensajeChat[], c: ContextoChat, cat: EspecialidadCatalogo[]): Promise<PropuestaAsistente> {
    if (this.principal) {
      try {
        return { ...(await this.principal.proponer(m, c, cat)), origen: 'ia' };
      } catch (e) {
        console.error('El asistente con IA falló; respondo con el asistente básico.', (e as Error).message);
      }
    }
    return { ...(await this.respaldo.proponer(m, c, cat)), origen: 'basico' };
  }
}
