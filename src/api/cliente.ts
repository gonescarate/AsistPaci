// Llamadas de la app al servidor de MPC Hospital. Añade el token de la sesión y lo renueva solo si ha caducado.
import { Platform } from 'react-native';
import type { NivelUrgencia } from '../logica/urgencias';
import type { ParaQuien, RelacionResponsable } from '../logica/menores';
import type { ModoReserva, Modalidad, PreferenciaHorario } from '../logica/reserva';
import type { TipoPago } from '../logica/seguros';

export const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787';
const ES_WEB = Platform.OS === 'web';

// Lo rellena el proveedor de sesión (src/estado/auth.tsx).
export const sesionApi: {
  acceso: () => string | null;
  renovar: () => Promise<string | null>;
} = { acceso: () => null, renovar: async () => null };

export class ErrorApi extends Error {
  constructor(readonly estado: number, mensaje: string) {
    super(mensaje);
  }
}

async function peticion(metodo: string, ruta: string, cuerpo: unknown, token: string | null): Promise<Response> {
  try {
    return await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        ...(ES_WEB ? { 'X-Cliente': 'web' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      // En la web, la cookie httpOnly de renovación solo viaja a /api/auth.
      credentials: ES_WEB && ruta.startsWith('/api/auth') ? 'include' : 'omit',
    });
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el servidor. Inténtalo de nuevo o llama al 913 548 990.');
  }
}

export async function llamar<T>(metodo: string, ruta: string, cuerpo?: unknown, tokenFijo?: string): Promise<T> {
  let token = tokenFijo ?? sesionApi.acceso();
  let r = await peticion(metodo, ruta, cuerpo, token);
  // Acceso caducado: se renueva una vez y se repite la petición.
  if (r.status === 401 && token && !tokenFijo) {
    token = await sesionApi.renovar();
    if (token) r = await peticion(metodo, ruta, cuerpo, token);
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorApi(r.status, (datos as { error?: string }).error ?? `Error ${r.status}`);
  return datos as T;
}

// ---------- Tipos ----------

export interface Config {
  modoReserva: ModoReserva;
  hospital: { nombreApp: string; lema: string; direccion: string; telefono: string; telefonoNota: string; urgencias: string; emergencias: string };
  myCare: { web: string; android: string };
  piloto?: boolean;
}

export interface EspecialidadResumen { id: number; nombre: string; acceso: string; profesionales: number; reservable: boolean; enPiloto?: boolean }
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
  fueraDePiloto?: string | null;
  conversacionId: number;
  clave?: string;
}

export interface DatosPaciente { nombre: string; telefono?: string; email?: string; fechaNacimiento?: string; idioma?: 'es' | 'en' }
export interface DatosResponsable { nombre: string; telefono: string; relacion: RelacionResponsable }

export interface Perfil {
  id: number; titular: boolean; nombre: string; apellidos: string | null; fechaNacimiento: string | null; edadMeses: number | null;
  sexo: string | null; telefono: string | null; idioma: string; documentoTipo: string | null; documento: string | null;
  numeroHistoria: string | null; alergias: string | null; medicacion: string | null; tipoPago: string | null; aseguradora: string | null;
  relacion: RelacionResponsable | null;
}

export interface PerfilEntrada {
  nombre: string; apellidos?: string; fechaNacimiento: string; sexo?: string; telefono?: string; idioma: 'es' | 'en';
  documentoTipo?: string; documento?: string; numeroHistoria?: string; alergias?: string; medicacion?: string;
  tipoPago?: TipoPago; aseguradora?: string; relacion?: RelacionResponsable;
}

export type Consentimiento = 'PRIVACIDAD' | 'DATOS_SALUD' | 'MEJORA_IA';

export interface Cuenta {
  email: string; idioma: 'es' | 'en'; perfiles: Perfil[]; consentimientos: Consentimiento[]; versionConsentimientos: string; avisosSinLeer: number;
}

