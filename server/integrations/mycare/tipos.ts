// Interfaz con MyCare Memorial Health (mycare.bluehc.es). La app no duplica sus funciones:
// tras confirmar una cita, el paciente la gestiona en MyCare (MEMORIAL.md §7).

export type PlataformaMyCare = 'web' | 'ios' | 'android';

export interface CitaParaMyCare {
  origen: 'SOLICITUD' | 'CITA';
  id: number;
  pacienteNombre: string;
  pacienteTelefono: string;
  profesional: string | null;
  especialidad: string | null;
  fecha: string | null;
}

export interface MyCareCliente {
  // Enlace donde el paciente gestiona la cita (web o tienda de la app).
  enlaceGestion(plataforma: PlataformaMyCare): string;
  // Comunica a MyCare una cita confirmada. Devuelve la referencia de MyCare.
  registrarCitaConfirmada(cita: CitaParaMyCare): Promise<{ referencia: string }>;
}
