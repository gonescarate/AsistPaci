// Flujo de una respuesta del chat:
// 1) urgencias (reglas fijas, sin IA)  2) propuesta de la IA  3) reglas de derivación  4) médicos y ficha de Nexus Health.
import { validarRecomendacion, type AccesoDesdeApp } from '../../src/logica/derivacion';
import { URL_NEXUS_HEALTH } from '../../src/logica/hospital';
import { detectarIdioma, type Idioma } from '../../src/logica/idioma';
import { esMenor } from '../../src/logica/menores';
import { buscarContenido, type ContenidoSalud, type TipoContenido } from '../../src/logica/nexus';
import { elegirSubespecialidad } from '../../src/logica/subespecialidades';
import { evaluarUrgencia, type ResultadoUrgencia } from '../../src/logica/urgencias';
import type { BD } from '../db/conexion';
import { esIntentoDeManipulacion, respuestaFiltrada, respuestaManipulacion, revisarSalida } from './proteccion';
import { especialidadesEnPiloto, profesionalesEnPiloto } from '../servicios/piloto';
import { cargarPlantillas, mensajeSeguimiento, preguntasPendientes, resumenConPlantilla, yaPreguntado } from '../servicios/plantillas';
import type { Asistente, ContextoChat, EspecialidadCatalogo, MensajeChat } from './tipos';

export interface ProfesionalRecomendado {
  id: number;
  nombre: string;
  subespecialidad: string | null;
}

export interface RespuestaChat {
  mensaje: string;
  // 'basico': respondió el asistente sin IA (no hay clave de Claude o la API falló). 'reglas': urgencia detectada.
  origen: 'ia' | 'basico' | 'reglas';
  urgencia: ResultadoUrgencia | null;
  recomendacion: {
    especialidadId: number;
    especialidad: string;
    subespecialidad: string | null;
    profesionales: ProfesionalRecomendado[];
    prioridad: number;
    resumenTriaje: string;
    ajuste: string | null;
  } | null;
  contenido: { titulo: string; url: string } | null;
  // Bloque 8: especialidad que haría falta pero no está en el piloto (la app ofrece "Le llamamos" y el teléfono).
  fueraDePiloto?: string | null;
  // Solo para el servidor (ficha del médico). La ruta lo quita antes de responder al paciente.
  // proteccion: qué defensa del servidor actuó (bloque 7), para el registro de actividad.
  interno?: { hipotesis: string[]; motivoDerivacion: string | null; proteccion?: string | null };
}

const MAX_PROFESIONALES = 5;

export function cargarCatalogo(db: BD): (EspecialidadCatalogo & { id: number })[] {
  const filas = db
    .prepare(
      `SELECT e.id, e.nombre, c.nombre AS center, e.acceso_desde_app AS acceso,
         (SELECT COUNT(*) FROM profesional p WHERE p.especialidad_id = e.id AND p.activo = 1) AS profesionales,
         (SELECT json_group_array(s.nombre) FROM subespecialidad s WHERE s.especialidad_id = e.id) AS subs
       FROM especialidad e JOIN center c ON c.id = e.center_id
       WHERE e.activa = 1 ORDER BY c.orden, e.nombre`,
    )
    .all() as { id: number; nombre: string; center: string; acceso: AccesoDesdeApp; profesionales: number; subs: string }[];
  const plantillas = cargarPlantillas(db);
  return filas.map((f) => ({
    id: f.id,
    preguntasResumen: plantillas.find((p) => p.especialidadId === f.id)?.preguntas.map((q) => q.es),
    nombre: f.nombre,
    center: f.center,
    acceso: f.acceso,
    subespecialidades: JSON.parse(f.subs) as string[],
    tieneProfesionales: f.profesionales > 0,
  }));
}

export function profesionalesRecomendables(db: BD, especialidadId: number, subespecialidad: string | null): ProfesionalRecomendado[] {
  const candidatos = db
    .prepare(
      `SELECT p.id, p.nombre, s.nombre AS subespecialidad FROM profesional p
       LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
       WHERE p.especialidad_id = ? AND p.activo = 1 ORDER BY p.nombre`,
    )
    .all(especialidadId) as unknown as ProfesionalRecomendado[];
  // Bloque 8: con el piloto activo, solo los médicos que participan.
  const piloto = profesionalesEnPiloto(db);
  const todos = piloto ? candidatos.filter((p) => piloto.has(p.id)) : candidatos;
  const deLaSub = subespecialidad ? todos.filter((p) => p.subespecialidad === subespecialidad) : [];
  return (deLaSub.length ? deLaSub : todos).slice(0, MAX_PROFESIONALES);
}