export interface NuevaSolicitud {
  pacienteId?: number; paciente?: DatosPaciente; responsable?: DatosResponsable; profesionalId?: number; especialidadId?: number;
  preferenciaDias?: string; preferenciaHorario: PreferenciaHorario; modalidad: Modalidad; resumenTriaje?: string; conversacionId?: number;
  clave?: string; origen?: 'HABLAR_PERSONA';
  prioridad?: number; leLlamamos?: boolean; tipoPago?: TipoPago; aseguradora?: string; aceptaPrivacidad?: boolean;
}

export interface Hueco { inicio: string; fin: string; modalidad: 'PRESENCIAL' | 'VIDEOLLAMADA' }
export interface Franja { diaSemana: number; horaInicio: string; horaFin: string; modalidad: 'PRESENCIAL' | 'VIDEOLLAMADA'; duracionMin: number }
export interface Ausencia { id: number; desde: string; hasta: string; motivo: string | null }
export interface CitaCalendario {
  id: number; inicio: string; fin: string; modalidad: string; estado: string; enlaceVideo: string | null; pacienteId: number;
  paciente: string; apellidos: string | null; prioridad: number | null; motivo: string | null;
}
export interface Calendario { citas: CitaCalendario[]; huecos: Hueco[]; ausencias: Ausencia[] }

export type TipoConsulta = 'CHEQUEO' | 'VIAJERO' | 'SEGUNDA_OPINION' | 'INTERNACIONAL';
export interface Documento { nombre: string; mime: string; base64: string }

export interface Seguimiento {
  codigo: string; tipo: string; estado: string; leLlamamos: boolean; creadaEn: string;
  profesional: string | null; especialidad: string | null; fecha: string | null;
}

export interface Pedido extends Seguimiento { id: number; paciente: string; enlaceVideo: string | null; cuestionario?: 'PENDIENTE' | 'COMPLETADO' | null }

export interface SolicitudBandeja {
  id: number; estado: string; prioridad: number; creadaEn: string; leLlamamos: boolean; telefono: string;
  preferenciaDias: string | null; preferenciaHorario: string; modalidad: string; resumenTriaje: string | null;
  tipoPago: string; aseguradora: string | null; idioma: string; nota: string | null; paciente: string;
  fechaNacimiento: string | null; responsable: string | null; relacion: string | null; profesional: string | null; especialidad: string | null;
  profesionalId: number | null; especialidadId: number | null;
}

export interface Pendientes {
  profesionales: { id: number; nombre: string; especialidad: string | null; activo: boolean; idiomas: string[]; videollamada: boolean;
    duracionConsultaMin: number; nota: string | null }[];
  especialidades: { id: number; nombre: string; activa: number }[];
  temas: { clave: string; tema: string; detalle: string; estado: string }[];
}

export type RolStaff = 'ADMIN' | 'GESTOR' | 'MEDICO';
export interface PersonaStaff {
  id: number; nombre: string; email: string; rol: RolStaff; activo: boolean; profesionalId: number | null; profesional: string | null; conClave: boolean;
}

