// Accesibilidad (BLOQUE 6): tamaño de letra ajustable.
export type TamanoLetra = 'normal' | 'grande' | 'muy_grande';
export const ESCALA_LETRA: Record<TamanoLetra, number> = { normal: 1, grande: 1.15, muy_grande: 1.3 };

// Aplica el tamaño de letra elegido a un estilo de texto (tamaño e interlineado).
export function escalar<T extends { fontSize?: number; lineHeight?: number }>(estilo: T, k: number): T {
  if (k === 1) return estilo;
  return {
    ...estilo,
    ...(estilo.fontSize ? { fontSize: Math.round(estilo.fontSize * k) } : {}),
    ...(estilo.lineHeight ? { lineHeight: Math.round(estilo.lineHeight * k) } : {}),
  };
}
