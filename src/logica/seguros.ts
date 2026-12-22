// Seguros y pagos (MEMORIAL.md §8). El hospital es privado y acepta pólizas de reembolso; no se muestran precios.

export type TipoPago = 'PRIVADO' | 'POLIZA_REEMBOLSO';

export const OPCIONES_PAGO: { valor: TipoPago; etiqueta: string }[] = [
  { valor: 'PRIVADO', etiqueta: 'Privado' },
  { valor: 'POLIZA_REEMBOLSO', etiqueta: 'Póliza de reembolso (aseguradora)' },
];

export const NOTA_REEMBOLSO =
  'Pagas en el hospital y tu aseguradora te reembolsa según tu póliza. ' +
  'Te recomendamos confirmar tu cobertura antes de pruebas o tratamientos.';

export function notaPago(tipo: TipoPago): string | null {
  return tipo === 'POLIZA_REEMBOLSO' ? NOTA_REEMBOLSO : null;
}
