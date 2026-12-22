// Búsqueda de fichas de Nexus Health (MEMORIAL.md §9) para enlazarlas desde el asistente.
import { normalizar } from './texto';

export type TipoContenido = 'TERMINO' | 'ENFERMEDAD' | 'TRATAMIENTO' | 'PRUEBA' | 'ARTICULO';

export interface ContenidoSalud {
  titulo: string;
  tipo: TipoContenido;
  url: string;
  especialidad: string | null;
  resumen: string;
  palabrasClave: string[];
}

// Devuelve la ficha cuyo título o palabras clave aparezcan en el tema; prefiere la coincidencia más larga.
export function buscarContenido(tema: string, contenidos: ContenidoSalud[]): ContenidoSalud | null {
  const t = normalizar(tema);
  if (!t) return null;
  let mejor: { c: ContenidoSalud; largo: number } | null = null;
  for (const c of contenidos) {
    for (const clave of [c.titulo, ...c.palabrasClave]) {
      const k = normalizar(clave);
      if (k.length >= 3 && (t.includes(k) || k.includes(t)) && (!mejor || k.length > mejor.largo)) {
        mejor = { c, largo: k.length };
      }
    }
  }
  return mejor?.c ?? null;
}
