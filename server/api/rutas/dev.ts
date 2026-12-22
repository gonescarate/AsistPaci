// Solo en desarrollo y tests: bandeja de emails enviados (para leer los códigos sin un correo real).
import { EnviadorConsola } from '../../email/enviador';
import type { Enrutador } from '../enrutador';
import type { Servicios } from '../servicios';

export function rutasDev(r: Enrutador, srv: Servicios) {
  if (srv.dep.config.entorno === 'produccion' || !(srv.dep.email instanceof EnviadorConsola)) return;
  const bandeja = srv.dep.email;
  r.ruta('GET', '/dev/emails', 'publico', ({ query }) => {
    const para = query.get('para')?.toLowerCase();
    return bandeja.enviados.filter((e) => !para || e.para === para).slice(-50).reverse()
      .map(({ para: p, asunto, texto, enviadoEn }) => ({ para: p, asunto, texto, enviadoEn }));
  });
}
