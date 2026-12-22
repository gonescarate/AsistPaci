// Punto único para obtener las integraciones. Hoy siempre devuelve los mocks; cuando el hospital dé
// acceso a las API de SINA y MyCare, aquí se elegirá la implementación real según el .env.
import type { BD } from '../db/conexion';
import { MyCareMock } from './mycare/mock';
import type { MyCareCliente } from './mycare/tipos';
import { SinaMock } from './sina/mock';
import type { SinaCliente } from './sina/tipos';

export interface Integraciones {
  mycare: MyCareCliente;
  sina: SinaCliente;
}

export function crearIntegraciones(db: BD): Integraciones {
  return { mycare: new MyCareMock(), sina: new SinaMock(db) };
}
