// Modo de reserva configurable y estados de la solicitud de cita (MEMORIAL.md §6).

export type ModoReserva = 'SOLICITUD' | 'AGENDA';

// SOLICITUD es lo real hoy: el hospital no tiene agenda online pública.
export function leerModoReserva(valor: string | undefined): ModoReserva {
  return valor?.trim().toUpperCase() === 'AGENDA' ? 'AGENDA' : 'SOLICITUD';
}

export type EstadoSolicitud = 'PENDIENTE' | 'CONTACTADO' | 'CONFIRMADA' | 'DESCARTADA';

export const ESTADOS_SOLICITUD: EstadoSolicitud[] = ['PENDIENTE', 'CONTACTADO', 'CONFIRMADA', 'DESCARTADA'];

const TRANSICIONES: Record<EstadoSolicitud, EstadoSolicitud[]> = {
  PENDIENTE: ['CONTACTADO'],
  CONTACTADO: ['CONFIRMADA', 'DESCARTADA'],
  CONFIRMADA: [],
  DESCARTADA: [],
};

export function puedeCambiarEstado(de: EstadoSolicitud, a: EstadoSolicitud): boolean {
  return TRANSICIONES[de].includes(a);
}

// Prioridad del triaje: 1 = lo antes posible … 4 = sin prisa.
export type Prioridad = 1 | 2 | 3 | 4;

export const ETIQUETA_PRIORIDAD: Record<Prioridad, string> = {
  1: 'Preferente',
  2: 'Pronto',
  3: 'Normal',
  4: 'Sin prisa',
};

export function ordenarPorPrioridad<T extends { prioridad: number; creadaEn: string }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => a.prioridad - b.prioridad || a.creadaEn.localeCompare(b.creadaEn));
}

export type PreferenciaHorario = 'MANANA' | 'TARDE' | 'INDIFERENTE';
export type Modalidad = 'PRESENCIAL' | 'VIDEOLLAMADA' | 'INDIFERENTE';
