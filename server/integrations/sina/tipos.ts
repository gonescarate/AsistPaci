// Interfaz con SINA, la agenda del hospital. Solo se usa en MODO_RESERVA=AGENDA (MEMORIAL.md §6 y §7).

export interface HuecoSina {
  id: number;
  profesionalId: number;
  inicio: string;
  modalidad: 'PRESENCIAL' | 'VIDEOLLAMADA';
}

export interface SinaCliente {
  huecosLibres(profesionalId: number, desde: string, hasta: string): Promise<HuecoSina[]>;
  // Bloquea el hueco en la agenda. Lanza HuecoNoDisponible si ya está ocupado.
  reservar(huecoId: number, paciente: { nombre: string; telefono: string }): Promise<{ referencia: string }>;
}

export class HuecoNoDisponible extends Error {
  constructor(huecoId: number) {
    super(`El hueco ${huecoId} ya no está disponible`);
  }
}
