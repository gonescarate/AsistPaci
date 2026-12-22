// SINA simulado: usa los huecos FICTICIOS de la base de datos local.
import type { BD } from '../../db/conexion';
import { HuecoNoDisponible, type HuecoSina, type SinaCliente } from './tipos';

export class SinaMock implements SinaCliente {
  constructor(private readonly db: BD) {}

  async huecosLibres(profesionalId: number, desde: string, hasta: string): Promise<HuecoSina[]> {
    const filas = this.db
      .prepare(
        `SELECT id, profesional_id, inicio, modalidad FROM hueco
         WHERE profesional_id = ? AND libre = 1 AND inicio >= ? AND inicio < ? ORDER BY inicio`,
      )
      .all(profesionalId, desde, hasta) as { id: number; profesional_id: number; inicio: string; modalidad: HuecoSina['modalidad'] }[];
    return filas.map((f) => ({ id: f.id, profesionalId: f.profesional_id, inicio: f.inicio, modalidad: f.modalidad }));
  }

  async reservar(huecoId: number): Promise<{ referencia: string }> {
    const r = this.db.prepare('UPDATE hueco SET libre = 0 WHERE id = ? AND libre = 1').run(huecoId);
    if (r.changes === 0) throw new HuecoNoDisponible(huecoId);
    return { referencia: `MOCK-SINA-${huecoId}` };
  }
}
