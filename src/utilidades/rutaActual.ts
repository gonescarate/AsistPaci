// Ruta actual con sus parámetros (p. ej. /cita/nueva?profesionalId=30), para volver exactamente aquí tras entrar o completar datos.
import { useLocalSearchParams, usePathname } from 'expo-router';

export function useRutaActual(): string {
  const ruta = usePathname();
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    // Los segmentos dinámicos (p. ej. [id]) ya van en la ruta.
    if (v === undefined || ruta.split('/').includes(String(v))) continue;
    query.set(k, Array.isArray(v) ? v[0] : v);
  }
  const q = query.toString();
  return q ? `${ruta}?${q}` : ruta;
}
