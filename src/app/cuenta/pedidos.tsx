// Mis citas y solicitudes (de la cuenta y sus familiares).
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api, type Pedido } from '../../api/cliente';
import { TarjetaPedido } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Cargando, MensajeError, Pantalla, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';

export default function Pedidos() {
  const { t } = usePreferencias();
  const { cuenta } = useAuth();
  const [lista, setLista] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (cuenta) api.pedidos().then(setLista, (e: Error) => setError(e.message));
  }, [cuenta]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.pedidos.titulo}</Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.pedidos.vacio}</Texto> : null}
      {lista?.map((p) => (
        <TarjetaPedido key={`${p.tipo}-${p.id}`} tipo={p.leLlamamos ? 'LLAMADA' : p.tipo}
          titulo={p.profesional ?? p.especialidad ?? (t.misCitas.tipos[p.tipo] ?? p.tipo)} subtitulo={t.pedidos.para(p.paciente)}
          creadoEn={p.creadaEn} estado={p.estado} />
      ))}
    </Pantalla>
  );
}