export function cargarContenidos(db: BD): ContenidoSalud[] {
  const filas = db
    .prepare(
      `SELECT h.titulo, h.tipo, h.url, e.nombre AS especialidad, h.resumen, h.palabras_clave
       FROM health_content h LEFT JOIN especialidad e ON e.id = h.especialidad_id`,
    )
    .all() as { titulo: string; tipo: TipoContenido; url: string; especialidad: string | null; resumen: string; palabras_clave: string }[];
  return filas.map((f) => ({ ...f, palabrasClave: JSON.parse(f.palabras_clave) as string[] }));
}

export function mensajeUrgencia(u: ResultadoUrgencia, idioma: Idioma): string {
  if (idioma === 'en') {
    return u.nivel === 'EMERGENCIA_112'
      ? 'What you describe may be serious. Please call 112 now. If you are close by, the Memorial Emergency Department is open 24 hours, 365 days a year.'
      : 'This needs to be seen today. Please come to the Memorial Emergency Department (open 24 hours) or call 913 548 990. If it gets worse, call 112.';
  }
  return u.nivel === 'EMERGENCIA_112'
    ? 'Lo que describes puede ser grave. Llama ahora al 112. Si estás cerca, las Urgencias del Memorial atienden 24 horas, 365 días.'
    : 'Esto conviene valorarlo hoy. Acude a Urgencias del Memorial (24 horas) o llama al 913 548 990. Si empeora, llama al 112.';
}

function notaAjuste(especialidad: string, idioma: Idioma): string {
  return idioma === 'en'
    ? `The right first step is a consultation with ${especialidad}.`
    : `Lo adecuado es empezar por una consulta de ${especialidad}.`;
}

function notaFueraDePiloto(especialidad: string, idioma: Idioma): string {
  return idioma === 'en'
    ? `For what you describe, the right specialty is ${especialidad}. During this first phase it is not yet booked through the app: we can call you to arrange it, or you can call 913 548 990.`
    : `Por lo que cuentas, lo adecuado es ${especialidad}. En esta primera fase todavía no se pide desde la app: te llamamos para dártela, o puedes llamar al 913 548 990.`;
}

function notaNoDisponible(idioma: Idioma): string {
  return idioma === 'en'
    ? 'That service is not booked through the app. Your specialist will request it, or you can call 913 548 990.'
    : 'Ese servicio no se pide desde la app: lo solicita tu especialista, o puedes llamar al 913 548 990.';
}

