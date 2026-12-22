// Reglas de derivación según el tipo de especialidad (MEMORIAL.md §3) y casos de menores (§4).
// La IA propone; estas reglas deciden si la propuesta se puede ofrecer al paciente.
import { esEspecialidadPediatricaPorDefecto, especialidadPorDefectoMenor, TRAUMA_INFANTIL, TRAUMATOLOGIA } from './menores';
import { contieneAlguno } from './texto';

export type AccesoDesdeApp = 'DIRECTO' | 'CON_INFORME_PREVIO' | 'NO_RECOMENDABLE';

export interface EspecialidadDerivable {
  nombre: string;
  acceso: AccesoDesdeApp;
}

export interface ContextoDerivacion {
  // Todo lo que ha escrito el paciente (o su responsable) en la conversación.
  texto: string;
  // Señales que puede aportar la IA además de lo que detectamos en el texto.
  tieneInformePrevio?: boolean;
  segundaOpinion?: boolean;
  esMenor?: boolean;
  // Por qué un menor necesita una especialidad distinta de Pediatría o Traumatología Infantil.
  justificacionMenor?: string | null;
}

export type ResultadoDerivacion =
  | { permitida: true; especialidad: string; subespecialidad: string | null; ajustada: false }
  | { permitida: true; especialidad: string; subespecialidad: string | null; ajustada: true; motivo: string }
  | { permitida: false; motivo: string };

const INFORME_PREVIO = [
  /me han diagnosticado/, /me diagnosticaron/, /tengo (un |el )?(informe|diagnostico)/, /segun el informe/,
  /me (han dicho|dijeron) que (me )?(tienen|tengo|hay) que operar/, /me tienen que operar/, /me van a operar/,
  /tengo que operarme/, /propuesta de cirugia/, /biopsia (ha salido|salio|positiva|confirma)/,
  /(i was|i've been|i have been) diagnosed/, /diagnosed with/, /i have a (medical )?report/, /need (an )?surgery/,
  /told me i need (an )?(operation|surgery)/, /scheduled for surgery/, /biopsy (came back|confirmed|positive)/,
];

const SEGUNDA_OPINION = [/segunda opinion/, /otra opinion/, /second opinion/, /another opinion/];

export function detectarInformePrevio(texto: string): boolean {
  return contieneAlguno(texto, INFORME_PREVIO);
}

export function detectarSegundaOpinion(texto: string): boolean {
  return contieneAlguno(texto, SEGUNDA_OPINION);
}

const ESPALDA = [/espalda/, /lumbar/, /cervical/, /ciatica/, /hernia discal/, /back pain/, /lower back/, /sciatica/, /neck pain/];

// Especialidad clínica a la que se deriva primero cuando una quirúrgica necesita informe previo.
export function alternativaClinica(especialidad: string, texto: string): string {
  switch (especialidad) {
    case 'Cirugía Cardíaca':
      return 'Cardiología';
    case 'Neurocirugía':
      return contieneAlguno(texto, ESPALDA) ? TRAUMATOLOGIA : 'Neurología';
    case 'Cirugía Torácica':
      return 'Neumología';
    case 'Cirugía General y del Aparato Digestivo':
      return 'Aparato Digestivo';
    case 'Cirugía Oncológica':
    case 'Oncología Médica':
    case 'Oncología Radioterápica':
      return 'Medicina Interna';
    default:
      return 'Medicina Interna';
  }
}

export function validarRecomendacion(
  propuesta: EspecialidadDerivable,
  subespecialidad: string | null,
  ctx: ContextoDerivacion,
  catalogo: EspecialidadDerivable[],
): ResultadoDerivacion {
  if (propuesta.acceso === 'NO_RECOMENDABLE') {
    return {
      permitida: false,
      motivo: `${propuesta.nombre} no se pide como cita desde la app: se solicita desde la consulta del especialista o es una urgencia.`,
    };
  }

  let especialidad = propuesta.nombre;
  let sub = subespecialidad;
  const motivos: string[] = [];

  if (propuesta.acceso === 'CON_INFORME_PREVIO') {
    const conInforme =
      ctx.tieneInformePrevio || ctx.segundaOpinion || detectarInformePrevio(ctx.texto) || detectarSegundaOpinion(ctx.texto);
    if (!conInforme) {
      especialidad = alternativaClinica(propuesta.nombre, ctx.texto);
      sub = null;
      motivos.push(`${propuesta.nombre} necesita un diagnóstico o informe previo; primero lo valora ${especialidad}.`);
    }
  }

  if (ctx.esMenor) {
    if (!esEspecialidadPediatricaPorDefecto(especialidad) && !ctx.justificacionMenor?.trim()) {
      const defecto = especialidadPorDefectoMenor(ctx.texto);
      motivos.push(`En menores se empieza por ${defecto.subespecialidad ?? defecto.especialidad}.`);
      especialidad = defecto.especialidad;
      sub = defecto.subespecialidad;
    }
    if (especialidad === TRAUMATOLOGIA && sub !== TRAUMA_INFANTIL) {
      sub = TRAUMA_INFANTIL;
    }
  } else if (sub === TRAUMA_INFANTIL) {
    sub = null;
  }

  // La especialidad final tiene que existir y poder ofrecerse.
  const final = catalogo.find((e) => e.nombre === especialidad);
  if (!final || final.acceso === 'NO_RECOMENDABLE') {
    return { permitida: false, motivo: `No hay una especialidad disponible en la app para este caso (${especialidad}).` };
  }

  return motivos.length > 0
    ? { permitida: true, especialidad, subespecialidad: sub, ajustada: true, motivo: motivos.join(' ') }
    : { permitida: true, especialidad, subespecialidad: sub, ajustada: false };
}
