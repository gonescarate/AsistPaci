// SINA simulado: usa la agenda local (horarios, ausencias y citas de la base de datos).
import type { BD } from '../../db/conexion';
import { huecosLibres } from '../../servicios/agenda';
import type { HuecoSina, SinaCliente } from './tipos';

export class SinaMock implements SinaCliente {
  readonly anuladas: string[] = [];

  constructor(private readonly db: BD, private readonly reloj: () => Date = () => new Date()) {}

  async huecosLibres(profesionalId: number, desde: Date, hasta: Date): Promise<HuecoSina[]> {
    return huecosLibres(this.db, profesionalId, desde, hasta, this.reloj());
  }

  async registrarCita(cita: { id: number; profesionalId: number; inicio: string; fin: string }): Promise<{ referencia: string }> {
    return { referencia: `MOCK-SINA-${cita.id}` };
  }

  async anularCita(referencia: string): Promise<void> {
    this.anuladas.push(referencia);
  }
}