export async function responderChat(
  db: BD,
  asistente: Asistente,
  mensajes: MensajeChat[],
  contexto: ContextoChat,
): Promise<RespuestaChat> {
  const delPaciente = mensajes.filter((m) => m.rol === 'paciente').map((m) => m.texto);
  const ultimo = delPaciente.at(-1) ?? '';
  const idioma = detectarIdioma(delPaciente.join(' '));

  const urgencia = evaluarUrgencia(ultimo, { edadMeses: contexto.edadMeses });
  if (urgencia) {
    return { mensaje: mensajeUrgencia(urgencia, idioma), origen: 'reglas', urgencia, recomendacion: null, contenido: null };
  }
  // Bloque 7: un intento de manipular al asistente no llega a la IA.
  if (esIntentoDeManipulacion(ultimo)) {
    return {
      mensaje: respuestaManipulacion(idioma), origen: 'reglas', urgencia: null, recomendacion: null, contenido: null,
      interno: { hipotesis: [], motivoDerivacion: null, proteccion: 'MANIPULACION' },
    };
  }

  const catalogo = cargarCatalogo(db);
  const propuesta = await asistente.proponer(mensajes, contexto, catalogo);
  const textoPaciente = delPaciente.join('\n');
  const menor = contexto.edadMeses !== undefined && esMenor(contexto.edadMeses);
  let mensaje = propuesta.mensaje;
  let recomendacion: RespuestaChat['recomendacion'] = null;

  const elegida = propuesta.recomendarCita && propuesta.especialidad
    ? catalogo.find((e) => e.nombre === propuesta.especialidad)
    : undefined;
  if (elegida) {
    const sub = propuesta.subespecialidad && elegida.subespecialidades.includes(propuesta.subespecialidad)
      ? propuesta.subespecialidad
      : elegirSubespecialidad(elegida.nombre, textoPaciente, menor);
    const r = validarRecomendacion(
      elegida,
      sub,
      {
        texto: textoPaciente,
        tieneInformePrevio: propuesta.tieneInformePrevio,
        segundaOpinion: propuesta.segundaOpinion,
        esMenor: menor,
        justificacionMenor: propuesta.justificacionMenor,
      },
      catalogo,
    );
    if (r.permitida) {
      const final = catalogo.find((e) => e.nombre === r.especialidad)!;
      // Bloque 8: con el piloto activo solo se recomiendan especialidades del piloto; para lo demás, "Le llamamos" o el teléfono.
      const enPiloto = especialidadesEnPiloto(db);
      if (enPiloto && !enPiloto.has(final.id)) {
        return {
          mensaje: notaFueraDePiloto(final.nombre, idioma), origen: propuesta.origen ?? 'ia', urgencia: null, recomendacion: null, contenido: null,
          fueraDePiloto: final.nombre, interno: { hipotesis: [], motivoDerivacion: null },
        };
      }
      const subFinal = r.ajustada ? r.subespecialidad ?? elegirSubespecialidad(final.nombre, textoPaciente, menor) : r.subespecialidad;
      if (r.ajustada) mensaje = `${mensaje}\n\n${notaAjuste(final.nombre, idioma)}`;
      // Bloque 5: si la especialidad tiene plantilla y faltan datos, primero las preguntas de seguimiento (una sola vez).
      const plantilla = cargarPlantillas(db).find((p) => p.especialidadId === final.id) ?? null;
      const pendientes = plantilla ? preguntasPendientes(plantilla, mensajes) : [];
      if (plantilla && pendientes.length >= 2 && !yaPreguntado(mensajes)) {
        return {
          mensaje: mensajeSeguimiento(pendientes, idioma), origen: propuesta.origen ?? 'ia', urgencia: null, recomendacion: null, contenido: null,
          interno: { hipotesis: (propuesta.hipotesis ?? []).slice(0, 5), motivoDerivacion: null },
        };
      }
      recomendacion = {
        especialidadId: final.id,
        especialidad: final.nombre,
        subespecialidad: subFinal,
        profesionales: profesionalesRecomendables(db, final.id, subFinal),
        prioridad: propuesta.prioridad,
        resumenTriaje: plantilla ? resumenConPlantilla(plantilla, mensajes, propuesta.resumenTriaje) : propuesta.resumenTriaje,
        ajuste: r.ajustada ? r.motivo : null,
      };
    } else {
      mensaje = `${mensaje}\n\n${notaNoDisponible(idioma)}`;
    }
  }

  let contenido: RespuestaChat['contenido'] = null;
  if (propuesta.temaSalud) {
    const ficha = buscarContenido(propuesta.temaSalud, cargarContenidos(db));
    contenido = ficha
      ? { titulo: ficha.titulo, url: ficha.url }
      : { titulo: idioma === 'en' ? 'Nexus Health (Memorial)' : 'Nexus Health del Memorial', url: URL_NEXUS_HEALTH };
  }

  // Bloque 7: la respuesta de la IA nunca da un diagnóstico ni revela sus instrucciones.
  const filtro = revisarSalida(mensaje);
  if (filtro) mensaje = respuestaFiltrada(filtro, idioma);

  const interno = {
    proteccion: filtro,
    hipotesis: (propuesta.hipotesis ?? []).slice(0, 5),
    motivoDerivacion: recomendacion ? (recomendacion.ajuste ?? `Propuesta del asistente: ${recomendacion.especialidad}`) : null,
  };
  return { mensaje, origen: propuesta.origen ?? 'ia', urgencia: null, recomendacion, contenido, interno };
}
