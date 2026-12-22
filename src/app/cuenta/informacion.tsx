// Información de mi médico: solo lo que el médico ha revisado, aprobado y enviado (BLOQUE 4).
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api, type InformacionMedico } from '../../api/cliente';
import { fechaCorta } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Aviso, Cargando, MensajeError, Pantalla, Tarjeta, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { espacio } from '../../tema';

export default function Informacion() {
  const { t, idioma } = usePreferencias();
  const { cuenta } = useAuth();
  const [lista, setLista] = useState<InformacionMedico[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (cuenta) api.informacion().then(setLista, (e: Error) => setError(e.message));
  }, [cuenta]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.informacion.titulo}</Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.informacion.vacio}</Texto> : null}
      {lista && lista.length > 0 ? <Aviso tipo="info">{t.informacion.nota}</Aviso> : null}
      {lista?.map((i) => (
        <Tarjeta key={i.id}>
          <Texto variante="suave">{[fechaCorta(i.creadaEn, idioma), i.profesional, cuenta.perfiles.length > 1 ? `${t.informacion.para} ${i.paciente}` : null]
            .filter(Boolean).join(' · ')}</Texto>
          <Texto variante="cuerpo" estilo={{ marginTop: espacio.s }}>{i.texto}</Texto>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
