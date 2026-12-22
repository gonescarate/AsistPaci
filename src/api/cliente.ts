// Llamadas de la app al servidor de MPC Hospital.
import type { ModoReserva, Modalidad, PreferenciaHorario } from '../logica/reserva';
import type { TipoPago } from '../logica/seguros';
import type { NivelUrgencia } from '../logica/urgencias';
import type { ParaQuien, RelacionResponsable } from '../logica/menores';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787';

async function llamar<T>(metodo: string, ruta: string, cuerpo?: unknown, token?: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Inténtalo de nuevo o llama al 913 548 990.');
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((datos as { error?: string }).error ?? `Error ${r.status}`);
  return datos as T;
}

// ---------- Tipos ----------

export interface Config {
  modoReserva: ModoReserva;
  hospital: { nombreApp: string; lema: string; direccion: string; telefono: string; telefonoNota: string; urgencias: string; emergencias: string };
  myCare: { web: string; android: string };
}

export interface EspecialidadResumen { id: number; nombre: string; acceso: string; profesionales: number; reservable: boolean }
export interface Centro { id: number; nombre: string; especialidades: EspecialidadResumen[] }
export interface ProfesionalResumen { id: number; nombre: string; subespecialidad: string | null }
export interface Especialidad {
  id: number; nombre: string; center: string; reservable: boolean; subespecialidades: string[]; profesionales: ProfesionalResumen[];
}
export interface Profesional {
  id: number; nombre: string; especialidadId: number; especialidad: string; center: string; subespecialidad: string | null;
  reservable: boolean; idiomas: string[]; videollamada: boolean; duracionConsultaMin: number; pendienteConfirmar: boolean;
}

export interface MensajeChat { rol: 'paciente' | 'asistente'; texto: string }
export interface ContextoChat { paraQuien: ParaQuien; edadMeses?: number; relacion?: RelacionResponsable }
export interface RespuestaChat {
  mensaje: string;
  origen: 'ia' | 'basico' | 'reglas';
  urgencia: { nivel: NivelUrgencia; motivo: string } | null;
  recomendacion: {
    especialidadId: number; especialidad: string; subespecialidad: string | null; profesionales: ProfesionalResumen[];
    prioridad: number; resumenTriaje: string; ajuste: string | null;
  } | null;
  contenido: { titulo: string; url: string } | null;
}

export interface DatosPaciente { nombre: string; telefono?: string; email?: string; fechaNacimiento?: string; idioma?: 'es' | 'en' }
export interface DatosResponsable { nombre: string; telefono: string; relacion: RelacionResponsable }

export interface NuevaSolicitud {
  paciente: DatosPaciente; responsable?: DatosResponsable; profesionalId?: number; especialidadId?: number;
  preferenciaDias?: string; preferenciaHorario: PreferenciaHorario; modalidad: Modalidad; resumenTriaje?: string;
  prioridad?: number; leLlamamos?: boolean; tipoPago: TipoPago; aseguradora?: string; aceptaPrivacidad: true;
}

export interface Hueco { id: number; profesionalId: number; inicio: string; modalidad: string }

export type TipoConsulta = 'CHEQUEO' | 'VIAJERO' | 'SEGUNDA_OPINION' | 'INTERNACIONAL';
export interface Documento { nombre: string; mime: string; base64: string }

export interface Seguimiento {
  codigo: string; tipo: string; estado: string; leLlamamos: boolean; creadaEn: string;
  profesional: string | null; especialidad: string | null; fecha: string | null;
}

export interface SolicitudBandeja {
  id: number; estado: string; prioridad: number; creadaEn: string; leLlamamos: boolean; telefono: string;
  preferenciaDias: string | null; preferenciaHorario: string; modalidad: string; resumenTriaje: string | null;
  tipoPago: string; aseguradora: string | null; idioma: string; nota: string | null; paciente: string;
  fechaNacimiento: string | null; responsable: string | null; relacion: string | null; profesional: string | null; especialidad: string | null;
}

export interface Pendientes {
  profesionales: { id: number; nombre: string; especialidad: string | null; activo: boolean; idiomas: string[]; videollamada: boolean;
    duracionConsultaMin: number; nota: string | null }[];
  especialidades: { id: number; nombre: string; activa: number }[];
  temas: { clave: string; tema: string; detalle: string; estado: string }[];
}

// ---------- Llamadas ----------

export const api = {
  config: () => llamar<Config>('GET', '/api/config'),
  centros: () => llamar<Centro[]>('GET', '/api/centros'),
  especialidad: (id: number) => llamar<Especialidad>('GET', `/api/especialidades/${id}`),
  profesionales: () => llamar<(ProfesionalResumen & { especialidadId: number; especialidad: string })[]>('GET', '/api/profesionales'),
  profesional: (id: number) => llamar<Profesional>('GET', `/api/profesionales/${id}`),
  chat: (mensajes: MensajeChat[], contexto: ContextoChat) => llamar<RespuestaChat>('POST', '/api/chat', { mensajes, contexto }),
  crearSolicitud: (s: NuevaSolicitud) => llamar<{ id: number; codigoSeguimiento: string; myCare: Config['myCare'] }>('POST', '/api/solicitudes', s),
  huecos: (profesionalId: number) => llamar<Hueco[]>('GET', `/api/profesionales/${profesionalId}/huecos`),
  reservarCita: (c: { paciente: DatosPaciente; responsable?: DatosResponsable; huecoId: number; resumenTriaje?: string; tipoPago: TipoPago; aseguradora?: string; aceptaPrivacidad: true }) =>
    llamar<{ id: number; inicio: string; profesional: string; codigoSeguimiento: string; myCare: Config['myCare'] }>('POST', '/api/citas', c),
  crearConsulta: (c: { tipo: TipoConsulta; paciente: DatosPaciente; responsable?: DatosResponsable; motivo?: string; pais?: string;
    destinoViaje?: string; fechaViaje?: string; idiomaInformes?: 'es' | 'en'; documentos: Documento[]; aceptaPrivacidad: true }) =>
    llamar<{ id: number; equipoDestino: string; codigoSeguimiento: string }>('POST', '/api/consultas', c),
  seguimiento: (codigos: string[]) => llamar<Seguimiento[]>('GET', `/api/seguimiento?codigos=${codigos.join(',')}`),
  bandeja: (token: string) => llamar<SolicitudBandeja[]>('GET', '/api/gestor/solicitudes', undefined, token),
  cambiarEstado: (token: string, id: number, estado: string, nota?: string) =>
    llamar<{ id: number }>('PATCH', `/api/gestor/solicitudes/${id}`, { estado, nota }, token),
  pendientes: (token: string) => llamar<Pendientes>('GET', '/api/admin/pendientes', undefined, token),
};