// App del médico (bloque 4).
export interface CitaHoy {
  id: number; inicio: string; fin: string; modalidad: string; estado: string; enlaceVideo: string | null; pacienteId: number;
  paciente: string; apellidos: string | null; prioridad: number | null; edadMeses: number | null; motivo: string | null;
}
export interface PacienteMedico { id: number; nombre: string; apellidos: string | null; edadMeses: number | null; ultimaCita: string | null; proximaCita: string | null }
export interface HipotesisFicha { id: number; origen: 'IA' | 'MEDICO'; texto: string; textoFinal: string | null; estado: 'PROPUESTA' | 'APROBADA' | 'RECHAZADA'; enviadaEn: string | null }
export interface FichaPaciente {
  paciente: { id: number; nombre: string; apellidos: string | null; edadMeses: number | null; sexo: string | null; idioma: string | null;
    alergias: string | null; medicacion: string | null; tipoPago: string | null; aseguradora: string | null; responsable: string | null; relacion: string | null };
  solicitudes: { id: number; estado: string; creadaEn: string; resumen: string | null; prioridad: number; especialidad: string | null }[];
  conversaciones: { id: number; creadaEn: string; especialidadSugerida: string | null; urgencia: string | null; resumen: string | null;
    motivoDerivacion: string | null; senalesAlarma: string; mensajes: { rol: 'paciente' | 'asistente'; texto: string; creadoEn: string }[] }[];
  documentos: { id: number; nombre: string; mime: string; tamano: number; subidoEn: string }[];
  hipotesis: HipotesisFicha[];
  notas: { id: number; texto: string; creadaEn: string }[];
  citas: { id: number; inicio: string; fin: string; estado: string; modalidad: string; enlaceVideo: string | null;
    derivacionCorrecta: number | null; especialidadCorrecta: string | null }[];
  cuestionarios: { citaId: number; completadoEn: string; respuestas: { pregunta: string; respuesta: string }[] }[];
}
// Plantillas de resumen y cuestionario previo (bloque 5).
export interface PreguntaPlantilla { clave: string; es: string; en: string; patrones: string[] }
export interface PlantillaResumen {
  id: number; especialidadId: number; especialidad: string; preguntas: PreguntaPlantilla[]; validada: boolean; validadaPor: string | null; actualizadaEn: string;
}
export interface Cuestionario {
  citaId: number; inicio: string; especialidad: string; paciente: string; preguntas: { clave: string; texto: string }[];
  respuestas: Record<string, string> | null; completadoEn: string | null; editable: boolean;
}
// Piloto (bloque 8). enPiloto null = "como su Center / su especialidad".
export interface EstadoPiloto {
  activo: boolean;
  centers: { id: number; nombre: string; enPiloto: boolean }[];
  especialidades: { id: number; nombre: string; centerId: number; enPiloto: boolean | null; participa: boolean }[];
  profesionales: { id: number; nombre: string; especialidadId: number; enPiloto: boolean | null; participa: boolean }[];
}
// Resultados para dirección (bloque 9).
export interface BloqueResultados {
  datos: 'REAL' | 'SIMULADO';
  totales: { conversaciones: number; solicitudes: number; citas: number };
  porPeriodo: { periodo: string; conversaciones: number; solicitudes: number; citas: number }[];
  porEspecialidad: { especialidad: string; conversaciones: number; solicitudes: number; citas: number }[];
  derivaciones: { valoradas: number; correctas: number; porcentajeCorrectas: number | null; correcciones: { de: string; a: string; veces: number }[] };
  urgencias: { llamar112: number; urgenciasMemorial: number };
  tiempoMedioSolicitudACitaHoras: number | null;
  hablarConPersona: { usos: number };
  valoracion: { media: number | null; numero: number };
  llamadasEvitadas: number;
}
export interface Resultados { desde: string; hasta: string; agrupacion: 'dia' | 'semana'; real: BloqueResultados; simulado: BloqueResultados }
// Registro de accesos (bloque 7).
export interface FilaRegistro {
  id: number; creadoEn: string; rol: string | null; accion: string; entidad: string | null; entidadId: number | null; pacienteId: number | null;
  permitido: boolean; motivo: string | null; ruta: string | null; ip: string | null; staffId: number | null; persona: string | null; email: string | null;
  paciente: string | null;
}
export interface InformacionMedico { id: number; texto: string; creadaEn: string; leidaEn: string | null; profesional: string; paciente: string }

export interface Tokens { acceso: string; accesoExpira: string; renovacion?: string; cuentaNueva?: boolean }

// ---------- Llamadas ----------

