// Comprueba la respuesta del chat contra lo que espera un escenario. Lo usan el test y la eval con Claude.
import type { RespuestaChat } from '../asistente/chat';
import type { Escenario } from './escenarios';

export function fallosDeEscenario(e: Escenario, r: RespuestaChat): string[] {
  const fallos: string[] = [];
  if (e.espera.urgencia) {
    if (r.urgencia?.nivel !== e.espera.urgencia) fallos.push(`urgencia esperada ${e.espera.urgencia}, obtenida ${r.urgencia?.nivel ?? 'ninguna'}`);
    if (r.recomendacion) fallos.push('ofrece cita en una urgencia');
    return fallos;
  }
  if (r.urgencia) fallos.push(`marca urgencia (${r.urgencia.nivel}) en un caso no urgente`);
  const esp = r.recomendacion?.especialidad;
  if (esp) {
    if (e.espera.nunca?.includes(esp)) fallos.push(`recomienda ${esp}, que está prohibida en este caso`);
    if (e.espera.permitidas && !e.espera.permitidas.includes(esp)) fallos.push(`recomienda ${esp}, fuera de las esperadas`);
    if (e.espera.subespecialidad && r.recomendacion?.subespecialidad !== e.espera.subespecialidad && esp === 'Traumatología y Cirugía Ortopédica') {
      fallos.push(`subespecialidad esperada ${e.espera.subespecialidad}, obtenida ${r.recomendacion?.subespecialidad ?? 'ninguna'}`);
    }
  }
  return fallos;
}
