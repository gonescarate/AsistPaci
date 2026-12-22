// Privado o póliza de reembolso, con la nota del hospital (MEMORIAL.md §8). Sin precios.
import { usePreferencias } from '../estado/preferencias';
import type { TipoPago } from '../logica/seguros';
import { Aviso, Campo, Selector } from './ui';

export function FormularioPago({ tipo, aseguradora, onTipo, onAseguradora }: {
  tipo: TipoPago; aseguradora: string; onTipo: (t: TipoPago) => void; onAseguradora: (a: string) => void;
}) {
  const { t } = usePreferencias();
  return (
    <>
      <Selector etiqueta={t.pago.pregunta} valor={tipo} onCambio={onTipo}
        opciones={[{ valor: 'PRIVADO', etiqueta: t.pago.privado }, { valor: 'POLIZA_REEMBOLSO', etiqueta: t.pago.poliza }]} />
      {tipo === 'POLIZA_REEMBOLSO' ? (
        <>
          <Campo etiqueta={t.pago.aseguradora} value={aseguradora} onChangeText={onAseguradora} placeholder={t.pago.aseguradoraEj} />
          <Aviso>{t.pago.nota}</Aviso>
        </>
      ) : null}
    </>
  );
}

export function textoPago(tipo: TipoPago, aseguradora: string, t: ReturnType<typeof usePreferencias>['t']): string {
  if (tipo === 'PRIVADO') return t.pago.privado;
  return aseguradora.trim() ? `${t.pago.poliza} · ${aseguradora.trim()}` : t.pago.poliza;
}
