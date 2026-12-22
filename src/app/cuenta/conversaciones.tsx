// Mis conversaciones con el asistente.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Cargando, FilaNavegable, MensajeError, Pantalla, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';

export default function Conversaciones() {
  const { t, idioma } = usePreferencias();
  const { cuenta } = useAuth();
  const [lista, setLista] = useState<Awaited<ReturnType<typeof api.conversaciones>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (cuenta) api.conversaciones().then(setLista, (e: Error) => setError(e.message));
  }, [cuenta]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.conversaciones.titulo}</Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.conversaciones.vacio}</Texto> : null}
      {lista?.map((c) => (
        <FilaNavegable key={c.id} icono="chatbubble-ellipses-outline" titulo={c.primerMensaje ?? '…'}
          detalle={[fechaCorta(c.creadaEn, idioma), c.especialidad ? t.conversaciones.sugerida(c.especialidad) : null].filter(Boolean).join(' · ')}
          href={{ pathname: '/cuenta/conversacion/[id]', params: { id: String(c.id) } }} />
      ))}
    </Pantalla>
  );
}
