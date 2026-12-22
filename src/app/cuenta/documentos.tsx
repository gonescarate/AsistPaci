// Mis documentos: se descargan con un enlace de un solo uso.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { api, BASE } from '../../api/cliente';
import { fechaCorta } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Cargando, FilaNavegable, MensajeError, Pantalla, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';

export async function descargar(documentoId?: number) {
  const { url } = await api.enlaceDescarga(documentoId);
  await Linking.openURL(`${BASE}${url}`);
}

export default function Documentos() {
  const { t, idioma } = usePreferencias();
  const { cuenta } = useAuth();
  const [lista, setLista] = useState<Awaited<ReturnType<typeof api.documentos>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (cuenta) api.documentos().then(setLista, (e: Error) => setError(e.message));
  }, [cuenta]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.documentos.titulo}</Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.documentos.vacio}</Texto> : null}
      {lista?.map((d) => (
        <FilaNavegable key={d.id} icono="document-attach-outline" titulo={d.nombre}
          detalle={[fechaCorta(d.subidoEn, idioma), d.paciente, `${Math.max(1, Math.round(d.tamano / 1024))} KB`, t.documentos.descargar].filter(Boolean).join(' · ')}
          onPress={() => descargar(d.id).catch((e: Error) => setError(e.message))} />
      ))}
    </Pantalla>
  );
}
