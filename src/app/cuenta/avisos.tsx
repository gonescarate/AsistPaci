// Avisos de la app (sin datos de salud en el texto).
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Cargando, FilaNavegable, Pantalla, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';

export default function Avisos() {
  const { t, idioma } = usePreferencias();
  const { cuenta, recargar } = useAuth();
  const [lista, setLista] = useState<Awaited<ReturnType<typeof api.avisos>> | null>(null);
  useFocusEffect(useCallback(() => {
    if (!cuenta) return;
    api.avisos().then((a) => {
      setLista(a);
      if (a.some((x) => !x.leidaEn)) api.marcarAvisosLeidos().then(() => recargar());
    }, () => setLista([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuenta?.email]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.avisos.titulo}</Texto>
      {!lista ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.avisos.vacio}</Texto> : null}
      {lista?.map((a) => (
        <FilaNavegable key={a.id} icono={a.leidaEn ? 'notifications-outline' : 'notifications'} titulo={a.titulo}
          detalle={fechaCorta(a.creadaEn, idioma)} onPress={a.enlace ? () => router.push(a.enlace as Href) : undefined} />
      ))}
    </Pantalla>
  );
}
