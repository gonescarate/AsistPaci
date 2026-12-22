// MyCare simulado: no llama a ningún servidor. Sirve hasta que informática del hospital dé acceso a la API.
import { URL_MYCARE_ANDROID, URL_MYCARE_WEB } from '../../../src/logica/hospital';
import type { CitaParaMyCare, MyCareCliente, PlataformaMyCare } from './tipos';

export class MyCareMock implements MyCareCliente {
  readonly registradas: (CitaParaMyCare & { referencia: string })[] = [];

  enlaceGestion(plataforma: PlataformaMyCare): string {
    // La app de iOS ("MCM Health") no tiene un identificador público en los datos: se usa la web.
    return plataforma === 'android' ? URL_MYCARE_ANDROID : URL_MYCARE_WEB;
  }

  async registrarCitaConfirmada(cita: CitaParaMyCare): Promise<{ referencia: string }> {
    const referencia = `MOCK-MYCARE-${cita.origen}-${cita.id}`;
    this.registradas.push({ ...cita, referencia });
    return { referencia };
  }
}
