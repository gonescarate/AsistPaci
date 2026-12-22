// Interfaz con SINA, la agenda del hospital (MEMORIAL.md §6 y §7). Hoy la agenda vive en esta app (horarios y citas);
// cuando haya acceso a la API de SINA, la implementación real sincronizará huecos y citas con el sistema del hospital.

export interface HuecoSina {
  inicio: string; // instante UTC (ISO)
  fin: string;
  modalidad: 'PRESENCIAL' | 'VIDEOLLAMADA';
}

export interface SinaCliente {
  huecosLibres(profesionalId: number, desde: Date, hasta: Date): Promise<HuecoSina[]>;
  // Comunica a SINA una cita nueva o cambiada. Devuelve la referencia de SINA.
  registrarCita(cita: { id: number; profesionalId: number; inicio: string; fin: string }): Promise<{ referencia: string }>;
  anularCita(referencia: string): Promise<void>;
}