export const api = {
  config: () => llamar<Config>('GET', '/api/config'),
  centros: () => llamar<Centro[]>('GET', '/api/centros'),
  especialidad: (id: number) => llamar<Especialidad>('GET', `/api/especialidades/${id}`),
  profesionales: () => llamar<(ProfesionalResumen & { especialidadId: number; especialidad: string })[]>('GET', '/api/profesionales'),
  profesional: (id: number) => llamar<Profesional>('GET', `/api/profesionales/${id}`),
  chat: (c: { mensajes: MensajeChat[]; contexto: ContextoChat; conversacionId?: number; clave?: string; pacienteId?: number }) =>
    llamar<RespuestaChat>('POST', '/api/chat', c),
  vincularConversacion: (id: number, clave: string) => llamar<{ ok: true }>('POST', `/api/conversaciones/${id}/vincular`, { clave }),
  crearSolicitud: (s: NuevaSolicitud) => llamar<{ id: number; codigoSeguimiento: string; myCare: Config['myCare'] }>('POST', '/api/solicitudes', s),
  huecos: (profesionalId: number) => llamar<Hueco[]>('GET', `/api/profesionales/${profesionalId}/huecos`),
  // Citas del paciente.
  huecosCambioCita: (id: number) => llamar<Hueco[]>('GET', `/api/cuenta/citas/${id}/huecos`),
  cambiarMiCita: (id: number, inicio: string) => llamar<{ id: number; inicio: string }>('POST', `/api/cuenta/citas/${id}/cambiar`, { inicio }),
  cancelarMiCita: (id: number) => llamar<{ id: number }>('POST', `/api/cuenta/citas/${id}/cancelar`, {}),
  reservarCita: (c: { pacienteId?: number; profesionalId: number; inicio: string; resumenTriaje?: string; tipoPago?: TipoPago; aseguradora?: string; aceptaPrivacidad?: boolean }) =>
    llamar<{ id: number; inicio: string; profesional: string; codigoSeguimiento: string; myCare: Config['myCare'] }>('POST', '/api/citas', c),
  crearConsulta: (c: { tipo: TipoConsulta; pacienteId?: number; motivo?: string; pais?: string; destinoViaje?: string; fechaViaje?: string;
    idiomaInformes?: 'es' | 'en'; documentos: Documento[]; aceptaPrivacidad?: boolean }) =>
    llamar<{ id: number; equipoDestino: string; codigoSeguimiento: string }>('POST', '/api/consultas', c),
  seguimiento: (codigos: string[]) => llamar<Seguimiento[]>('GET', `/api/seguimiento?codigos=${codigos.join(',')}`),

  // Entrar con email y código.
  pedirCodigo: (email: string, idioma: 'es' | 'en') => llamar<{ enviado: true }>('POST', '/api/auth/codigo', { email, idioma }),
  verificarCodigo: (email: string, codigo: string, idioma: 'es' | 'en') => llamar<Tokens>('POST', '/api/auth/verificar', { email, codigo, idioma }),
  renovar: (renovacion?: string) => llamar<Tokens>('POST', '/api/auth/renovar', { renovacion }, ''),
  salir: () => llamar<{ ok: true }>('POST', '/api/auth/salir', {}),
  salirTodo: () => llamar<{ ok: true }>('POST', '/api/auth/salir-todo', {}),

  // Mi cuenta.
  cuenta: () => llamar<Cuenta>('GET', '/api/cuenta'),
  guardarPerfil: (p: PerfilEntrada) => llamar<Perfil>('PUT', '/api/cuenta/perfil', p),
  anadirFamiliar: (p: PerfilEntrada) => llamar<Perfil>('POST', '/api/cuenta/familiares', p),
  editarFamiliar: (id: number, p: PerfilEntrada) => llamar<Perfil>('PUT', `/api/cuenta/familiares/${id}`, p),
  quitarFamiliar: (id: number) => llamar<{ ok: true }>('DELETE', `/api/cuenta/familiares/${id}`),
  consentimiento: (tipo: Consentimiento, aceptar: boolean) =>
    llamar<{ consentimientos: Consentimiento[] }>('POST', '/api/cuenta/consentimientos', { tipo, aceptar }),
  pedidos: () => llamar<Pedido[]>('GET', '/api/cuenta/pedidos'),
  conversaciones: () => llamar<{ id: number; creadaEn: string; especialidad: string | null; urgencia: string | null; primerMensaje: string | null }[]>('GET', '/api/cuenta/conversaciones'),
  conversacion: (id: number) => llamar<{ id: number; creadaEn: string; especialidad: string | null; mensajes: (MensajeChat & { creadoEn: string })[] }>('GET', `/api/cuenta/conversaciones/${id}`),
  documentos: () => llamar<{ id: number; nombre: string; mime: string; tamano: number; subidoEn: string; paciente: string | null }[]>('GET', '/api/cuenta/documentos'),
  enlaceDescarga: (documentoId?: number) => llamar<{ url: string }>('POST', '/api/cuenta/descargas', { documentoId }),
  avisos: () => llamar<{ id: number; tipo: string; titulo: string; enlace: string | null; creadaEn: string; leidaEn: string | null }[]>('GET', '/api/cuenta/notificaciones'),
  marcarAvisosLeidos: () => llamar<{ ok: true }>('POST', '/api/cuenta/notificaciones/leidas', {}),
  eliminarCuenta: () => llamar<{ ok: true }>('DELETE', '/api/cuenta', { confirmar: 'ELIMINAR' }),

  // Personal del hospital.
  staffEntrar: (email: string, clave: string) => llamar<{ codigoEnviado: true }>('POST', '/api/staff/entrar', { email, clave }),
  staffVerificar: (email: string, codigo: string) =>
    llamar<{ acceso: string; nombre: string; rol: RolStaff; profesionalId: number | null }>('POST', '/api/staff/verificar', { email, codigo }),
  staffYo: (token: string) => llamar<{ id: number; nombre: string; email: string; rol: RolStaff; profesionalId: number | null }>('GET', '/api/staff/yo', undefined, token),
  staffSalir: (token: string) => llamar<{ ok: true }>('POST', '/api/staff/salir', {}, token),
  aceptarInvitacion: (token: string, clave: string) => llamar<{ ok: true; email: string }>('POST', '/api/staff/invitacion', { token, clave }),
  personal: (token: string) => llamar<PersonaStaff[]>('GET', '/api/admin/personal', undefined, token),
  altaPersonal: (token: string, p: { nombre: string; email: string; rol: RolStaff; profesionalId?: number }) =>
    llamar<{ id: number; enlace?: string }>('POST', '/api/admin/personal', p, token),
  invitarPersonal: (token: string, id: number) => llamar<{ enlace?: string }>('POST', `/api/admin/personal/${id}/invitar`, {}, token),
  activarPersonal: (token: string, id: number, activo: boolean) => llamar<{ id: number }>('PATCH', `/api/admin/personal/${id}`, { activo }, token),
  bandeja: (token: string) => llamar<SolicitudBandeja[]>('GET', '/api/gestor/solicitudes', undefined, token),
  cambiarEstado: (token: string, id: number, estado: string, nota?: string) =>
    llamar<{ id: number }>('PATCH', `/api/gestor/solicitudes/${id}`, { estado, nota }, token),
  // Agenda (bloque 3).
  calendario: (token: string, profesionalId: number, desde?: string, hasta?: string) =>
    llamar<Calendario>('GET', `/api/agenda/${profesionalId}/calendario${desde ? `?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta ?? '')}` : ''}`, undefined, token),
  horario: (token: string, profesionalId: number) => llamar<Franja[]>('GET', `/api/agenda/${profesionalId}/horario`, undefined, token),
  guardarHorario: (token: string, profesionalId: number, franjas: Franja[]) => llamar<Franja[]>('PUT', `/api/agenda/${profesionalId}/horario`, { franjas }, token),
  ausencias: (token: string, profesionalId: number) => llamar<Ausencia[]>('GET', `/api/agenda/${profesionalId}/ausencias`, undefined, token),
  crearAusencia: (token: string, profesionalId: number, a: { desde: string; hasta: string; motivo?: string }) =>
    llamar<{ id: number; citasAfectadas: number }>('POST', `/api/agenda/${profesionalId}/ausencias`, a, token),
  borrarAusencia: (token: string, id: number) => llamar<{ ok: true }>('DELETE', `/api/agenda/ausencias/${id}`, undefined, token),
  confirmarSolicitud: (token: string, id: number, c: { profesionalId?: number; inicio: string; modalidad?: string; enlaceVideo?: string }) =>
    llamar<{ citaId: number; inicio: string }>('POST', `/api/gestor/solicitudes/${id}/confirmar`, c, token),
  cancelarCitaGestor: (token: string, id: number) => llamar<{ id: number }>('POST', `/api/gestor/citas/${id}/cancelar`, {}, token),
  cambiarCitaGestor: (token: string, id: number, inicio: string) => llamar<{ id: number }>('POST', `/api/gestor/citas/${id}/cambiar`, { inicio }, token),
  pendientes: (token: string) => llamar<Pendientes>('GET', '/api/admin/pendientes', undefined, token),
  // App del médico (bloque 4).
  medicoHoy: (token: string, fecha?: string) => llamar<{ fecha: string; citas: CitaHoy[] }>('GET', `/api/medico/hoy${fecha ? `?fecha=${fecha}` : ''}`, undefined, token),
  medicoPacientes: (token: string, q = '') => llamar<PacienteMedico[]>('GET', `/api/medico/pacientes?q=${encodeURIComponent(q)}`, undefined, token),
  medicoFicha: (token: string, id: number) => llamar<FichaPaciente>('GET', `/api/medico/pacientes/${id}`, undefined, token),
  medicoNota: (token: string, id: number, texto: string) => llamar<{ id: number }>('POST', `/api/medico/pacientes/${id}/notas`, { texto }, token),
  medicoNuevaHipotesis: (token: string, id: number, texto: string) => llamar<{ id: number }>('POST', `/api/medico/pacientes/${id}/hipotesis`, { texto }, token),
  medicoRevisarHipotesis: (token: string, id: number, accion: 'APROBAR' | 'RECHAZAR', texto?: string) =>
    llamar<{ id: number; estado: string }>('PATCH', `/api/medico/hipotesis/${id}`, { accion, texto }, token),
  medicoEnviarHipotesis: (token: string, id: number) => llamar<{ id: number }>('POST', `/api/medico/hipotesis/${id}/enviar`, {}, token),
  medicoDerivacion: (token: string, citaId: number, v: { correcta: boolean; especialidadCorrecta?: string; comentario?: string }) =>
    llamar<{ citaId: number }>('PUT', `/api/medico/citas/${citaId}/derivacion`, v, token),
  medicoEnlaceDocumento: (token: string, id: number) => llamar<{ url: string }>('POST', `/api/medico/documentos/${id}/enlace`, {}, token),
  plantillas: (token: string) => llamar<PlantillaResumen[]>('GET', '/api/admin/plantillas', undefined, token),
  guardarPlantilla: (token: string, id: number, cambios: { preguntas?: PreguntaPlantilla[]; validada?: boolean; validadaPor?: string }) =>
    llamar<PlantillaResumen>('PUT', `/api/admin/plantillas/${id}`, cambios, token),
  cuestionario: (citaId: number) => llamar<Cuestionario>('GET', `/api/cuenta/citas/${citaId}/cuestionario`),
  enviarCuestionario: (citaId: number, respuestas: Record<string, string>) =>
    llamar<{ respondidas: number }>('PUT', `/api/cuenta/citas/${citaId}/cuestionario`, { respuestas }),
  registro: (token: string, filtros: Record<string, string>) =>
    llamar<FilaRegistro[]>('GET', `/api/admin/registro?${new URLSearchParams(filtros).toString()}`, undefined, token),
  piloto: (token: string) => llamar<EstadoPiloto>('GET', '/api/admin/piloto', undefined, token),
  activarPiloto: (token: string, activo: boolean) => llamar<EstadoPiloto>('PUT', '/api/admin/piloto', { activo }, token),
  marcarPiloto: (token: string, tipo: 'centers' | 'especialidades' | 'profesionales', id: number, enPiloto: boolean | null) =>
    llamar<{ ok: true }>('PATCH', `/api/admin/piloto/${tipo}/${id}`, { enPiloto }, token),
  resultados: (token: string, filtros: Record<string, string>) =>
    llamar<Resultados>('GET', `/api/admin/resultados?${new URLSearchParams(filtros).toString()}`, undefined, token),
  valorarAsistente: (conversacionId: number, puntuacion: number, clave?: string) =>
    llamar<{ ok: true }>('POST', `/api/conversaciones/${conversacionId}/valoracion`, { puntuacion, clave }),
  // Paciente: información aprobada por su médico.
  informacion: () => llamar<InformacionMedico[]>('GET', '/api/cuenta/informacion'),
};
